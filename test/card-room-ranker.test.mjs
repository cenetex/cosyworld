import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createWorld,
  currentActor,
  decodeSave,
  encodeSave,
  legalActions,
  plan,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import {
  actorEffectiveLevel,
  grantTieredLevels,
  itemDesireOf,
  itemLevelOf,
  placeDesireOf,
  placeLevelOf,
  tierLevelGain,
} from "../v2/card-game/world/ecosystem.mjs";
import { guardShields, ownsGuardShield } from "../v2/card-game/guard-shields.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { layFate } from "../v2/card-game/world/fate-cards.mjs";
import {
  actorBrainKey,
  bundleChecksum,
  createIdleRankerHook,
  createRandomWeights,
  createZeroFactionBundle,
  createZeroWeights,
  deserializeWeights,
  FACTION_BRAIN_IDS,
  FACTION_BUNDLE_FORMAT,
  FEATURE_NAMES,
  PARAM_COUNT,
  RANKER_FORMAT,
  RANKER_H,
  RANKER_IN,
  rankAction,
  SCHEMA_HASH,
  scoreFeatures,
  serializeFactionBundle,
  serializeWeights,
  snapFloatParams,
  splitCastIncludes,
  weightsChecksum,
  withPlanRanker,
} from "../v2/card-game/world/ranker.mjs";
import { learnedActionSignal } from "../v2/card-game/learning.mjs";

const WEIGHTS_URL = new URL(
  "../v2/card-game/world/ranker-weights.json",
  import.meta.url,
);

function runSim(seed, turns, hook = null) {
  let s = createWorld({ seed });
  withPlanRanker(hook, () => {
    for (let i = 0; i < turns; i++) {
      const actor = currentActor(s);
      const action = plan(s, actor).action;
      expect(action).toBeTruthy();
      const legal = legalActions(s, actor);
      expect(legal.some((a) => a.key === action.key)).toBe(true);
      const res = play(s, action, s.revision, actor);
      expect(res.ok).toBe(true);
      s = res.state;
    }
  });
  return s;
}

