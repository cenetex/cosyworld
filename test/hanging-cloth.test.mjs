import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const game = new URL("../v2/card-game/", import.meta.url);
const load = greekModels(async file => new Response(readFileSync(new URL(file, game))));
const stub = new Proxy({}, { get: () => () => ({}) });

async function dressed(id) {
  let mesh;
  const rig = await shoreRig(stub, await load(id), (_, __, part) => { mesh ??= part; });
  const { positions: p, joints, names } = mesh;
  const weights = weightsOf(await load(id));
  const wears = i => [0, 1, 2, 3].some(k => weights[4*i+k] > .4 && /^Hang/.test(names[joints[4*i+k]]));
  const cloth = Array.from({ length: p.length / 3 }, (_, i) => i).filter(wears);
  const at = i => [0, 1, 2].map(k => {
    let sum = 0;
    for (let j = 0; j < 4; j++) {
      const m = 16 * joints[4*i+j], w = weights[4*i+j], s = rig.skin;
      sum += w * (s[m+k]*p[3*i] + s[m+4+k]*p[3*i+1] + s[m+8+k]*p[3*i+2] + s[m+12+k]);
    }
    return sum;
  });
  const reach = (clip, time) => {
    rig.pose(time * rig.clips.get(clip).duration, clip);
    const hips = 16 * names.indexOf("Hips") + 14, points = cloth.map(at);
    const z = points.map(q => q[2] - rig.skin[hips]);
    return { front: Math.max(...z), back: -Math.min(...z), low: Math.min(...points.map(q => q[1])) };
  };
  return { reach, cloth };
}

function weightsOf(buffer) {
  const size = new DataView(buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, size)));
  const a = doc.accessors[doc.meshes[0].primitives[0].attributes.WEIGHTS_0];
  return new Float32Array(buffer.slice(28 + size + doc.bufferViews[a.bufferView].byteOffset), 0, 4 * a.count);
}

describe("cloth hangs from the knees and hips", () => {
  beforeAll(() => vi.stubGlobal("createImageBitmap", async () => ({ close() {} })));

  it("keeps a long skirt near the legs through a walk and a crouch", async () => {
    const { reach, cloth } = await dressed("greek-antigone");
    expect(cloth.length).toBeGreaterThan(200);
    for (let i = 0; i < 12; i++) expect(reach("Walk Empty", i / 12).front, `step ${i}`).toBeLessThan(.62);
    const crouch = reach("Pick Up", .8);
    expect(crouch.front).toBeLessThan(.62);
    expect(crouch.low).toBeGreaterThan(-.02);
  });

  it("lets a cloak fall behind a crouch instead of flying out level", async () => {
    const { reach } = await dressed("greek-creon");
    expect(reach("Pick Up", .8).back).toBeLessThan(.75);
  });
});
