import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import cast from "../v2/card-game/assets/greek-stage/cast.json" with { type: "json" };
import { greekModels } from "../v2/card-game/greek-models.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { shoreRig } from "../v2/card-game/shore-rig.mjs";

const files = new Set(publicAssets.map(({ file }) => file));
const load = greekModels((file) => {
  expect(files.has(file)).toBe(true);
  return new Response(readFileSync(new URL("../v2/card-game/" + file, import.meta.url)));
});

it.each(Object.keys(cast.variants))("loads and poses %s on the shore rig", async (id) => {
  const gl = new Proxy({}, { get: () => () => {} });
  const rig = await shoreRig(gl, await load(id));
  expect(rig.soles).toHaveLength(2);
  for (const clip of ["Idle", "Walk"]) {
    expect(rig.pose(0.25, clip).every(Number.isFinite)).toBe(true);
    expect(rig.skin.every(Number.isFinite)).toBe(true);
  }
  rig.dispose();
});
