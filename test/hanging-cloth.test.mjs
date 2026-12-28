import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { foldSkirt } from "../v2/card-game/shore-rest.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const game = new URL("../v2/card-game/", import.meta.url);
const load = greekModels(async file => new Response(readFileSync(new URL(file, game))));
const nell = () => new Uint8Array(readFileSync(new URL("assets/black-pond/nell.glb", game))).buffer;
const model = id => id === "nell" ? nell() : load(id);
const stub = new Proxy({}, { get: () => () => ({}) });

async function dressed(id) {
  let mesh;
  const rig = await shoreRig(stub, await model(id), (_, __, part) => { mesh ??= part; });
  const { positions: p, joints, names } = mesh;
  const weights = weightsOf(await model(id));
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
  return { rig, reach, cloth, mesh, weights };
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

  it.each([["nell", "Apron.Thigh."], ["greek-antigone", "Thigh."], ["greek-antigone-epic", "Thigh."]])("folds all of %s’s skirt to sit down", async (id, thigh) => {
    const { cloth, mesh: { positions, joints, names }, weights } = await dressed(id);
    const [[, start, seated], [, , anchors]] = foldSkirt(id === "nell", names, positions, joints);
    const first = start / 12, root = names.indexOf("Root");
    const skirt = Array.from({ length: cloth.at(-1) - cloth[0] }, (_, i) => cloth[0] + i).filter(i =>
      [0, 1, 2, 3].some(k => weights[4*i+k] > 0 && names[joints[4*i+k]].startsWith(thigh)));
    expect(skirt.length).toBeGreaterThan(100);
    expect(skirt.filter(i => i < first || i >= first + seated.length / 3 || anchors.subarray(4*(i-first), 4*(i-first+1)).some(id => id !== root))).toEqual([]);
  });

  it("brings a short tunic up with the thighs in a seat", async () => {
    const { mesh: { names }, rig } = await dressed("greek-creon");
    rig.pose(0, "Sleep");
    const bone = name => [...rig.skin.subarray(16 * names.indexOf(name), 16 * names.indexOf(name) + 16)];
    const left = bone("Thigh.L"), right = bone("Thigh.R");
    expect(bone("Hang.L")).toEqual(left);
    expect(bone("Hang.R")).toEqual(right);
    bone("Hang.Back").forEach((v, k) => expect(v).toBeCloseTo((left[k] + right[k]) / 2, 5));
  });
});
