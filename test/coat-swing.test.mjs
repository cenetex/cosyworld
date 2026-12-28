import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const assets = new URL("../v2/card-game/assets/black-pond/", import.meta.url);
const open = async file => {
  const buffer = Uint8Array.from(readFileSync(new URL(file, assets))).buffer, data = new Uint8Array(buffer);
  const doc = JSON.parse(new TextDecoder().decode(data.slice(20, 20 + new DataView(buffer).getUint32(12, true))));
  const names = doc.skins[0].joints.map(i => doc.nodes[i].name);
  return { names, rig: await shoreRig(new Proxy({}, { get: () => () => ({}) }), buffer) };
};
const swing = ({ names, rig }, joint) => {
  const at = name => rig.skin.subarray(16 * names.indexOf(name), 16 * names.indexOf(name) + 11);
  const coat = at(joint), hips = at("Hips");
  const trace = [0, 4, 8].reduce((sum, k) => sum + coat[k] * hips[k] + coat[k + 1] * hips[k + 1] + coat[k + 2] * hips[k + 2], 0);
  const size = Math.hypot(...hips.subarray(0, 3)) * Math.hypot(...coat.subarray(0, 3));
  return Math.acos(Math.min(1, Math.max(-1, (trace / size - 1) / 2))) * 180 / Math.PI;
};
const widest = (model, clip, prior, mix) => {
  const { duration } = model.rig.clips.get(clip);
  return Math.max(...Array.from({ length: 24 }, (_, i) => {
    model.rig.pose(duration * i / 24, clip, prior, mix);
    return Math.max(swing(model, "Coat.L"), swing(model, "Coat.R"));
  }));
};

beforeAll(() => vi.stubGlobal("createImageBitmap", async () => ({ close() {} })));
afterAll(() => vi.unstubAllGlobals());

it.each([["vale.glb", "Walk Empty"], ["rue.glb", "Walk"], ["cast/keeper.glb", "Walk"]])("keeps the coat of %s close to the hips through %s", async (file, clip) => {
  const model = await open(file), most = widest(model, clip);
  expect(most).toBeGreaterThan(2);
  expect(most).toBeLessThan(16);
});

it("moves between two walks without a jump in the coat", async () => {
  const model = await open("vale.glb");
  const alone = widest(model, "Walk Empty"), blended = widest(model, "Walk Empty", { name: "Walk", time: .3 }, .5);
  expect(blended).toBeLessThan(alone + 3);
});
