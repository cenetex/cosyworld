import { readFileSync } from "node:fs";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { expect, it } from "vitest";
import { BEAT_MS } from "../v2/card-game/combat-beats.mjs";
import {
  bendJoint,
  combatCue,
  combatJoints,
  combatRange,
  sampleJoints,
  strikeMark,
  strikeStep,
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

it("draws the bow to the cheek, looses and recovers without dropping the bow arm", async () => {
  const load = greekModels(path =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))));
  const rig = await shoreRig(new Proxy({}, { get: () => () => {} }), await load("greek-guard"), null, 1.84);
  const sample = pose => {
    rig.pose(0, "Ground Idle", null, 1, pose);
    expect(rig.skin.every(Number.isFinite)).toBe(true);
    return side => rig.bone(side).slice(12, 15);
  };
  const stance = (name, ...mounts) => combatJoints("greek-guard", name, false, mounts);
  const bow = stance("threaten", "Hand.L");
  const shot = stance("attack", "Hand.L");
  const at = sample(bow);
  const hand = at("Hand.R"), cheek = at("Head");
  expect(Math.hypot(...hand.map((value, i) => value - cheek[i]))).toBeLessThan(.15);
  expect(at("Hand.L")[2] - hand[2]).toBeGreaterThan(.48);
  const flight = sampleJoints({ start: 0, duration: 400, from: bow, to: shot }, 200);
  expect(flight.draw).toBe(0);
  expect(flight.release).toBeGreaterThan(.3);
  expect(sample(flight)("Hand.L")[2]).toBeGreaterThan(.45);
  const spear = name => stance(name, "Hand.R", "greek-guards-spear", "Forearm.L");
  expect(sample(spear("threaten"))("Hand.R")[2]).toBeLessThan(0);
  expect(sample(spear("attack"))("Hand.R")[2]).toBeGreaterThan(.58);
  const guard = spear("guard");
  const front = sample(guard)("Hand.L")[2];
  const absorbed = sampleJoints({ start: 0, duration: 100, from: guard, to: guard, impact: true }, 55);
  expect(sample(absorbed)("Hand.L")[2]).toBeLessThan(front - .04);
  rig.dispose();
});

it("holds a landed blow before settling and keeps an idle spear upright", () => {
  const { pose, duration, hold } = cue("moth", "resolve");
  expect(pose).toBe("ready");
  const from = combatJoints("moth", "hit", false), to = combatJoints("moth", pose, false);
  const motion = { start: 0, duration, hold, from, to };
  expect(sampleJoints(motion, duration * hold * .9).Chest).toEqual(from.Chest);
  expect(sampleJoints(motion, duration)).toBe(to);
  const spear = ["any-spear"];
  expect(combatJoints("greek-guard", "ready", false, spear).level).toBe(0);
  expect(combatJoints("greek-guard", "attack", false, spear, "spear").level).toBe(1);
  expect(combatJoints("greek-guard", "attack", false, [], "unarmed").level).toBe(0);
});

it("lands the fist on tall, short, guarded and shielded targets", async () => {
  const load = greekModels(path =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))));
  for (const [id, metres] of [["greek-guard", 1.84], ["greek-antigone", 1.68]]) {
    const rig = await shoreRig(new Proxy({}, { get: () => () => {} }), await load(id), null, metres);
    const fist = () => {
      const hand = rig.bone("Hand.R");
      return [0, 1, 2].map(i => hand[12 + i] + .095 * hand[4 + i]);
    };
    rig.pose(0, "Ground Idle", null, 1, combatJoints(id, "ready", false));
    const own = rig.bone("Head")[13];
    for (const outcome of ["hit", "guarded"]) for (const shielded of [false, true]) for (const head of [1.1, 1.36, 1.6]) {
      const blow = combatJoints(id, "attack", false, [], "unarmed");
      const gap = combatRange({ weapon: "unarmed", outcome }, shielded) - strikeStep("unarmed");
      blow.mark = strikeMark(gap, own, head, outcome, shielded);
      rig.pose(0, "Ground Idle", null, 1, blow);
      const [, y, z] = fist();
      expect(Math.hypot(y - blow.mark[0], z - blow.mark[1]), [id, outcome, shielded, head].join(" ")).toBeLessThan(.09);
    }
    rig.pose(0, "Ground Idle", null, 1, combatJoints(id, "threaten", false));
    expect(fist()[2]).toBeLessThan(0);
    const lead = rig.bone("Hand.L")[14];
    expect(lead).toBeGreaterThan(.25);
    rig.dispose();
  }
});

it("folds a body and jolts a shield on the same blow", () => {
  const body = combatJoints("greek-guard", "hit", false, []);
  const shield = combatJoints("greek-guard", "hit", false, ["Forearm.L"]);
  expect(body.Chest[0]).toBeGreaterThan(20);
  expect(shield.Chest[0]).toBeLessThan(-15);
  expect(shield.bind).toBe(1);
  expect(body.FistL).toBeDefined();
  expect(shield.FistL).toBeUndefined();
});
