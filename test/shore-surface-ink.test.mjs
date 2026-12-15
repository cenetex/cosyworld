import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { shoreStrokes } from "../v2/card-game/shore-actor-render.mjs";
import { ribbons, strokeCoverage, strokePart } from "../v2/card-game/black-pond/ink/surface-ink.mjs";

it("brings line detail back gradually as the projected head grows", () => {
  expect(strokeCoverage(12)).toEqual([0, 0]);
  expect(strokeCoverage(24)).toEqual([0.5, 0]);
  expect(strokeCoverage(46)).toEqual([1, 0.5]);
  expect(strokeCoverage(80)).toEqual([1, 1]);
  expect(strokeCoverage(Infinity)).toEqual([1, 1]);
});

it("keeps recognisable eyes, lips, grip and lamp in a distant silhouette", () => {
  function level(kind, id) {
    const path = { kind, id, points: [0, 1], width: 2, color: "#ffffff" };
    const { data } = ribbons([path]);
    return [data[3], data[14]];
  }
  for (const mark of ["L.lash", "R.brow", "R.pupil", "L.glint", "lip.seam"])
    expect(level("face", "face." + mark)).toEqual([-1, 1]);
  expect(level("cloth", "moth-smile-14113")).toEqual([-1, 1]);
  expect(level("cloth", "keeper-eye-2048")).toEqual([-1, 1]);
  expect(level("hand", "grip-thumb")).toEqual([-1, 1]);
  expect(level("lamp", "lamp-wick")).toEqual([-1, 1]);
  expect(level("face", "face.L.iris")).toEqual([-2, 2]);
  expect(level("face", "face.L.crease")).toEqual([-3, 3]);
  expect(level("cloth", "keeper-numeral-1536")).toEqual([-3, 3]);
});

it("tags each eye so the lids can hide its ink", () => {
  const tag = (id) => {
    const { data } = ribbons([{ kind: "face", id, points: [0, 1], width: 2, color: "#ffffff" }]);
    expect(data.length % 11).toBe(0);
    return [data[3], data[6]];
  };
  expect(tag("face.R.pupil")).toEqual([-1, -4]);
  expect(tag("face.L.iris")).toEqual([-2, -5]);
  expect(tag("face.R.water")).toEqual([-3, -6]);
  expect(tag("face.L.water")).toEqual([-3, -7]);
  expect(tag("face.L.brow")).toEqual([-1, 0]);
});

it("matches every stroke to the rendered skin through blinks, grip and skirt folds", async () => {
  const load = greekModels(path =>
    new Response(readFileSync(new URL("../v2/card-game/" + path, import.meta.url))));
  let vao, buffer, body, anchors, paths;
  const live = new Set();
  const allocate = () => { const item = {}; live.add(item); return item; };
  const release = item => live.delete(item);
  const gl = new Proxy({
    createVertexArray: allocate, createBuffer: allocate,
    deleteVertexArray: release, deleteBuffer: release,
    bindVertexArray: array => { vao = array; },
    bindBuffer: (_, target) => { buffer = target; },
    vertexAttribPointer: slot => { vao[slot] = buffer; },
    bufferData: (_, data) => { buffer.bytes = Buffer.from(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); },
    bufferSubData: (_, start, values, offset = 0, length = values.length) => {
      const view = values.subarray(offset, offset + length);
      buffer.bytes.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength), start);
      buffer.writes = (buffer.writes ?? 0) + 1;
    },
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const id = "greek-antigone";
  const rig = await shoreRig(gl, await load(id), (material, array, mesh) => {
    if (material !== 0) return;
    body = array;
    paths = shoreStrokes(id, material, mesh);
    anchors = strokePart(material, mesh, paths);
    expect(anchors.count).toBeLessThan(mesh.positions.length / 6);
  });
  const ids = [...new Set(paths.flatMap(p => p.points))].sort((a, b) => a - b);
  expect(anchors.count).toBe(ids.length);
  expect(anchors.paths.map(p => p.points.map(i => ids[i]))).toEqual(paths.map(p => p.points));
  for (const name of ["Idle", "Sleep", "Walk Empty"]) {
    rig.pose(.28, name, null, 1, null, null, { turn: .47, ray: [0, 0, .2] });
    for (const [slot, stride] of [[0, 12], [3, 4], [4, 16]]) {
      const source = body[slot].bytes;
      const expected = Buffer.concat(ids.map(i => source.subarray(i * stride, (i + 1) * stride)));
      expect(anchors.vao[slot].bytes.equals(expected), name + " slot " + slot).toBe(true);
    }
  }
  expect(anchors.vao[0].writes).toBeGreaterThan(2);
  expect(anchors.vao[3].writes).toBe(2);
  rig.dispose();
  expect(live.size).toBe(0);
});
