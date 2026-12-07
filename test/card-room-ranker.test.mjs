import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createWorld,
  currentActor,
  encodeSave,
  legalActions,
  plan,
  play,
} from "../v2/card-game/world.mjs";
import {
  createRandomWeights,
  createZeroWeights,
  deserializeWeights,
  FEATURE_NAMES,
  PARAM_COUNT,
  RANKER_FORMAT,
  RANKER_H,
  RANKER_IN,
  SCHEMA_HASH,
  scoreFeatures,
  serializeWeights,
  snapFloatParams,
  splitCastIncludes,
  weightsChecksum,
  withPlanRanker,
} from "../v2/card-game/world/ranker.mjs";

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

describe("deterministic room-card neural ranker", () => {
  it("preserves exact integer serialization, schema hash, and checksum checks", () => {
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

  it("loads the trained integer weights artifact and replays deterministically", () => {
    const raw = JSON.parse(readFileSync(WEIGHTS_URL, "utf8"));
    const weights = deserializeWeights(raw);
    const a = runSim(123, 30, { weights });
    const b = runSim(123, 30, { weights });
    expect(a.revision).toBeGreaterThanOrEqual(30);
    expect(a.turn).toBeGreaterThanOrEqual(25);
    expect(encodeSave(a)).toBe(encodeSave(b));
  });
});
