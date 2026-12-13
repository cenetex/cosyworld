import { expect, it } from "vitest";
import { BEAT_MS } from "../v2/card-game/combat-beats.mjs";
import {
  bendJoint,
  combatCue,
  combatJoints,
  sampleJoints,
} from "../v2/card-game/shore-combat.mjs";

const attack = { kind: "attack", actorId: "keeper", targetId: "moth" };
const cue = (id, phase, beat = attack, blend = 1) =>
  combatCue(id, { beat, phase, blend, timing: BEAT_MS });

it("tracks guard, interception, impact and defeat for each participant", () => {
  for (const kind of ["guard", "intercept"])
    expect(cue("keeper", "telegraph", { ...attack, kind }).pose).toBe("guard");
  expect(cue("moth", "impact", { ...attack, outcome: "guarded" }).pose).toBe(
    "guard",
  );
  expect(cue("moth", "impact").pose).toBe("hit");
  expect(cue("moth", "beaten", { loserId: "moth" }).pose).toBe("beaten");
  expect(cue("vale", "strike")).toBeNull();
});

it("blends for the compressed lunge and snaps on a skipped or reduced beat", () => {
  const from = combatJoints("keeper", "threaten", true);
  const to = combatJoints("keeper", "attack", true);
  const start = 100;
  const { duration } = cue("keeper", "strike", attack, 0.25);
  const motion = { start, duration, from, to };
  expect(duration).toBe(BEAT_MS.lunge / 4);
  expect(sampleJoints(motion, start).Chest).toEqual(from.Chest);
  expect(sampleJoints(motion, start + duration / 2).Chest[0]).toBeCloseTo(
    (from.Chest[0] + to.Chest[0]) / 2,
  );
  expect(sampleJoints(motion, start + duration)).toBe(to);
  expect(cue("keeper", "strike", attack, 0).duration).toBe(0);
  expect(sampleJoints({ ...motion, duration: 0 }, start)).toBe(to);
});

it("rotates each cast member around the existing elbow without stretching the forearm", () => {
  for (const id of ["keeper", "vale", "moth"]) {
    const m = new Float32Array([
      1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 3, 4, 1,
    ]);
    bendJoint(m, combatJoints(id, "guard", false)["Forearm.R"]);
    expect(Array.from(m.slice(12))).toEqual([2, 3, 4, 1]);
    expect(Math.hypot(...m.slice(4, 7))).toBeCloseTo(1);
    expect(Math.abs(m[6])).toBeGreaterThan(0.05);
  }
});
