import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { greekModels, packedModels } from "../v2/card-game/greek-models.mjs";
import fate from "../v2/card-game/assets/fate-stage/cast.json" with { type: "json" };
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const read = file => readFileSync(new URL("../v2/card-game/" + file, import.meta.url));
const load = path => new Response(read(path));
const greek = greekModels(load), fates = packedModels(fate, "Fate", load);
const gl = new Proxy({}, { get: () => () => ({}) });
afterEach(() => vi.unstubAllGlobals());

it.each(["vale", "greek-shipmaster", "fate-death", "greek-guard"])(
  "keeps the authored hair clumps on %s across poses", async id => {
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
    let hair = 0;
    for (let i = 0; i < positions.length / 3; i++) {
      const p = 3*i, f = 4*i;
      if (fibers[f+3] <= 30) continue;
      hair++;
      expect([positions[p], positions[p+1], positions[p+2]]).toEqual([raw[p], raw[p+1], raw[p+2]]);
      const n = Math.hypot(normals[p], normals[p+1], normals[p+2]);
      const tangent = Math.hypot(fibers[f], fibers[f+1], fibers[f+2]);
      if (!(Math.abs(n-1) < .01 && Math.abs(tangent-127) < 2)) throw Error("Invalid lock at vertex " + i);
    }
    expect(hair).toBeGreaterThan(300);
    expect(indices.every(i => i < positions.length / 3)).toBe(true);
    rig.dispose();
    expect(source.equals(Buffer.from(buffer))).toBe(true);
  },
);
