import { expect, it } from "vitest";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31 });
const input = id => ({ id, world, painting: backdrop(id, world) });
const style = site => site.region.describe(input(site.id), () => false);

it("ends the cottage boards before the garden, above the grass in both directions", async () => {
  const cottage = realmSite(input("forest-cottage")), garden = realmSite(input("forest-garden"));
  for (const [a, b] of [[cottage, garden], [garden, cottage]]) {
    const route = joinSites(a, b);
    const { rooms, batches } = await prepareRealm(b, style(b), { route, source: style(a) });
    const boards = rooms[0].part.vertices;
    const p = route.mark("vale", 0, a === cottage ? 0 : 1);
    let edge = -Infinity, gap = Infinity;
    for (let i = 0; i < boards.length; i += 7) {
      edge = Math.max(edge, boards[i] - p.x);
      gap = Math.min(gap, Math.abs(boards[i + 1] - p.y));
    }
    expect(edge).toBeLessThan(5.5);
    expect(gap).toBeGreaterThan(0.001);
    expect(batches.length).toBeLessThanOrEqual(16);
    expect(batches.every(b => b.vertices.length <= 200000 * 9)).toBe(true);
  }
});

it("grades the Thetis branch at the Pherae approach in either walking direction", async () => {
  const [town, port, shrine] = ["greek-pherae", "greek-pagasae", "greek-thetis"].map(id => realmSite(input(id)));
  const branch = joinSites(shrine, town);
  for (const [a, b] of [[port, town], [town, port]]) {
    const route = joinSites(a, b);
    const offset = branch.shift.map((n, i) => n + (a === town ? route.shift[i] : 0));
    const neighbors = [{ site: shrine, style: style(shrine), route: branch, offset }];
    const { batches } = await prepareRealm(b, style(b), { route, source: style(a) }, undefined, neighbors);
    const p = route.mark("vale", 0, 0.5);
    let highest = -Infinity;
    for (const { vertices } of batches) {
      for (let i = 0; i < vertices.length; i += 9)
        if (Math.hypot(vertices[i] - p.x, vertices[i + 2] - p.z) < 0.55)
          highest = Math.max(highest, vertices[i + 1]);
    }
    expect(Math.abs(highest - p.y)).toBeLessThan(0.11);
  }
});
