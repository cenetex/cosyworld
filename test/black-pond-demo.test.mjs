import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  opening,
  planAction,
  sampleAction,
} from "../v2/card-game/black-pond/sequence.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";
import {
  act,
  arrival,
  passage,
  stranded,
} from "../v2/card-game/black-pond/route.mjs";

it("opens the pond in light and returns through the attic in darkness", () => {
  const start = arrival();
  const dark = act(start, "flame");
  expect(act(dark, "cross")).toEqual(dark);
  const attic = act(start, "cross");
  expect(attic.room).toBe("attic");
  expect(passage(attic)).toBeNull();
  expect(act(act(attic, "flame"), "cross")).toEqual(dark);
});

it("leaves a grounded lamp in its room and recovers it on return", () => {
  const bank = act(arrival(), "carry");
  const attic = act(bank, "cross");
  expect(attic).toEqual({ room: "attic", lamp: "pond", lit: true });
  for (const action of ["carry", "flame"])
    expect(act(attic, action)).toEqual(attic);
  expect(act(act(attic, "cross"), "carry")).toEqual(arrival());
});

it("lets Vale start again after leaving the Lamp in the attic", () => {
  const lost = ["cross", "flame", "carry", "cross"].reduce(act, arrival());
  expect(stranded(lost)).toBe(true);
  expect(passage(lost)).toBeNull();
  expect(act(lost, "restart")).toEqual(arrival());
});

const data = readFileSync(
  new URL("../v2/card-game/assets/black-pond/vale.glb", import.meta.url),
);
const length = data.readUInt32LE(12);
const model = JSON.parse(data.toString("utf8", 20, 20 + length));

it("keeps the GLB within the pond renderer's vertex, index and animation limits", () => {
  const [skin] = model.skins;
  expect(skin.joints).toHaveLength(21);
  expect(skin.joints.map((id) => model.nodes[id].name)).toContain("LampSocket");
  expect(model.animations.map((clip) => clip.name)).toEqual([
    "Pond Idle",
    "Walk",
    "Douse",
    "Light",
    "Set Down",
    "Douse Low",
    "Light Low",
    "Ground Idle",
    "Walk Empty",
    "Pick Up",
  ]);
  const clip = model.animations[0];
  const facial = clip.channels.find(({ target }) => target.path === "weights");
  const { input } = clip.samplers[facial.sampler];
  expect(model.accessors[input]).toMatchObject({ count: 193, max: [8] });
  expect(clip.name).toBe("Pond Idle");
  const parts = model.meshes.flatMap((m) => m.primitives);
  expect(parts.map((part) => part.material)).toEqual([0, 1, 2]);
  expect(
    parts.reduce((total, p) => total + model.accessors[p.indices].count / 3, 0),
  ).toBeLessThan(40000);
  for (const part of parts) {
    expect(model.accessors[part.indices].componentType).toBe(5123);
    expect(part.attributes.COLOR_0).toBeDefined();
    if (part.material !== 2) expect(part.attributes.WEIGHTS_0).toBeDefined();
  }
  const parentFirst = new Set();
  for (const id of skin.joints) {
    const ancestor = skin.joints.find((k) =>
      model.nodes[k].children?.includes(id),
    );
    if (ancestor !== undefined) expect(parentFirst.has(ancestor)).toBe(true);
    parentFirst.add(id);
    const rotation = clip.channels.find(
      (c) => c.target.node === id && c.target.path === "rotation",
    );
    const track = clip.samplers[rotation.sampler];
    if (model.accessors[track.output].count !== 2)
      expect(track.input).toBe(input);
  }
});

it("times the wink and two-sided blink independently in the shared body clip", () => {
  const [clip] = model.animations;
  const { sampler, target } = clip.channels.find(
    (c) => c.target.path === "weights",
  );
  const mesh = model.meshes[model.nodes[target.node].mesh];
  const names = mesh.extras.targetNames;
  expect(names).toHaveLength(10);
  expect(names.at(-1)).toBe("Grip.L");
  const [face] = mesh.primitives;
  expect(face.targets).toHaveLength(names.length);
  for (const { POSITION, NORMAL } of face.targets) {
    expect(model.accessors[NORMAL].sparse.indices.componentType).toBe(5123);
    expect(model.accessors[POSITION].sparse.indices.componentType).toBe(5123);
  }
  const floats = (index) => {
    const acc = model.accessors[index];
    const offset =
      28 +
      length +
      (model.bufferViews[acc.bufferView].byteOffset ?? 0) +
      (acc.byteOffset ?? 0);
    return Array.from({ length: acc.count }, (_, i) =>
      data.readFloatLE(offset + i * 4),
    );
  };
  const times = floats(clip.samplers[sampler].input);
  times.forEach((t, frame) => expect(t).toBeCloseTo(frame / 24, 5));
  const weights = floats(clip.samplers[sampler].output);
  expect(weights).toHaveLength(times.length * names.length);
  expect(weights.every(Number.isFinite)).toBe(true);
  expect(weights.slice(-names.length)).toEqual(weights.slice(0, names.length));
  const at = (frame, name) =>
    weights[frame * names.length + names.indexOf(name)];
  expect(at(24, "Blink.R")).toBe(1);
  expect(at(24, "Blink.L")).toBe(1);
  expect(at(52, "Smile.R")).toBeGreaterThan(at(52, "Smile.L"));
  expect(at(80, "Blink.R")).toBe(1);
  expect(at(80, "Blink.L")).toBeLessThan(0.15);
});

