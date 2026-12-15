import { expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, plan, validateWorld } from "../v2/card-game/world.mjs";
import { withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { advantagesV8, correctionV8, encodeV8, FEATURES_V8, HORIZONS, makeV8, TASKS } from "../v2/card-game/world/social-v8.mjs";
import models from "../v2/card-game/world/social-v8-weights.json" with { type: "json" };
import { seal } from "../v2/scripts/fit-social-prior.mjs";
import { crowdCases } from "../v2/scripts/social-crowds.mjs";
import { advance } from "../v2/scripts/social-forks.mjs";
import { archives, versions } from "../v2/scripts/v7-archive.mjs";
import { trainV8 } from "../v2/scripts/train-social-v8.mjs";
import { v8Policies } from "../v2/scripts/audit-social-handoffs.mjs";

it("validates v8 checksum, baseline, feature schema and signed int8 weights", () => {
  const load = (m, base = versions.v5) => makeV8(m, archives.v5, base);
  for (const model of Object.values(models)) {
    expect(load(model)).toBeTypeOf("function");
    expect(() => load(model, versions.rules)).toThrow();
    expect(() => load({ ...model, checksum: "bad" })).toThrow();
    const { checksum, ...copy } = structuredClone(model);
    expect(checksum).toBe(seal(copy).checksum);
    copy.heads.allocation[0][0] = 128;
    expect(() => load(seal(copy))).toThrow();
  }
});

it("bounds quantized predictions and zeroes disabled tasks", () => {
  for (const task of TASKS) for (const model of Object.values(models)) {
    const row = { task, x: FEATURES_V8.map((_, i) => (i % 2 ? 64 : -64)) };
    const values = advantagesV8(model, row);
    expect(values).toHaveLength(HORIZONS.length);
    expect(values.every((v) => Number.isInteger(v) && Math.abs(v) <= 24)).toBe(true);
    expect(Math.abs(correctionV8(model, row))).toBeLessThanOrEqual(4);
    expect(correctionV8({ ...model, thresholds: { [task]: 24 } }, row)).toBe(0);
  }
});

it("decouples trade/give known-payment features and respects private memory boundaries", () => {
  const { s, actor, item, target, participants } = crowdCases("holdout").find((c) => c.seed === 24009);
  const enc = (action) => encodeV8({ world: s, actor, goal: { kind: "ask", item, target }, action, estimate: { samples: 0, local: 0, value: null } });
  const tradeKnown = enc({ kind: "trade", item: "greek-agora-olives", receive: item, target });
  const tradeOther = enc({ kind: "trade", item: "greek-wine-skin", receive: item, target });
  const giveKnown = enc({ kind: "give", item: "greek-agora-olives", target });
  expect(tradeKnown.x[FEATURES_V8.indexOf("tradeKnownPayment")]).toBe(64);
  expect(tradeKnown.x[FEATURES_V8.indexOf("giveKnownPayment")]).toBe(0);
  expect(giveKnown.x[FEATURES_V8.indexOf("giveKnownPayment")]).toBe(64);
  expect(tradeOther.x[FEATURES_V8.indexOf("tradeOtherWhenKnown")]).toBe(64);
  s.memories[participants[2]].learning = [{ version: 2, reward: 100 }];
  s.actors[target].trust[actor] = 9;
  expect(enc({ kind: "trade", item: "greek-agora-olives", receive: item, target })).toEqual(tradeKnown);
  const cold = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  const seeker = "greek-ismene", holder = "greek-quay-host";
  cold.actors.vale.place = cold.actors[seeker].place = cold.actors[holder].place = "greek-courtyard";
  cold.actors[seeker].trust[holder] = 0;
  cold.actors[seeker].want = newWant("item", "greek-household-token", 0);
  const askFeature = (wanted) => encodeV8({ world: cold, actor: seeker, goal: { kind: "ask", item: wanted, target: holder }, action: { kind: "ask", item: wanted, target: holder }, estimate: { samples: 0, local: 0, value: null } }).x[FEATURES_V8.indexOf("askHighValueCold")];
  expect(askFeature("greek-household-token")).toBe(64);
  cold.actors[seeker].want = newWant("item", "greek-wine-skin", 0);
  expect(askFeature("greek-wine-skin")).toBe(0);
});

it("completes rival handoff cleanly under opt-in socialHandoff without affecting default rules", () => {
  const f = crowdCases("holdout").find((c) => c.seed === 24003);
  let wBase = f.s, wHand = f.s;
  for (let t = 0; t < 4; t++) { wBase = advance(wBase, null); wHand = advance(wHand, v8Policies.v8NeuralHandoff); }
  expect(f.outcomes(wBase)[2]).toBe(0);
  expect(f.outcomes(wHand)).toEqual([1, 1, 1]);
  expect(validateWorld(decodeSave(encodeSave(wHand)))).toBeTruthy();
});

it("rejects overlapping splits and mismatched archive versions", () => {
  const groups = [{ seed: 111 }];
  expect(() => trainV8({ train: groups, selection: groups, versions }, "linear")).toThrow(/Overlapping/);
  expect(() => trainV8({ train: groups, selection: groups, versions: {} }, "neural")).toThrow(/archive/);
});

it("raises resident acquaintance trust 0->1 on unpressured friendly talk and enables willing live idle handoff", () => {
  let s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  const buyer = "greek-academy-socrates", rival = "greek-quay-host", item = "wilderness-moss-locket";
  s.actors.vale.place = s.actors[buyer].place = s.actors[rival].place = "greek-courtyard";
  s.packs["greek-drama"].met[buyer] = s.packs["greek-drama"].met[rival] = 0;
  s.items[item].holder = buyer;
  s.actors[buyer].want = null;
  s.actors[rival].want = newWant("person", buyer, 0);
  s.actors[buyer].trust[rival] = 0;
  learnTold(s, rival, buyer);
  expect(withPlanRanker(null, () => plan(s, buyer).action.kind)).toBe("wait");
  s = advance(s, null);
  expect(s.actors[buyer].trust[rival]).toBe(1);
  s.actors[rival].want = newWant("item", item, s.turn);
  learnTold(s, rival, buyer);
  const handoff = plan(s, buyer).action;
  expect(handoff.kind).toBe("give");
  expect(handoff.item).toBe(item);
  expect(handoff.target).toBe(rival);
  s = advance(s, null);
  expect(s.items[item].holder).toBe(rival);
  expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
});
