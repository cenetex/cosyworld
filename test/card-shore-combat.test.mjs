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

it("loads the legs before the arm and trails the recoil with the head", () => {
  const joints = (name) => combatJoints("moth", name, false);
  const from = joints("threaten"),
    to = joints("attack");
  const halfway = sampleJoints({ from, to, start: 0, duration: 400 }, 200);
  const progress = (bone) =>
    (halfway[bone][0] - from[bone][0]) / (to[bone][0] - from[bone][0]);
  expect(progress("Thigh.R")).toBeGreaterThan(progress("Chest"));
  expect(progress("UpperArm.R")).toBeLessThan(progress("Chest"));
  const recoil = sampleJoints(
    { from: joints("ready"), to: joints("hit"), start: 0, duration: 100 },
    50,
  );
  expect(recoil.Chest[0]).toBeLessThan(-8);
  expect(recoil.Head[0]).toBeGreaterThan(-5);
});

it("keeps the foot angle and the carrying arm upright through the full transition", () => {
  for (const id of ["vale", "keeper", "moth"]) {
    const from = combatJoints(id, "threaten", true),
      to = combatJoints(id, "attack", true);
    for (let t = 0; t <= 20; t++) {
      const pose = sampleJoints({ from, to, start: 0, duration: 20 }, t);
      expect(
        pose["Thigh.R"][0] + pose["Shin.R"][0] + pose["Foot.R"][0],
      ).toBeCloseTo(0);
      const arm = new Float32Array([
        1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
      ]);
      bendJoint(arm, pose.Chest);
      bendJoint(arm, pose["UpperArm.L"]);
      expect(arm[5]).toBeCloseTo(1, 5);
    }
    expect(from.Hips[4]).toBeLessThan(0);
    expect(to.Hips[4]).toBeGreaterThan(0);
  }
});
