import { describe, expect, it } from "vitest";
import { packOf } from "../v2/card-game/pack-registry.mjs";
import { transportPlace } from "../v2/card-game/pack-transport.mjs";
import { createWorld, currentActor, decodeSave, encodeSave, plan, play, validateWorld } from "../v2/card-game/world.mjs";
import { DESIRE_STALE_TURNS, itemDesireOf, pickWeightedWant, placeDesireOf, settleEcosystem, validEcosystem } from "../v2/card-game/world/ecosystem.mjs";
import {
  DESIRE_BRAIN_KEYS, DESIRE_BUNDLE_FORMAT, DESIRE_FEATURE_NAMES, DESIRE_H, DESIRE_IN, DESIRE_PARAM_COUNT,
  DESIRE_RANKER_FORMAT, DESIRE_SCHEMA_HASH, createDesireRankerHook, createZeroDesireBundle, createZeroDesireWeights,
  desireBrainKey, desireBundleChecksum, desireWeightsChecksum, deserializeDesireWeights, getDesireRanker, itemRoleKey, placeRoleKey,
  scoreDesireFeatures, serializeDesireBundle, serializeDesireWeights, snapDesireParams, withDesireRanker,
} from "../v2/card-game/world/desire-ranker.mjs";

const biased = (name, sign = 1) => {
  const w = createZeroDesireWeights();
  w.w1[DESIRE_FEATURE_NAMES.indexOf(name) * DESIRE_H] = 64; w.w2[0] = 64 * sign; return w;
};
const runTurns = (seed, turns, hook = null) => {
  let s = createWorld({ seed });
  withDesireRanker(hook, () => { for (let i = 0; i < turns; i++) { const a = currentActor(s); s = play(s, plan(s, a).action, s.revision, a).state; } });
  return s;
};

