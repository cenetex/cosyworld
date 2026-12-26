import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { expressionTrack } from "../v2/card-game/live-expression.mjs";
import { jawHinge } from "../v2/card-game/render/jaw.mjs";
import { portraitEnd } from "../v2/card-game/render/face-view.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

afterEach(() => vi.unstubAllGlobals());

const load = id => Uint8Array.from(readFileSync(new URL(`../v2/card-game/assets/black-pond/${id}.glb`, import.meta.url)));

function rest(id) {
  const bytes = load(id), view = new DataView(bytes.buffer), length = view.getUint32(12, true);
  const data = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const accessor = data.accessors[data.meshes[0].primitives[0].attributes.POSITION];
  const start = 28 + length + (data.bufferViews[accessor.bufferView].byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  return new Float32Array(bytes.buffer.slice(start, start + 12 * portraitEnd));
}

const height = (points, i) => 100 * points[3 * i + 1];
const seam = 2504, lowerRim = 2463, lowerLip = 2727, upperLip = 2645, corners = [2491, 2518], chin = 0, browTop = 3343;

it.each(["vale", "mara", "ash", "nell", "tavi", "rue", "orin", "ada"])("opens %s's lips and chin and holds the corners and brow", id => {
  const closed = rest(id), open = closed.slice();
  jawHinge(open, 1).face();
  const moved = i => height(open, i) - height(closed, i);
  expect(open.every(Number.isFinite)).toBe(true);
  expect(height(open, seam) - height(open, lowerRim)).toBeGreaterThan(0.7);
  expect(moved(lowerLip)).toBeLessThan(-0.7);
  expect(moved(upperLip)).toBeGreaterThan(0);
  expect(moved(chin)).toBeLessThan(-0.15);
  expect(moved(chin)).toBeGreaterThan(-0.5);
  for (const corner of corners) expect(Math.abs(moved(corner))).toBeLessThan(0.1);
  expect(moved(browTop)).toBe(0);
});

it("leaves a closed mouth alone and opens further with a wider jaw", () => {
  const closed = rest("vale");
  expect(jawHinge(closed, 0)).toBeNull();
  const gap = amount => {
    const points = closed.slice();
    jawHinge(points, amount).face();
    return height(points, seam) - height(points, lowerRim);
  };
  expect(gap(0.8)).toBeGreaterThan(gap(0.4) + 0.2);
});

it("carries beard hair down with the chin and leaves the moustache up", () => {
  const face = rest("vale"), hinge = jawHinge(face, 1);
  const point = i => face.slice(3 * i, 3 * i + 3);
  const beard = Float32Array.from([...point(chin), ...point(2656)]), before = beard.slice();
  hinge.beard(beard);
  expect(100 * (beard[1] - before[1])).toBeLessThan(-0.15);
  expect(beard[4]).toBeGreaterThanOrEqual(before[4]);
});

it("opens for speech and shock, more in anger than in grief, and never when mute", () => {
  const widest = (mood, role = "speak", fates = {}) => {
    const sample = expressionTrack("vale");
    let most = 0;
    for (let t = 0; t < 8; t += 1 / 60) most = Math.max(most, sample(t, role, "right", fates, mood, null, 0.05).weights[9]);
    return most;
  };
  expect(widest("calm")).toBeGreaterThan(0.5);
  expect(widest("angry")).toBeGreaterThan(widest("sad") + 0.2);
  expect(widest("shocked", "react")).toBeGreaterThan(0.8);
  expect(widest("calm", "react")).toBe(0);
  expect(widest("calm", "listen")).toBe(0);
  for (const mood of ["calm", "angry", "shocked"]) expect(widest(mood, "speak", { mute: true })).toBe(0);
});

it("moves the drawn mouth, closes it again and keeps a sleeper's shut", async () => {
  const gl = new Proxy({}, { get: (_, key) => key === "bufferData" ? () => {} : () => ({}) });
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  const rig = await shoreRig(gl, load("vale").buffer);
  const pose = (name, jaw) => {
    rig.pose(0.4, name, null, 1, null, null, { turn: 0.15, portraitWeights: [0, 0, 0, 0, 0, 0, 0, 0, 0, jaw] });
    return rig.gape;
  };
  expect(pose("Idle", 0.8)).toBeCloseTo(0.8);
  expect(pose("Sleep", 0.8)).toBe(0);
  expect(pose("Idle", 0.8)).toBeCloseTo(0.8);
  expect(pose("Idle", 0)).toBe(0);
  rig.dispose();
});
