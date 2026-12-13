import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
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
  expect(model.animations).toHaveLength(1);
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
  expect(names).toHaveLength(9);
  const [face] = mesh.primitives;
  expect(face.targets).toHaveLength(names.length);
  for (const { POSITION } of face.targets) {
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

it("poses the face, skeleton and Lamp together and restores them after eight seconds", () => {
  let face;
  const noop = () => {};
  const gl = {
    createBuffer: noop,
    bindBuffer: noop,
    bufferData: noop,
    createVertexArray: noop,
    bindVertexArray: noop,
    enableVertexAttribArray: noop,
    vertexAttribPointer: noop,
    bufferSubData: (_, offset, positions) => {
      expect(offset).toBe(0);
      face = positions.slice();
    },
  };
  const vale = valeModel(
    gl,
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
  const pose = (time) => {
    const lamp = vale.pose(time);
    expect(lamp.every(Number.isFinite)).toBe(true);
    expect(vale.skin.every(Number.isFinite)).toBe(true);
    expect(face.every(Number.isFinite)).toBe(true);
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
