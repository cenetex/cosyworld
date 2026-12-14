import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { greekModels, packedModels } from "../v2/card-game/greek-models.mjs";
import fate from "../v2/card-game/assets/fate-stage/cast.json" with { type: "json" };
import { shoreRig } from "../v2/card-game/shore-rig.mjs";
import { valeModel } from "../v2/card-game/black-pond/vale.mjs";

const read = file => readFileSync(new URL("../v2/card-game/" + file, import.meta.url));
const load = path => new Response(read(path));
const greek = greekModels(load), fates = packedModels(fate, "Fate", load);
const gl = new Proxy({}, { get: () => () => ({}) });
afterEach(() => vi.unstubAllGlobals());

it.each(["vale", "greek-shipmaster", "fate-death", "greek-guard"])(
  "prepares stable skinned hair on %s across poses and both renderers", async id => {
    vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
    const buffer = id === "vale" ? Uint8Array.from(read("assets/black-pond/vale.glb")).buffer :
      id.startsWith("fate-") ? await fates(id) : await greek(id);
    const source = Buffer.from(buffer.slice(0));
    let mesh;
    const inspect = (material, vao, part) => {
      if (material === 0) mesh = part;
    };
    const rig = await shoreRig(gl, buffer, inspect);
    const { positions, normals, fibers, indices, names, joints } = mesh;
    const raw = new Float32Array(buffer, positions.byteOffset, positions.length);
    const initial = positions.slice();
    for (const state of ["Idle", "Sleep", "Walk", "Idle"]) {
      rig.pose(.5, state);
      expect(rig.skin.every(Number.isFinite)).toBe(true);
    }
    expect(positions.every((p, i) => p === initial[i])).toBe(true);
    let changed = 0;
    for (let i = 0; i < positions.length / 3; i++) {
      const p = 3*i, f = 4*i;
      if (fibers[f+3] <= 0) continue;
      const length = Math.hypot(positions[p]-raw[p], positions[p+1]-raw[p+1], positions[p+2]-raw[p+2]);
      if (length === 0) continue;
      changed++;
      const n = Math.hypot(normals[p], normals[p+1], normals[p+2]);
      const tangent = Math.hypot(fibers[f], fibers[f+1], fibers[f+2]);
      if (!(length < .3 && Math.abs(n-1) < .001 && Math.abs(tangent-127) < 1 &&
          names[joints[f]] === "Head" && fibers[f+3] > 30)) throw Error("Invalid lock at vertex " + i);
    }
    if (id === "greek-guard") expect(changed).toBe(0);
    else expect(changed).toBeGreaterThan(500);
    expect(indices.every(i => i < positions.length / 3)).toBe(true);
    rig.dispose();
    const model = valeModel(gl, buffer, inspect);
    expect(positions.every((v, i) => v === mesh.positions[i])).toBe(true);
    expect(indices.every((v, i) => v === mesh.indices[i])).toBe(true);
    model.dispose();
    expect(source.equals(Buffer.from(buffer))).toBe(true);
  },
);