describe("deterministic room-card neural ranker and v2 ecosystem", () => {
  it("enforces universal tier-gated leveling (0 below, +1 at-tier, +2 above)", () => {
    expect(tierLevelGain(2, 0)).toBe(0);
    expect(tierLevelGain(2, 1)).toBe(0);
    expect(tierLevelGain(2, 2)).toBe(1);
    expect(tierLevelGain(2, 3)).toBe(2);
    expect(tierLevelGain(0, 3)).toBe(2);

    const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    const ody = "greek-odysseus";
    expect(actorEffectiveLevel(s, ody)).toBe(15);
    expect(grantTieredLevels(s, ody, 0)).toBe(0);
    expect(grantTieredLevels(s, ody, 2)).toBe(0);
    expect(actorEffectiveLevel(s, ody)).toBe(15);
    expect(grantTieredLevels(s, ody, 3)).toBe(1);
    const banked = s.actors[ody].xp;
    expect(grantTieredLevels(s, ody, 4)).toBe(2);
    expect(s.actors[ody].xp).toBeGreaterThan(banked);
    expect(actorEffectiveLevel(s, ody)).toBe(15);
    expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
  });

  it("gives active items and places deterministic desires and levels", () => {
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    expect(itemLevelOf(s, "lamp")).toBe(19);
    expect(placeLevelOf(s, "pond")).toBe(1);
    const d1 = itemDesireOf(s, "oil");
    const d2 = itemDesireOf(s, "oil");
    expect(d1).toEqual(d2);
    expect(d1).toBeTruthy();
    const p1 = placeDesireOf(s, "pond");
    const p2 = placeDesireOf(s, "pond");
    expect(p1).toEqual(p2);
    expect(p1).toBeTruthy();
  });

  it("enforces with-your-shield-or-on-it so guards never voluntarily surrender their shield", () => {
    const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    const rec = guardShields().find((f) => f.guard === "greek-attic-guard");
    expect(rec).toBeTruthy();
    s.items[rec.shield].holder = rec.guard;
    expect(ownsGuardShield(rec.guard, rec.shield)).toBe(true);
    expect(itemDesireOf(s, rec.shield)).toBeNull();
    const acts = legalActions(s, rec.guard);
    expect(acts.some((a) => (a.kind === "drop" || a.kind === "give" || a.kind === "trade") && a.item === rec.shield)).toBe(false);
    const bystander = Object.keys(s.actors).find((id) => id !== rec.guard && s.actors[id].place === s.actors[rec.guard].place);
    if (bystander) {
      const otherActs = legalActions(s, bystander);
      expect(otherActs.some((a) => (a.kind === "ask" || a.kind === "trade") && (a.item === rec.shield || a.receive === rec.shield))).toBe(false);
    }
  });

  it("preserves exact integer serialization for single brains and 3-role bundles", () => {
    expect(FEATURE_NAMES).toHaveLength(RANKER_IN);
    const weights = createRandomWeights(99);
    const json = serializeWeights(weights, { note: "test" });
    expect(json.format).toBe(RANKER_FORMAT);
    expect(json.inDim).toBe(RANKER_IN);
    expect(json.hidden).toBe(RANKER_H);
    expect(json.schemaHash).toBe(SCHEMA_HASH);

    const restored = deserializeWeights(json);
    expect(weightsChecksum(restored)).toBe(weightsChecksum(weights));

    const input = new Int8Array(RANKER_IN);
    for (let i = 0; i < RANKER_IN; i++) input[i] = ((i * 19) % 127) - 63;
    expect(scoreFeatures(restored, input)).toBe(scoreFeatures(weights, input));
    expect(Number.isInteger(scoreFeatures(restored, input))).toBe(true);

    const bundle = createZeroFactionBundle(FACTION_BRAIN_IDS);
    bundle.default = createRandomWeights(1);
    bundle.factions.crowned = createRandomWeights(2);
    bundle.factions.uncrowned = createRandomWeights(3);
    const bJson = serializeFactionBundle(bundle, { note: "roles" });
    expect(bJson.format).toBe(FACTION_BUNDLE_FORMAT);
    const bRestored = deserializeWeights(bJson);
    expect(bundleChecksum(bRestored)).toBe(bundleChecksum(bundle));

    const s = createWorld({ seed: 1, packScopes: { "greek-drama": "full" } });
    expect(actorBrainKey(s, "moth")).toBe("natural");
    expect(actorBrainKey(s, "greek-theban-guard")).toBe("crowned");
    expect(actorBrainKey(s, "greek-ismene")).toBe("uncrowned");
    s.items["greek-household-token"].holder = "greek-colonus-keeper";
    expect(actorBrainKey(s, "greek-ismene")).toBe("crowned");

    const tampered = { ...json, w2: [...json.w2] };
    tampered.w2[0] = tampered.w2[0] === 0 ? 1 : 0;
    expect(() => deserializeWeights(tampered)).toThrow(/checksum/i);
  });

  it("snaps float ES vectors onto the exact int8/int32 deployment grid", () => {
    const params = new Float64Array(PARAM_COUNT);
    for (let i = 0; i < PARAM_COUNT; i++) params[i] = ((i % 11) - 5) * 0.27;
    const a = snapFloatParams(params);
    const b = snapFloatParams(params);
    expect(weightsChecksum(a)).toBe(weightsChecksum(b));
    expect(a.w1).toBeInstanceOf(Int8Array);
    expect(a.b1).toBeInstanceOf(Int32Array);
    expect(a.w2).toBeInstanceOf(Int8Array);
    expect(a.b2).toBeInstanceOf(Int32Array);
    expect(createZeroWeights().w1.every((v) => v === 0)).toBe(true);
  });

  it("keeps default rules bit-identical when no ranker is active", () => {
    const baseA = runSim(7, 25, null);
    const baseB = runSim(7, 25, null);
    expect(encodeSave(baseA)).toBe(encodeSave(baseB));
  });

  it("replays bit-for-bit deterministically across all avatars with a ranker active", () => {
    const weights = createRandomWeights(17);
    const choicesA = [];
    const choicesB = [];
    const a = runSim(42, 30, {
      weights,
      onChoice: (c) => choicesA.push(`${c.turn}:${c.actor}:${c.action.key}:${c.score}`),
    });
    const b = runSim(42, 30, {
      weights,
      onChoice: (c) => choicesB.push(`${c.turn}:${c.actor}:${c.action.key}:${c.score}`),
    });
    expect(choicesA.length).toBeGreaterThan(100);
    expect(choicesA).toEqual(choicesB);
    expect(encodeSave(a)).toBe(encodeSave(b));
  });

  it("supports deterministic split-cast lineage invasion runs", () => {
    const s = createWorld({ seed: 1 });
    const ids = Object.keys(s.actors);
    const inHalf = ids.filter((id) => splitCastIncludes(id, 0));
    expect(inHalf.length).toBeGreaterThan(ids.length * 0.35);
    expect(inHalf.length).toBeLessThan(ids.length * 0.65);

    const weights = createRandomWeights(5);
    const splitA = runSim(19, 25, {
      weights,
      filter: (_w, actor) => splitCastIncludes(actor, 0),
    });
    const splitB = runSim(19, 25, {
      weights,
      filter: (_w, actor) => splitCastIncludes(actor, 0),
    });
    expect(encodeSave(splitA)).toBe(encodeSave(splitB));
  });

  it("loads the trained 3-role integer bundle and replays deterministically", () => {
    const raw = JSON.parse(readFileSync(WEIGHTS_URL, "utf8"));
    const weights = deserializeWeights(raw);
    expect(weights.format).toBe(FACTION_BUNDLE_FORMAT);
    const a = runSim(123, 30, { weights });
    const b = runSim(123, 30, { weights });
    expect(a.revision).toBeGreaterThanOrEqual(30);
    expect(a.turn).toBeGreaterThanOrEqual(25);
    expect(encodeSave(a)).toBe(encodeSave(b));
    expect(validateWorld(decodeSave(encodeSave(a)))).toBeTruthy();
  });

  it("routes curse-bearing Fates deterministically even with the neural ranker active", () => {
    const raw = JSON.parse(readFileSync(WEIGHTS_URL, "utf8"));
    const weights = deserializeWeights(raw);
    let s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    s.sharedVersion = 1;
    s.items["greek-household-token"].holder = "greek-colonus-keeper";
    settleForms(s, () => {});
    if (!s.actors["greek-tiresias"].visited.includes("greek-fates-terrace"))
      s.actors["greek-tiresias"].visited.push("greek-fates-terrace");
    s.actors["greek-tiresias"].place = "greek-fates-terrace";
    layFate(s, "greek-creon", "greek-tiresias", "death");
    withPlanRanker({ weights }, () => {
      for (let t = 0; t < 160 && !s.actors["greek-creon"].curses?.death; t++) {
        const wait = legalActions(s).find((a) => a.kind === "wait" && !a.sleep && !a.guards);
        s = play(s, wait, s.revision).state;
      }
    });
    expect(s.actors["greek-creon"].curses?.death).toBeDefined();
    expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
  });

  it("keeps unmet sealed residents at their seal room on defeat and stays valid", () => {
    const raw = JSON.parse(readFileSync(WEIGHTS_URL, "utf8"));
    const weights = deserializeWeights(raw);
    let s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    s.sharedVersion = 1;
    s.actors["greek-temple-attendant"].place = "greek-eleusis";
    s.items["greek-olive-branch"].holder = "greek-adrastus";
    delete s.packs["greek-drama"].met["greek-adrastus"];
    s.standoffs.push({
      challenger: "greek-temple-attendant",
      defender: "greek-adrastus",
      location: "greek-eleusis",
      item: null,
      opened: 1,
      answered: true,
      resolve: { "greek-temple-attendant": 4, "greek-adrastus": 1 },
      guarding: { "greek-temple-attendant": false, "greek-adrastus": false },
      struck: { "greek-temple-attendant": true, "greek-adrastus": true },
      steppedBack: { "greek-temple-attendant": false, "greek-adrastus": false },
      covering: {},
      hitBy: { "greek-adrastus": "greek-temple-attendant" },
    });
    withPlanRanker({ weights, expandedSchedule: true }, () => {
      for (let t = 0; t < 4 && s.standoffs.length; t++) {
        const wait = legalActions(s).find((a) => a.kind === "wait" && !a.sleep && !a.guards);
        s = play(s, wait, s.revision).state;
      }
    });
    expect(s.standoffs).toEqual([]);
    expect(s.actors["greek-adrastus"].place).toBe("greek-eleusis");
    expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
  });

  it("feeds private OAL trial estimates into ranker social_signal deterministically", () => {
    let s = createWorld({ seed: 7 });
    s.actors.keeper.place = "station";
    s.actors.vale.place = "station";
    s.items.bell.holder = "vale";
    s.items.oil.holder = "keeper";
    const ask = legalActions(s, "vale").find((a) => a.kind === "ask" && a.item === "oil");
    expect(ask).toBeDefined();
    expect(learnedActionSignal(s, "vale", ask)).toBe(0);
    s = play(s, ask, s.revision, "vale").state;
    const afterAsk = legalActions(s, "vale").find((a) => a.kind === "ask" && a.item === "oil");
    expect(learnedActionSignal(s, "vale", afterAsk)).toBeLessThan(0);
    expect(learnedActionSignal(s, "keeper", afterAsk)).toBe(0);
    const w = createZeroWeights();
    const socialIdx = FEATURE_NAMES.indexOf("social_signal");
    w.w1[socialIdx * RANKER_H] = 64;
    w.w2[0] = 64;
    const talk = legalActions(s, "vale").find((a) => a.kind === "talk" && a.target === "keeper");
    const picked = rankAction(s, "vale", [afterAsk, talk], w);
    expect(picked).toBeTruthy();
    expect(rankAction(decodeSave(encodeSave(s)), "vale", [afterAsk, talk], w).key).toBe(picked.key);
  });

  it("penalizes reversing a recent accepted exchange in ranker social_signal", () => {
    let s = createWorld({ seed: 7 });
    s.actors.keeper.place = "station";
    s.actors.vale.place = "station";
    s.items.bell.holder = "vale";
    const give = legalActions(s, "vale").find((a) => a.kind === "give" && a.target === "keeper" && a.item === "bell");
    expect(give).toBeDefined();
    s = play(s, give, s.revision, "vale").state;
    const giveBack = legalActions(s, "keeper").find((a) => a.kind === "give" && a.target === "vale" && a.item === "bell");
    const talk = legalActions(s, "keeper").find((a) => a.kind === "talk" && a.target === "vale");
    expect(giveBack).toBeDefined();
    expect(talk).toBeDefined();
    const w = createZeroWeights();
    const socialIdx = FEATURE_NAMES.indexOf("social_signal");
    w.w1[socialIdx * RANKER_H] = 64;
    w.w2[0] = 64;
    const picked = rankAction(s, "keeper", [giveBack, talk], w);
    expect(picked.key).toBe(talk.key);
  });

  it("supports peaceful idleOnly hybrid mode while preserving active-want rule planning", () => {
    const raw = JSON.parse(readFileSync(WEIGHTS_URL, "utf8"));
    const weights = deserializeWeights(raw);
    const hook = createIdleRankerHook(weights);
    const a = runSim(123, 30, hook);
    const b = runSim(123, 30, hook);
    expect(encodeSave(a)).toBe(encodeSave(b));
    expect(validateWorld(decodeSave(encodeSave(a)))).toBeTruthy();
    const shadow = runSim(123, 30, { ...hook, shadow: true });
    expect(encodeSave(shadow)).toBe(encodeSave(runSim(123, 30, null)));
  });
});
