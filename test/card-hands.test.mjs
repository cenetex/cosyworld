import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { combatJoints, sampleJoints } from "../v2/card-game/shore-combat.mjs";
import { talkPose } from "../v2/card-game/talk-poses.mjs";
import { packedModels } from "../v2/card-game/greek-models.mjs";
import { handShapes } from "../v2/card-game/shore-hands.mjs";
import { propMount } from "../v2/card-game/shore-gear.mjs";

const game = new URL("../v2/card-game/", import.meta.url);
const read = path => Uint8Array.from(readFileSync(new URL(path, game))).buffer;
const gl = new Proxy({}, { get: () => () => ({}) });
const sides = ["L", "R"], arms = side => ["UpperArm", "Forearm", "Hand"].map(name => name + "." + side);
beforeAll(() => vi.stubGlobal("createImageBitmap", async () => ({ close() {} })));
afterAll(() => vi.unstubAllGlobals());

const people = readdirSync(new URL("assets/black-pond/", game)).filter(name => name.endsWith(".glb"))
  .map(name => [name.slice(0, -4), async () => read("assets/black-pond/" + name)]);
for (const stage of ["greek", "ruby", "solar", "fate", "visitors"]) {
  const root = "assets/" + stage + "-stage/", cast = JSON.parse(readFileSync(new URL(root + "cast.json", game)));
  const load = packedModels(cast, stage, async file => new Response(readFileSync(new URL(file, game))));
  const models = new Map(Object.entries(cast.actors).map(([id, { appearance }]) => [[appearance?.cut, appearance?.frame].join(), id]));
  for (const id of models.values()) people.push([id, () => load(id)]);
}

