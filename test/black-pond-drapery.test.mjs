import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { greekModels, packedModels } from "../v2/card-game/greek-models.mjs";
import fates from "../v2/card-game/assets/fate-stage/cast.json" with { type: "json" };
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";
import { sculptDrapery } from "../v2/card-game/black-pond/drapery.mjs";
import { panels, fiberPaths } from "../v2/card-game/black-pond/ink/fiber-paths.mjs";

const read = name => readFileSync(new URL("../v2/card-game/" + name, import.meta.url));
const response = name => new Response(read(name));
const greek = greekModels(response), fate = packedModels(fates, "Fate", response);
const gl = new Proxy({}, { get: () => () => ({}) });

function body(buffer) {
  const length = new DataView(buffer).getUint32(12, true);
  const { meshes, accessors, bufferViews } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, length)),
  );
  const { attributes: a, indices } = meshes[0].primitives[0];
  function view(index, Type = Float32Array, width = 3) {
    const { bufferView, byteOffset = 0, count } = accessors[index];
    const off = 28 + length + (bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
    return new Type(buffer, off, count * width);
  }
  return {
    positions: view(a.POSITION), colors: view(a.COLOR_0), normals: view(a.NORMAL),
    indices: view(indices, Uint16Array, 1), fibers: view(a._FIBER, Int8Array, 4),
    joints: view(a.JOINTS_0, Uint8Array, 4), weights: view(a.WEIGHTS_0, Float32Array, 4),
    appearance: meshes[0].extras?.appearance,
  };
}

it.each(["vale", "greek-shipmaster", "greek-rhapsode", "fate-blind", "fate-death"])(
  "sculpts %s cloth and shoulder badges once and preserves other details and skinning",
  async id => {
    const bytes = id === "vale" ? Uint8Array.from(read("assets/black-pond/vale.glb")).buffer
      : await (id.startsWith("fate-") ? fate(id) : greek(id));
    const raw = body(bytes), mesh = body(bytes.slice(0));
    const embroidery = sculptDrapery(mesh);
    const { positions, normals, colors, fibers } = mesh;
    const badges = new Map();
    const parts = panels(raw);
    for (const [i, cap] of parts.entries()) {
      if (cap.material >= 0 || cap.stride !== 17 || cap.rings !== 9) continue;
      let start = cap.start + cap.size;
      for (const badge of parts.slice(i+1)) {
        if (badge.start !== start || badge.material !== 0 || ![19, 73].includes(badge.size)) break;
        for (let j = start; j < start + badge.size; j++) badges.set(3*j, 3*cap.start);
        start += badge.size;
      }
    }
    let bent = 0, unmarked = 0, badNormals = 0;
    for (let k = 0; k < positions.length; k += 3) {
      const distance = Math.hypot(...[0,1,2].map(j => positions[k+j] - raw.positions[k+j]));
      if (distance > .004) bent++;
      if (badges.has(k)) {
        const root = badges.get(k);
        const scale = 1 + .26 / (mesh.appearance.build || 1);
        for (const j of [0, 1, 2]) {
          const delta = raw.positions[k+j] - raw.positions[root+j];
          expect(positions[k+j] - positions[root+j]).toBeCloseTo(delta * (j === 1 ? 1.12 : scale), 5);
          expect(colors[k+j]).toBe(raw.colors[k+j]);
        }
      }
      if (fibers[k / 3 * 4 + 3] >= 0 && !badges.has(k)) {
        if (distance || [0,1,2].some(j => normals[k+j] !== raw.normals[k+j] ||
          colors[k+j] !== raw.colors[k+j])) unmarked++;
      } else if (distance > 0) {
        const n = normals.subarray(k,k+3);
        if (Math.abs(Math.hypot(...n) - 1) > .001 ||
            n.reduce((s, v, j) => s + v*raw.normals[k+j], 0) <= 0) badNormals++;
      }
    }
    expect(bent).toBeGreaterThan(500);
    expect(unmarked).toBe(0);
    expect(badNormals).toBe(0);
    for (const key of ["weights", "indices", "joints", "fibers"])
      expect(mesh[key].every((v,i) => v === raw[key][i])).toBe(true);
    if (id === "vale") expect(embroidery.every((v,i) => v === raw.positions[i])).toBe(true);
    else {
      const skirt = panels(mesh).find(p => p.stride === 64 && p.rings > 10);
      const edge = skirt.start * 3;
      expect(colors.subarray(edge, edge + 6*64*3).every((v,i) => v === raw.colors[edge+i])).toBe(true);
      const marks = fiberPaths(mesh, { id, ...mesh.appearance });
      expect(marks.some(p => p.kind === "cloth" && p.points[0] === skirt.start &&
        p.points[1] === skirt.start+1)).toBe(true);
    }
    const once = Buffer.from(positions.buffer.slice(0));
    expect(sculptDrapery(mesh)).toBe(embroidery);
    expect(once.equals(Buffer.from(positions.buffer))).toBe(true);
    const matches = [];
    function inspect(material, vao, model) {
      if (material !== 0) return;
      matches.push(model.positions.every((v,k) => fibers[4*Math.floor(k/3)+3] >= 0 || positions[k] === v));
    }
    const shore = await shoreRig(gl, bytes, inspect);
    for (const name of ["Sleep", "Walk", "Idle"]) {
      shore.pose(.5, name);
      expect(shore.skin.every(Number.isFinite)).toBe(true);
    }
    shore.dispose();
    valeModel(gl, bytes, inspect).dispose();
    expect(matches).toEqual([true, true]);
  },
);