function loadVale() {
  const regions = new Map();
  let next = 0,
    bound;
  const noop = () => {};
  const gl = {
    createBuffer: () => ++next,
    bindBuffer: (_, id) => {
      bound = id;
    },
    bufferData: noop,
    createVertexArray: noop,
    bindVertexArray: noop,
    enableVertexAttribArray: noop,
    vertexAttribPointer: noop,
    bufferSubData: (_, offset, positions) => {
      regions.set(bound + "-" + offset, positions.slice());
    },
  };
  const vale = valeModel(
    gl,
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
  return { vale, regions };
}
it("poses the face, skeleton and Lamp together and restores them after eight seconds", () => {
  const { vale, regions } = loadVale();
  const pose = (time) => {
    const lamp = vale.pose(time);
    expect(lamp.every(Number.isFinite)).toBe(true);
    expect(vale.skin.every(Number.isFinite)).toBe(true);
    const [face, hand] = regions.values();
    expect(face.every(Number.isFinite)).toBe(true);
    expect(hand.every(Number.isFinite)).toBe(true);
    return { lamp, skin: vale.skin.slice(), face };
  };
  const start = pose(0);
  const wink = pose(80 / 24);
  expect(wink.lamp).not.toEqual(start.lamp);
  expect(wink.face.some((x, i) => Math.abs(x - start.face[i]) > 0.001)).toBe(
    true,
  );
  const between = pose(79.5 / 24);
  expect(between.face.some((x, i) => x !== wink.face[i])).toBe(true);
  expect(pose(8)).toEqual(start);
});

it("keeps light on the moving eyelids and cheeks independent of grip", () => {
  const { vale, regions } = loadVale();
  function sample(frame) {
    vale.pose(frame / 24);
    const [, , hand, face] = regions.values();
    expect(face.every(Number.isFinite)).toBe(true);
    return { face, hand };
  }
  const start = sample(0);
  for (const frame of [24, 52, 80, 93]) {
    const { face, hand } = sample(frame);
    expect(face.some((x, i) => Math.abs(x - start.face[i]) > 0.1)).toBe(true);
    expect(hand).toEqual(start.hand);
  }
  expect(sample(192)).toEqual(start);
});
it("plants each boot on alternate steps and keeps the grounded Lamp still", () => {
  const { vale } = loadVale();
  for (const name of ["Walk", "Walk Empty"]) {
    const { duration } = vale.clips.get(name);
    const heights = [0, 0];
    for (let i = 0; i < 28; i++) {
      const lamp = vale.pose((i * duration) / 28, name);
      if (name === "Walk Empty") expect(lamp[1]).toBeCloseTo(0.002, 4);
      const heel = [vale.feet[1], vale.feet[7]];
      const toe = [vale.feet[4], vale.feet[10]];
      const soles = heel.map((v, k) => Math.min(v, toe[k]));
      expect(Math.min(...soles)).toBeLessThan(0.02);
      soles.forEach((v, k) => {
        heights[k] = Math.max(heights[k], v);
      });
    }
    expect(Math.min(...heights)).toBeGreaterThan(0.06);
    vale.pose(duration - 0.000001, name);
    const last = vale.skin.slice();
    vale.pose(0, name);
    expect(vale.skin.every((x, i) => Math.abs(x - last[i]) < 0.0001)).toBe(
      true,
    );
  }
});
it("keeps the handle inside the same grip until release and updates finger normals", () => {
  const { vale, regions } = loadVale();
  const joint = model.skins[0].joints.findIndex(
    (id) => model.nodes[id].name === "Hand.L",
  );
  expect(joint).toBeGreaterThanOrEqual(0);
  const hand = vale.skin.subarray(joint * 16, joint * 16 + 16);
  const handleInRestPose = ([x, y, z]) => {
    const top = y + 0.273;
    return [0, 4, 8].map(
      (i) =>
        hand[i] * (x - hand[12]) +
        hand[i + 1] * (top - hand[13]) +
        hand[i + 2] * (z - hand[14]),
    );
  };
  const anchor = handleInRestPose(vale.pose(0));
  const closed = [...regions.values()][2];
  expect(closed.every(Number.isFinite)).toBe(true);
  for (const name of [
    "Pond Idle",
    "Walk",
    "Douse",
    "Light",
    "Set Down",
    "Pick Up",
  ]) {
    const { duration, cue } = vale.clips.get(name);
    const start = name === "Pick Up" ? cue : 0;
    const stop = name === "Set Down" ? cue : duration;
    for (
      let frame = Math.round(start * 24);
      frame <= Math.round(stop * 24);
      frame++
    ) {
      const lamp = vale.pose(frame / 24, name);
      const closing = name === "Pick Up" && lamp[1] <= 0.0021;
      const position = handleInRestPose(lamp);
      expect(
        Math.hypot(...position.map((x, i) => x - anchor[i])),
        name + " " + frame,
      ).toBeLessThan(closing ? 0.005 : 0.001);
    }
  }
  vale.pose(0, "Ground Idle");
  const relaxed = [...regions.values()][2];
  expect(relaxed.every(Number.isFinite)).toBe(true);
  expect(relaxed.some((x, i) => Math.abs(x - closed[i]) > 0.1)).toBe(true);
});
it("grips the handle at contact and stops one-shot clips at the intended height", () => {
  const { vale, regions } = loadVale();
  const floor = vale.pose(0, "Ground Idle"),
    palm = vale.pose(0);
  const same = (a, b) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 4));
  const hand = () => [...regions.values()][1];
  vale.pose(0, "Ground Idle");
  const open = hand();
  for (const name of [
    "Set Down",
    "Pick Up",
    "Douse",
    "Light",
    "Douse Low",
    "Light Low",
  ]) {
    const { duration, cue } = vale.clips.get(name);
    expect(cue).toBeGreaterThan(0);
    expect(cue).toBeLessThan(duration);
    const low = name.endsWith("Low");
    same(vale.pose(0, name), low || name === "Pick Up" ? floor : palm);
    const touch = vale.pose(cue, name);
    if (name === "Douse" || name === "Light")
      expect(touch[1]).toBeGreaterThan(palm[1] + 0.07);
    else same(touch, floor);
    if (name === "Set Down" || name === "Pick Up")
      expect(hand().some((x, i) => Math.abs(open[i] - x) > 0.01)).toBe(true);
    same(
      vale.pose(duration + 2, name),
      low || name === "Set Down" ? floor : palm,
    );
  }
});