function hands(buffer) {
  const length = new DataView(buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const names = doc.skins[0].joints.map(node => doc.nodes[node].name);
  const { POSITION, JOINTS_0, WEIGHTS_0 } = doc.meshes[0].primitives[0].attributes;
  const array = (index, Type, size) => {
    const { bufferView, byteOffset = 0, count } = doc.accessors[index];
    return new Type(buffer, 28 + length + (doc.bufferViews[bufferView].byteOffset ?? 0) + byteOffset, count * size);
  };
  const points = array(POSITION, Float32Array, 3), joints = array(JOINTS_0, Uint8Array, 4), weights = array(WEIGHTS_0, Float32Array, 4);
  const bind = array(doc.skins[0].inverseBindMatrices, Float32Array, 16);
  return sides.map(side => {
    const [, fore, hand] = arms(side).map(name => names.indexOf(name));
    const parts = ["Hand", "Fingers", "Tips", "Thumb"].map(name => names.indexOf(name + "." + side));
    const own = [], closing = [];
    for (let i = 0; i < points.length / 3; i++) {
      let held = 0;
      for (let k = 0; k < 4; k++) if (parts.includes(joints[4 * i + k])) held += weights[4 * i + k];
      if (held > .9) own.push(Array.from(points.subarray(3 * i, 3 * i + 3)));
      if (held > .9 && joints[4 * i] === parts[2]) closing.push(Array.from(points.subarray(3 * i, 3 * i + 3)));
    }
    const joint = id => {
      const m = bind.subarray(16 * id, 16 * id + 16);
      return [0, 1, 2].map(i => -(m[12] * m[4 * i] + m[13] * m[4 * i + 1] + m[14] * m[4 * i + 2]));
    };
    const wrist = joint(hand), far = own.map(p => Math.hypot(...p.map((v, i) => v - wrist[i])));
    const tips = own.filter((_, i) => far[i] > .8 * Math.max(...far));
    const tip = [0, 1, 2].map(i => tips.reduce((sum, p) => sum + p[i], 0) / tips.length);
    return { side, fore, hand, elbow: joint(fore), wrist, tip, reach: Math.max(0, ...far), arm: Math.hypot(...joint(fore).map((v, i) => v - wrist[i])), closing, last: parts[2] };
  });
}

function place(skin, id, [x, y, z]) {
  const m = skin.subarray(16 * id, 16 * id + 16);
  return [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
}

function bent({ fore, hand, elbow, wrist, tip }, skin) {
  const [a, b, c] = [place(skin, fore, elbow), place(skin, hand, wrist), place(skin, hand, tip)];
  const line = b.map((v, i) => v - a[i]), palm = c.map((v, i) => v - b[i]);
  return Math.acos(line.reduce((sum, v, i) => sum + v * palm[i], 0) / Math.hypot(...line) / Math.hypot(...palm)) * 180 / Math.PI;
}

it.each(people)("gives %s two whole hands", async (_, load) => {
  for (const { reach } of hands(await load())) expect(reach).toBeGreaterThan(.12);
});

it.each(people)("gives %s two arms of one build", async (_, load) => {
  const [left, right] = hands(await load());
  for (const part of ["reach", "arm"]) {
    const ratio = right[part] / left[part];
    expect(ratio, part).toBeGreaterThan(.8);
    expect(ratio, part).toBeLessThan(1.25);
  }
});

it.each(people)("lets %s open and close each hand", async (_, load) => {
  const buffer = await load(), both = hands(buffer), rig = await shoreRig(gl, buffer);
  const lampInHand = !rig.clips.has("Ground Idle");
  for (const hand of both.filter(({ side }) => side === "R" || !lampInHand)) {
    const span = shape => {
      rig.pose(0, "Ground Idle", null, 1, { ["Grasp." + hand.side]: handShapes[shape] });
      const wrist = place(rig.skin, hand.hand, hand.wrist);
      const far = hand.closing.map(point => Math.hypot(...place(rig.skin, hand.last, point).map((v, i) => v - wrist[i])));
      return far.reduce((sum, v) => sum + v, 0) / far.length;
    };
    const [open, grip, fist] = ["open", "grip", "fist"].map(span);
    expect(grip).toBeLessThan(.85 * open);
    expect(fist).toBeLessThan(.7 * open);
  }
  rig.dispose();
});

it.each(people)("hangs the hands of %s by the thighs, palms in", async (_, load) => {
  const rig = await shoreRig(gl, await load());
  if (rig.clips.has("Ground Idle")) for (const time of [0, 1.5]) {
    rig.pose(time, "Ground Idle");
    for (const [side, inward] of [["R", 1], ["L", -1]]) {
      const m = rig.bone("Hand." + side), along = k => m.slice(4 * k, 4 * k + 3).map((v, _, all) => v / Math.hypot(...all));
      expect(along(1)[1]).toBeLessThan(-.9);
      expect(along(2)[0] * inward).toBeGreaterThan(.75);
      expect(along(2)[1]).toBeLessThan(.2);
    }
  }
  rig.dispose();
});

it("opens a seated hand once it lets go of the lamp", async () => {
  const buffer = await people.find(([name]) => name === "ada")[1](), rig = await shoreRig(gl, buffer);
  const palm = () => { rig.pose(0, "Idle"); return rig.bone("Hand.L").slice(8, 11); };
  expect(palm()[1]).toBeGreaterThan(.3);
  rig.holding.empty = 1;
  expect(palm()[1]).toBeLessThan(-.8);
  rig.dispose();
});

const tones = ["calm", "warm", "amused", "guarded", "angry", "afraid", "sad", "shocked", "question", "refusal", "listen", "wait"];
const talks = tones.flatMap(tone => {
  const found = new Map();
  for (let i = 0; i < 60; i++) { const pose = talkPose("vale", "line" + i, tone); found.set(pose.name, pose.angles); }
  return [...found];
});
const gear = [[], ["greek-guards-spear"], ["greek-strung-bow"], ["greek-guard-shield"], ["greek-guards-spear", "greek-guard-shield"]]
  .map(items => items.flatMap(item => [propMount(item).bone, item]));

it.each(people)("keeps both wrists of %s within a human bend in every pose", async (name, load) => {
  const buffer = await load(), both = hands(buffer), rig = await shoreRig(gl, buffer);
  const check = label => {
    for (const hand of both) {
      const angle = bent(hand, rig.skin);
      if (!(angle < 90)) throw Error(`${name} folds ${hand.side} by ${angle} in ${label}`);
    }
  };
  for (const [clip, { duration }] of rig.clips)
    for (let t = 0; t < Math.min(duration, 4); t += .1) { rig.pose(t, clip); check(clip); }
  for (const rest of ["Sleep", "Repose"]) { rig.pose(0, rest); check(rest); }
  for (const [talk, angles] of talks) for (const clip of ["Ground Idle", "Idle"]) if (rig.clips.has(clip)) {
    rig.pose(0, clip, null, 1, angles);
    check(talk);
  }
  for (const mounts of gear) for (const held of [false, true]) {
    let from = combatJoints(name, "ready", held, mounts);
    for (const stance of ["guard", "threaten", "attack", "hit", "ready", "beaten"]) {
      const cue = { start: 0, duration: 100, from, to: combatJoints(name, stance, held, mounts) };
      for (let t = 0; t <= 100; t += 10) { rig.pose(0, "Ground Idle", null, 1, sampleJoints(cue, t)); check(stance); }
      from = cue.to;
    }
  }
  rig.dispose();
});