describe("neural desire-ranker engine and dynamic faction alignment", () => {
  it("enforces schema, 9 brain keys, int8 serialization, and checksum tamper rejection", () => {
    expect([DESIRE_FEATURE_NAMES.length, DESIRE_BRAIN_KEYS.length, DESIRE_PARAM_COUNT]).toEqual([DESIRE_IN, 9, 265]);
    expect(DESIRE_SCHEMA_HASH).toMatch(/^[0-9a-f]{8}$/);
    const w = snapDesireParams(new Float64Array(DESIRE_PARAM_COUNT).map((_, i) => ((i % 9) - 4) * 0.3));
    expect([w.w1 instanceof Int8Array, w.b1 instanceof Int32Array, w.w2 instanceof Int8Array, Number.isInteger(w.b2)]).toEqual([true, true, true, true]);
    const raw = serializeDesireWeights(w, { note: "unit" }), restored = deserializeDesireWeights(raw);
    expect([raw.format, desireWeightsChecksum(restored)]).toEqual([DESIRE_RANKER_FORMAT, desireWeightsChecksum(w)]);
    const x = new Int32Array(DESIRE_IN).map((_, i) => (i % 3) * 32);
    expect(scoreDesireFeatures(restored, x)).toBe(scoreDesireFeatures(w, x));
    expect(() => deserializeDesireWeights({ ...raw, w2: raw.w2.map((v, i) => (i ? v : v ^ 1)) })).toThrow(/checksum/i);
    const bundle = createZeroDesireBundle();
    bundle.brains["avatar:crowned"] = w;
    const bRaw = serializeDesireBundle(bundle);
    expect([bRaw.format, desireBundleChecksum(deserializeDesireWeights(bRaw))]).toEqual([DESIRE_BUNDLE_FORMAT, desireBundleChecksum(bundle)]);
  });

  it("resolves placeRoleKey dynamically and keeps itemRoleKey tied to last actor holder", () => {
    const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    expect([placeRoleKey(s, "pond"), placeRoleKey(s, "greek-palace")]).toEqual(["natural", "crowned"]);
    s.items["greek-creon-writ"].holder = "greek-palace";
    expect(placeRoleKey(s, "greek-palace")).toBe("uncrowned");
    s.items["greek-creon-writ"].holder = "greek-creon";
    expect(placeRoleKey(s, "greek-palace")).toBe("crowned");
    s.actors["greek-ismene"].place = "pond";
    expect(placeRoleKey(s, "pond")).toBe("uncrowned");
    s.items["greek-household-token"].holder = "greek-colonus-keeper";
    expect(placeRoleKey(s, "pond")).toBe("crowned");
    s.actors["greek-ismene"].fate = { state: "shade", place: "pond", turn: 1 };
    expect(placeRoleKey(s, "pond")).toBe("natural");
    s.items.oil.holder = "greek-creon";
    withDesireRanker(createDesireRankerHook(createZeroDesireBundle()), () => {
      settleEcosystem(s, { kind: "take", actor: "greek-creon", item: "oil" }, s.actors["greek-creon"].place);
    });
    expect([itemRoleKey(s, "oil"), desireBrainKey(s, "item", "oil")]).toEqual(["crowned", "item:crowned"]);
    s.items.oil.holder = "pond";
    expect(itemRoleKey(s, "oil")).toBe("crowned");
    s.items["greek-creon-writ"].holder = "greek-palace";
    expect(itemRoleKey(s, "oil")).toBe("uncrowned");
  });

  it("enables the trained 9-brain desire ranker live, honors null overrides, latches cleanly, and validates saves", () => {
    expect(Object.keys(getDesireRanker()?.weights?.brains ?? {}).sort()).toEqual([...DESIRE_BRAIN_KEYS].sort());
    expect(encodeSave(runTurns(7, 12, null))).toBe(encodeSave(runTurns(7, 12, null)));
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    const preferA = createDesireRankerHook({ weights: biased("is_kind_a", 1) });
    const preferB = createDesireRankerHook({ weights: biased("is_kind_b", 1) });
    const pool = ["place:station", "place:pond", "place:attic", "person:keeper", "person:greek-creon", "person:greek-ismene", "item:oil"];
    const pickA = withDesireRanker(preferA, () => pickWeightedWant(s, "moth", pool, 1));
    const pickB = withDesireRanker(preferB, () => pickWeightedWant(s, "moth", pool, 1));
    expect(pickA).toMatch(/^place:/);
    expect(pickB).toMatch(/^person:/);
    expect(withDesireRanker(preferA, () => pickWeightedWant(s, "moth", pool, 1))).toBe(pickA);
    expect(withDesireRanker(preferA, () => itemDesireOf(s, "greek-water-jar")).kind).toBe("visit");
    expect(withDesireRanker(preferB, () => itemDesireOf(s, "greek-water-jar")).kind).toBe("holder");
    expect(withDesireRanker(preferA, () => placeDesireOf(s, "greek-well")).kind).toBe("item");
    expect(withDesireRanker(preferB, () => placeDesireOf(s, "greek-well")).kind).toBe("visitor");
    const active = runTurns(11, 16, preferA);
    expect(Object.keys(active.ecosystem?.placeDesire ?? {}).length).toBeGreaterThan(0);
    expect(validateWorld(decodeSave(encodeSave(active)))).toBeTruthy();
  });

  it("expires stale latched desires after 48 turns, excludes expired targets, and validates since", () => {
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    const hook = createDesireRankerHook({ weights: biased("is_kind_a", 1) });
    s.actors.moth.place = "greek-well"; s.items["greek-water-jar"].holder = "moth";
    withDesireRanker(hook, () => {
      settleEcosystem(s, { kind: "take", actor: "moth", item: "greek-water-jar" }, "greek-well");
      const origItem = s.ecosystem.itemDesire["greek-water-jar"], origPlace = s.ecosystem.placeDesire["greek-well"];
      expect([origItem.since, origPlace.since]).toEqual([0, 0]);
      expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
      s.turn = DESIRE_STALE_TURNS - 1;
      expect([itemDesireOf(s, "greek-water-jar").target, placeDesireOf(s, "greek-well").target]).toEqual([origItem.target, origPlace.target]);
      s.turn = DESIRE_STALE_TURNS; s.revision = s.turn;
      expect(itemDesireOf(s, "greek-water-jar").target).not.toBe(origItem.target);
      expect(placeDesireOf(s, "greek-well").target).not.toBe(origPlace.target);
      settleEcosystem(s, { kind: "take", actor: "moth", item: "greek-water-jar" }, "greek-well");
      expect([s.ecosystem.itemDesire["greek-water-jar"].since, s.ecosystem.placeDesire["greek-well"].since]).toEqual([DESIRE_STALE_TURNS, DESIRE_STALE_TURNS]);
      expect(s.ecosystem.itemDesire["greek-water-jar"].target).not.toBe(origItem.target);
      expect(s.ecosystem.placeDesire["greek-well"].target).not.toBe(origPlace.target);
    });
    expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
    s.ecosystem.itemDesire["greek-water-jar"].since = s.turn + 5;
    expect(validEcosystem(s)).toBe(false);
  });

  it("refreshes placeDesire dynamically on from-room departure and global office flips", () => {
    const s = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
    const hook = createDesireRankerHook(createZeroDesireBundle());
    withDesireRanker(hook, () => {
      s.actors["greek-ismene"].place = "pond";
      settleEcosystem(s, { kind: "talk", actor: "greek-ismene", target: "moth" }, "pond");
      expect(s.ecosystem.placeDesire.pond.role).toBe("uncrowned");
      s.actors["greek-ismene"].place = "station";
      settleEcosystem(s, { kind: "move", actor: "greek-ismene", target: "station" }, "pond");
      expect(s.ecosystem.placeDesire.pond.role).toBe("natural");
      settleEcosystem(s, { kind: "talk", actor: "greek-creon", target: "greek-theban-guard" }, "greek-palace");
      expect(s.ecosystem.placeDesire["greek-palace"].role).toBe("crowned");
      s.actors["greek-creon"].place = "greek-courtyard"; s.items["greek-creon-writ"].holder = "greek-courtyard";
      settleEcosystem(s, { kind: "drop", actor: "greek-creon", item: "greek-creon-writ" }, "greek-courtyard");
      expect(s.ecosystem.placeDesire["greek-palace"].role).toBe("uncrowned");
    });
  });

  it("exposes cross-pack and harbor-linked candidates in itemDesireOf and placeDesireOf", () => {
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    withDesireRanker(createDesireRankerHook({ weights: biased("same_pack", -1) }), () => {
      const iDesire = itemDesireOf(s, "greek-water-jar"), pDesire = placeDesireOf(s, "greek-well");
      expect(packOf(iDesire.target)?.id).not.toBe("greek-drama");
      expect(transportPlace(iDesire.target)).toBe(false);
      expect(packOf(pDesire.target)?.id).not.toBe("greek-drama");
    });
  });

  it("plays opportunistic drop, give, and 1-hop move offstage while guarding human rooms and office items", () => {
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    const hook = createDesireRankerHook(createZeroDesireBundle());
    s.actors.vale.place = "pond"; s.actors.moth.place = "greek-well"; s.actors.moth.want = null;
    delete s.actors.moth.content; delete s.actors.moth.stay; s.items["greek-water-jar"].holder = "moth";
    withDesireRanker(hook, () => {
      s.ecosystem = { placeDesire: { "greek-well": { kind: "item", target: "greek-water-jar", role: placeRoleKey(s, "greek-well"), since: s.turn } } };
      expect(plan(s, "moth").action).toMatchObject({ kind: "drop", item: "greek-water-jar" });
      s.actors.vale.place = "greek-well";
      expect(plan(s, "moth").action.kind).toBe("wait");
      s.actors.vale.place = "pond"; s.items["greek-creon-writ"].holder = "moth";
      s.ecosystem = { placeDesire: { "greek-well": { kind: "item", target: "greek-creon-writ", role: placeRoleKey(s, "greek-well"), since: s.turn } } };
      expect(plan(s, "moth").action.kind).toBe("wait");
      s.items["greek-creon-writ"].holder = "greek-creon"; s.actors.keeper.place = "greek-well"; s.actors.keeper.trust.moth = 2; s.items.cloth.holder = "moth";
      s.actors.moth.trust.keeper = 1;
      s.ecosystem = { itemDesire: { cloth: { kind: "holder", target: "keeper", role: itemRoleKey(s, "cloth"), since: s.turn } } };
      expect(plan(s, "moth").action).toMatchObject({ kind: "give", item: "cloth", target: "keeper" });
      s.actors.keeper.place = "station";
      s.ecosystem = { itemDesire: { "greek-water-jar": { kind: "visit", target: "greek-courtyard", role: itemRoleKey(s, "greek-water-jar"), since: s.turn } } };
      expect(plan(s, "moth").action).toMatchObject({ kind: "move", target: "greek-courtyard" });
    });
    expect(withDesireRanker(null, () => plan(s, "moth").action.kind)).toBe("wait");
  });
});