it("waits for the wick and the mirror midpoint to change rooms and lighting", () => {
  const { vale } = loadVale();
  const start = opening();
  const [out] = planAction(start, "flame", vale.clips);
  expect(sampleAction(out, out.cue - 0.01).stage.world.lit).toBe(true);
  expect(sampleAction(out, out.cue).stage.world.lit).toBe(false);
  expect(sampleAction(out, out.cue).glow).toBeCloseTo(0.5);
  expect(planAction(out.after, "cross", vale.clips)).toEqual([]);
  const [cross] = planAction(start, "cross", vale.clips);
  expect(sampleAction(cross, cross.cue - 0.01).stage.world.room).toBe("pond");
  const at = sampleAction(cross, cross.cue);
  expect(at.veil).toBe(1);
  expect(at.door).toBe(1);
  expect(at.stage.world.room).toBe("attic");
  expect(sampleAction(cross, cross.duration).door).toBe(0);
});

it("walks back before reaching for a Lamp left on the ground", () => {
  const { vale } = loadVale();
  const actions = (state, action) => planAction(state, action, vale.clips);
  const far = actions(opening(), "walk")[0].after;
  const [set] = actions(far, "carry");
  expect(set.after.lampSide).toBe(1);
  expect(sampleAction(set, set.cue).stage.world.lamp).toBe("pond");
  const [away] = actions(set.after, "walk");
  expect(away.name).toBe("Walk Empty");
  expect(sampleAction(away, away.cue).side).toBeCloseTo(0.5);
  expect(away.after.lampSide).toBe(1);
  const [upstairs] = actions(away.after, "cross");
  expect(actions(upstairs.after, "carry")).toEqual([]);
  expect(actions(upstairs.after, "flame")).toEqual([]);
  const [back] = actions(upstairs.after, "cross");
  const [walk, low] = actions(back.after, "flame");
  expect(walk.after.side).toBe(1);
  expect(low.name).toBe("Douse Low");
  expect(actions(low.after, "flame")[0].name).toBe("Light Low");
  const [returnWalk, pick] = actions(back.after, "carry");
  expect(returnWalk.name).toBe("Walk Empty");
  expect(pick.before.side).toBe(pick.before.lampSide);
  expect(sampleAction(pick, pick.cue - 0.01).stage.world.lamp).toBe("pond");
  expect(sampleAction(pick, pick.cue).stage.world).toEqual(arrival());
});
