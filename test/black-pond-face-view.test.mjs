import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";
import { portraitView } from "../v2/card-game/black-pond/face-view.mjs";

const base = new URL("../v2/card-game/assets/black-pond/", import.meta.url);
const bytes = readFileSync(new URL("vale.glb", base));
const panels = JSON.parse(
  bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
).meshes[0].extras.panels;

function rig(id) {
  const data = readFileSync(new URL(id + ".glb", base));
  const noop = () => {};
  const uploads = [];
  const model = valeModel(
    {
      createBuffer: () => ({}),
      createVertexArray: noop,
      bindBuffer: noop,
      bindVertexArray: noop,
      bufferData: noop,
      enableVertexAttribArray: noop,
      vertexAttribPointer: noop,
      bufferSubData: (_, offset, values) => {
        if (!offset) uploads.push(values.slice());
      },
      deleteBuffer: noop,
      deleteVertexArray: noop,
    },
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
  function pose(angle, controls = {}) {
    uploads.length = 0;
    model.pose(0, "Pond Idle", null, 1, { anime: true, angle, ...controls });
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
  (id) => {
    const { model, pose } = rig(id);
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

it("keeps the mouth toward the camera on either profile and eases through eye occlusion", () => {
  const { model, pose } = rig("vale");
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

it("changes the portrait when the head turns independently of the stage", () => {
  const { model, pose } = rig("vale");
  const [first] = pose(0.5, { gaze: -1, eye: 0 });
  const [second] = pose(0.5, { gaze: 1, eye: 0 });
  expect(distance(first, second, panels.lips)).toBeGreaterThan(0.001);
  model.dispose();
});
