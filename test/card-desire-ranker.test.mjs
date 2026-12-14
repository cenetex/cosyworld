import { describe, expect, it } from "vitest";
import { createWorld, currentActor, decodeSave, encodeSave, plan, play, validateWorld } from "../v2/card-game/world.mjs";
import { itemDesireOf, pickWeightedWant, placeDesireOf, settleEcosystem } from "../v2/card-game/world/ecosystem.mjs";
import {
  DESIRE_BRAIN_KEYS, DESIRE_BUNDLE_FORMAT, DESIRE_FEATURE_NAMES, DESIRE_H, DESIRE_IN, DESIRE_PARAM_COUNT,
  DESIRE_RANKER_FORMAT, DESIRE_SCHEMA_HASH, createDesireRankerHook, createZeroDesireBundle, createZeroDesireWeights,
  desireBrainKey, desireBundleChecksum, desireWeightsChecksum, deserializeDesireWeights, itemRoleKey, placeRoleKey,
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

  it("matches baseline when null, steers desires when active, latches cleanly, and validates saves", () => {
    let baseB = createWorld({ seed: 7 });
    for (let i = 0; i < 12; i++) { const a = currentActor(baseB); baseB = play(baseB, plan(baseB, a).action, baseB.revision, a).state; }
    expect(encodeSave(runTurns(7, 12, null))).toBe(encodeSave(baseB));
    const s = createWorld({ seed: 11, packScopes: { "greek-drama": "full" } });
    const preferA = createDesireRankerHook({ weights: biased("is_kind_a", 1) });
    const preferB = createDesireRankerHook({ weights: biased("is_kind_b", 1) });
    const pool = ["place:station", "person:keeper", "item:oil"];
    expect(withDesireRanker(preferA, () => pickWeightedWant(s, "moth", pool, 1))).toBe("place:station");
    expect(withDesireRanker(preferB, () => pickWeightedWant(s, "moth", pool, 1))).toBe("person:keeper");
    expect(withDesireRanker(preferA, () => itemDesireOf(s, "greek-water-jar")).kind).toBe("visit");
    expect(withDesireRanker(preferB, () => itemDesireOf(s, "greek-water-jar")).kind).toBe("holder");
    expect(withDesireRanker(preferA, () => placeDesireOf(s, "greek-well")).kind).toBe("item");
    expect(withDesireRanker(preferB, () => placeDesireOf(s, "greek-well")).kind).toBe("visitor");
    const active = runTurns(11, 16, preferA);
    expect(Object.keys(active.ecosystem?.placeDesire ?? {}).length).toBeGreaterThan(0);
    expect(validateWorld(decodeSave(encodeSave(active)))).toBeTruthy();
  });
});
