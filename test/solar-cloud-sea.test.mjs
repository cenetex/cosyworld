import { expect, it } from "vitest";
import { realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31 });
const closed = () => false;
async function scene(id) {
  const input = { id, world, painting: backdrop(id, world) };
  const site = realmSite(input);
  const style = site.region.describe(input, closed, closed);
  const { trip, neighbors, roads, views } = realmWindow(input, site, null, closed, closed, 4);
  return prepareRealm(site, style, trip, undefined, neighbors, roads, views);
}
const deep = ({ batches }) => {
  let count = 0;
  for (const { vertices } of batches) for (let i = 1; i < vertices.length; i += 9) if (vertices[i] < -4) count++;
  return count;
};

it("sets the Solar terraces above a sea of cloud within the scene budget", async () => {
  for (const id of ["solar-sun-gate", "solar-practice-court", "solar-cloud-landing"]) {
    const mesh = await scene(id);
    expect(deep(mesh), id).toBeGreaterThan(20000);
    expect(mesh.batches.length, id).toBeLessThanOrEqual(16);
    expect(mesh.batches.every(b => b.vertices.length <= 200000 * 9), id).toBe(true);
  }
});

it("leaves the land under Hoppycat where it was", async () => {
  expect(deep(await scene("hoppycat-prism-foundry"))).toBe(0);
});
