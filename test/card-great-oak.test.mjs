import { expect, it } from "vitest";
import { greatOak } from "../v2/card-game/landscape/great-oak.mjs";
import { greatTree, trailDistance, valleyPaths } from "../v2/card-game/landscape/valley.mjs";
import { watershed } from "../v2/card-game/landscape/watershed.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { actorHeight, projectFoot, shoreFloor, trailRoutes } from "../v2/card-game/shore-route.mjs";

const corners = (seed, night = false) => {
  const land = watershed(seed);
  const points = [];
  for (const { vertices } of buildTerrain((kit) => greatOak(kit, land, { night })))
    for (let i = 0; i < vertices.length; i += 9) points.push(vertices.slice(i, i + 3));
  return { land, points };
};

it("grows a tree far larger than a house that leaves every trail open", () => {
  for (const seed of [0, 31, 143]) {
    const { land, points } = corners(seed);
    const away = ([x, , z]) => Math.hypot(x - greatTree.x, z - greatTree.z);
    const top = Math.max(...points.map((p) => p[1])), reach = Math.max(...points.map(away));
    expect(top).toBeGreaterThan(12);
    expect(reach).toBeGreaterThan(7);
    const chest = points.filter((p) => p[1] > 1.5 && p[1] < 3);
    expect(Math.max(...chest.map((p) => p[0])) - Math.min(...chest.map((p) => p[0]))).toBeGreaterThan(2 * actorHeight("vale"));
    for (const [x, y, z] of points) {
      if (y > 3 || trailDistance(x, z) > 0.6) continue;
      expect(y - land.field.surface(x, z).y).toBeLessThan(0.2);
    }
  }
  for (const { points } of valleyPaths)
    for (const [x, , z] of points) expect(Math.hypot(x - greatTree.x, z - greatTree.z)).toBeGreaterThan(greatTree.girth + 1);
});

it("keeps every valley lens out of the trunk", () => {
  const routes = trailRoutes(valleyPaths);
  for (const [w, h] of [[390, 844], [1440, 900]]) for (const leg of valleyPaths.keys()) for (let k = 0; k <= 40; k++) {
    const [x, , z] = routes.camera({ leg, u: k / 40 }, w, h, shoreFloor(h));
    expect(Math.hypot(x - greatTree.x, z - greatTree.z)).toBeGreaterThan(greatTree.girth + 0.6);
  }
});

it("shows a speaker and the face above them in the same picture", () => {
  const routes = trailRoutes(valleyPaths);
  const leg = valleyPaths.findIndex((p) => p.to === "forest-oak" || p.from === "forest-oak"), u = +(valleyPaths[leg].to === "forest-oak");
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const camera = routes.camera({ leg, u }, w, h, shoreFloor(h));
    const see = (point) => projectFoot(point, camera, w, h, shoreFloor(h));
    const eyes = see({ x: greatTree.x, y: 5, z: greatTree.z + greatTree.girth });
    expect(eyes.top).toBeGreaterThan(0.08 * h);
    expect(eyes.left / w).toBeGreaterThan(0.2);
    expect(eyes.left / w).toBeLessThan(0.8);
    const foot = routes.mark("vale", leg, u), head = see({ ...foot, y: foot.y + actorHeight("vale") });
    expect(head.top).toBeGreaterThan(eyes.top);
    expect(see(foot).top).toBeLessThan(h);
  }
});
