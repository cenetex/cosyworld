import { readFileSync } from "node:fs";
import { expect, it, afterEach, vi } from "vitest";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import {
  portraitEnd,
  portraitView,
  shapePortrait,
} from "../v2/card-game/render/face-view.mjs";

afterEach(() => vi.unstubAllGlobals());

const base = new URL("../v2/card-game/assets/black-pond/", import.meta.url);
const bytes = readFileSync(new URL("vale.glb", base));
const panels = JSON.parse(
  bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
).meshes[0].extras.panels;

async function rig(id) {
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const data = readFileSync(new URL(id + ".glb", base));
  const noop = () => {};
  const uploads = [];
  let tracking = false;
  const gl = {
    createBuffer: () => ({}),
    createVertexArray: noop,
    createTexture: () => ({}),
    bindBuffer: noop,
    bindVertexArray: noop,
    bufferData: (_, values) => {
      if (tracking && values instanceof Float32Array && values.length === 3 * portraitEnd) {
        uploads.push(values.slice());
      }
    },
    enableVertexAttribArray: noop,
    vertexAttribPointer: noop,
    activeTexture: noop,
    bindTexture: noop,
    texImage2D: noop,
    generateMipmap: noop,
    deleteBuffer: noop,
    deleteVertexArray: noop,
    deleteTexture: noop,
  };
  const model = await shoreRig(
    gl,
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
  tracking = true;
  function pose(angle, controls = {}) {
    uploads.length = 0;
    const smile = controls.smile ?? 0;
    const blink = controls.blink ?? 0;
    const eye = controls.eye ?? 0;
    const hasWeights =
      controls.smile !== undefined ||
      controls.blink !== undefined ||
      controls.eye !== undefined;
    const combat = controls.gaze ? { Head: [0, controls.gaze * 25, 0] } : null;
    const camera = {
      turn: controls.anime === false ? -2.62 : angle,
      ...(hasWeights
        ? { portraitWeights: [smile, smile * 0.84, 0, 0.63 * smile + 0.07 * blink, 0, 0, -eye, blink, blink] }
        : {}),
    };
    model.pose(0, "Idle", null, 1, combat, null, camera);
    return uploads.slice();
  }
  return { model, pose };
}

function distance(a, b, [start, end]) {
  let max = 0;
  for (let i = start * 3; i < end * 3; i++)
    max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}

it.each(humanAvatarIds)(
  "updates %s during paused turns and restores the original face exactly",
  async (id) => {
    const { model, pose } = await rig(id);
    const original = pose(0, { anime: false });
    const full = pose(1);
    expect(pose(1)).toHaveLength(0);
    const reverse = pose(-2.1);
    for (const [i, field] of full.entries()) {
      expect(field.length).toBe(3 * panels.hair[0]);
      expect(field.every(Number.isFinite)).toBe(true);
      expect(distance(field, reverse[i], panels.lips)).toBeGreaterThan(0.001);
    }
    const [smile] = pose(-2.1, { smile: 1, blink: 1 });
    expect(distance(smile, reverse[0], panels.lips)).toBeGreaterThan(0.001);
    expect(distance(smile, reverse[0], panels.eyelids)).toBeGreaterThan(0.001);
    const restored = pose(0, { anime: false });
    for (const [i, field] of restored.entries())
      expect(distance(field, original[i], panels.face)).toBe(0);
    expect(restored).toHaveLength(2);
    model.dispose();
  },
);

it("keeps the mouth toward the camera on either profile and eases through eye occlusion", async () => {
  const { model, pose } = await rig("vale");
  const [rest] = pose(0, { anime: false });
  for (const angle of [-2.1, 1.03]) {
    const [profile] = pose(angle);
    const { yaw } = portraitView(model.skin, angle);
    expect(Math.abs(Math.abs(yaw) - Math.PI / 2)).toBeLessThan(0.04);
    const [start, end] = panels.lips;
    let depth = 0;
    for (let i = 3 * start; i < 3 * end; i += 3) {
      depth +=
        -Math.sin(angle) * (profile[i] - rest[i]) +
        Math.cos(angle) * (profile[i + 2] - rest[i + 2]);
    }
    expect(depth / (end - start)).toBeGreaterThan(0.003);
  }
  let [prev] = pose(0.25);
  for (let i = 1; i <= 60; i++) {
    const [next] = pose(0.25 + i / 100);
    expect(distance(prev, next, panels.face)).toBeLessThan(0.0005);
    prev = next;
  }
  model.dispose();
});

it("changes the portrait when the head turns independently of the stage", async () => {
  const { model, pose } = await rig("vale");
  const [first] = pose(0.5, { gaze: -1, eye: 0 });
  const [second] = pose(0.5, { gaze: 1, eye: 0 });
  expect(distance(first, second, panels.lips)).toBeGreaterThan(0.001);
  model.dispose();
});

const across = [0.85208807, 0.03199454, -0.52241964];
const upright = [-0.09994666, 0.98970905, -0.10240441];

function local(points, vertex, axis) {
  return axis.reduce((sum, f, k) => sum + f * points[3 * vertex + k], 0);
}

function span(points, start, end, axis) {
  const values = Array.from({ length: end - start }, (_, i) =>
    local(points, start + i, axis),
  );
  return Math.max(...values) - Math.min(...values);
}

it.each(humanAvatarIds)(
  "opens %s's eyes, tapers the chin, and keeps the smile on the face",
  async (id) => {
    const { model, pose } = await rig(id);
    const [base] = pose(-0.55, { anime: false, smile: 0.9 });
    const [ink] = pose(-0.55, { smile: 0.9 });
    const ratio = (start, end, axis) =>
      span(ink, start, end, axis) / span(base, start, end, axis);
    expect(ratio(2784, 2917, across)).toBeGreaterThan(1.08);
    expect(ratio(3163, 3212, across)).toBeGreaterThan(1.08);
    expect(ratio(0, 46, across)).toBeLessThan(0.95);
    expect(ratio(0, 46, across)).toBeGreaterThan(0.88);
    expect(ratio(...panels.lips, upright)).toBeLessThan(0.97);
    model.dispose();
  },
);

it("smooths a raised bow lip without reversing the middle of the smile", async () => {
  const { model, pose } = await rig("vale");
  const [points, normals] = pose(0, { anime: false });
  const rise = () =>
    0.5 * (local(points, 2503, upright) + local(points, 2505, upright)) -
    local(points, 2504, upright);
  for (let i = 0; i < 3; i++) points[2504 * 3 + i] -= 0.00052 * upright[i];
  expect(rise()).toBeGreaterThan(0.00055);
  shapePortrait(points, normals, { yaw: 0, pitch: 0 });
  expect(Math.abs(rise())).toBeLessThan(0.00028);
  expect(normals.every(Number.isFinite)).toBe(true);
  model.dispose();
});

it.each(humanAvatarIds)(
  "exposes %s's iris colour while keeping both pupils centred during gaze",
  async (id) => {
    const { model, pose } = await rig(id);
    for (const gaze of [-0.45, 0, 0.45]) {
      const [rest, normals] = pose(-0.55, { anime: false, eye: gaze });
      const [ink, adjusted] = pose(-0.55, { eye: gaze });
      for (const [start, end, stop] of [
        [2917, 3029, 3106],
        [3517, 3629, 3709],
      ]) {
        const ratio = (points) =>
          span(points, end, stop, across) / span(points, start, end, across);
        expect(ratio(ink) / ratio(rest)).toBeCloseTo(0.81, 1);
        const centre = (a, b) => {
          const values = Array.from({ length: b - a }, (_, i) =>
            local(ink, a + i, across),
          );
          return (Math.min(...values) + Math.max(...values)) / 2;
        };
        expect(Math.abs(centre(start, end) - centre(end, stop))).toBeLessThan(
          0.002,
        );
        expect(distance(normals, adjusted, [start, stop])).toBe(0);
      }
    }
    model.dispose();
  },
);

it("models the cheekbone and eye socket without changing the rear of the skull", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  const shaped = base.slice();
  shapePortrait(shaped, normals, { yaw: 0, pitch: 0 });
  const forward = [0.51376706, 0.13947167, 0.84651702];
  const depth = (i) => local(shaped, i, forward) - local(base, i, forward);
  expect(depth(2845)).toBeLessThan(-0.0015);
  expect(depth(528)).toBeGreaterThan(0.0015);
  expect(depth(624)).toBe(0);
  model.dispose();
});

it("keeps the outer eye corner level for open and hooded recipes", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  for (const [face, lid] of [
    [undefined, undefined],
    [[1, 1, 1, 1, -0.11], 0.464],
  ]) {
    const shaped = base.slice();
    shapePortrait(shaped, normals.slice(), { yaw: 0, pitch: 0 }, face, lid);
    const tilt =
      (180 / Math.PI) *
      Math.atan2(
        local(shaped, 3229, upright) - local(shaped, 3214, upright),
        Math.abs(local(shaped, 3229, across) - local(shaped, 3214, across)),
      );
    expect(Math.abs(tilt)).toBeLessThan(6);
  }
  model.dispose();
});

it("shapes a face with the plain recipe when a model carries no usable face numbers", async () => {
  const { model, pose } = await rig("vale");
  const [base, normals] = pose(0, { anime: false });
  const plain = base.slice();
  shapePortrait(plain, normals.slice(), { yaw: 0.4, pitch: 0 });
  for (const face of [null, {}, 1.1]) {
    const shaped = base.slice();
    expect(() => shapePortrait(shaped, normals.slice(), { yaw: 0.4, pitch: 0 }, face)).not.toThrow();
    expect(shaped).toEqual(plain);
  }
  model.dispose();
});
