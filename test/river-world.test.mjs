import { expect, it } from "vitest";
import weather from "../v2/card-game/weather.json" with { type: "json" };
import { geometry } from "../v2/card-game/realms/pond-world.mjs";
import { riverWorld } from "../v2/card-game/realms/river-world.mjs";
import { sceneBuilder, skyFor } from "../v2/card-game/realms/stage-meta.mjs";
import { project } from "../v2/card-game/realms/pond-camera.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

function liveCamera(id, aspect) {
  const h = 720, w = Math.round(h * aspect), floor = shoreFloor(h);
  const site = routeSite(id);
  const cam = site.region.camera(site, w, h, floor);
  const foot = projectFoot({ x: 0, y: 0.65, z: 0 }, cam, w, h, floor);
  return [...cam, foot.projection[1], 1 - foot.projection[2], 0.5];
}
import { countryside } from "../v2/card-game/landscape/countryside.mjs";
import { celestialHorizon } from "../v2/card-game/landscape/celestial-horizon.mjs";

const banks = ["greek-underworld", "greek-aether-bank"];
const route = [...banks, "greek-aether"];

it.each([banks, ["elysium-void-010", "elysium-void-011"]])("anchors the skyline between %s and %s", (a,b) => {
  const skyline = id => {
    const site = routeSite(id), origin = worldOrigin(site), points = [];
    celestialHorizon({ quad(_, corners) {
      for (const point of corners)
        points.push(point.map((n,i) => n+origin[i]));
    } }, site, origin, {id, seed:31});
    return points;
  };
  const before = skyline(a), after = skyline(b);
  expect(before.length).toBeGreaterThan(400);
  expect(before.length).toBeLessThan(6000);
  expect(after.length).toBe(before.length);
  expect(before.every((p,j) => p.every((n,i) => Math.abs(n-after[j][i])<1e-8))).toBe(true);
});

function build(id, seed = 17) {
  const g = geometry();
  sceneBuilder(id)(g, { id, seed });
  return g.pack();
}

it.each(weather.places.underworld.underground)("keeps the cast floor clear at %s on both visits", (id) => {
  expect(sceneBuilder(id)).toBe(riverWorld);
  expect(skyFor(riverWorld, false)).toBe(skyFor(riverWorld, true));
  const { vertices, strokes } = build(id);
  const again = build(id);
  expect(vertices.every((v, i) => v === again.vertices[i])).toBe(true);
  expect(strokes.every((v, i) => v === again.strokes[i])).toBe(true);
  expect(vertices.byteLength + strokes.byteLength).toBeLessThan(1024 * 1024);
  let headroom = true;
  for (let i = 0; i < vertices.length; i += 7)
    if (vertices[i + 2] > -1.6 && vertices[i + 1] > 0.651) headroom = false;
  expect(headroom).toBe(true);
});

it("keeps the luminous roof and key border intact beyond the river paths", () => {
  const id = "greek-aether", site = routeSite(id);
  const cut = countryside([], worldOrigin(site), 17).clearance(site);
  const { vertices } = build(id);
  let lit = 0;
  for (let i = 0; i < vertices.length; i += 7) {
    const [x,y,z] = vertices.subarray(i, i+3);
    if (vertices[i+6] !== 4 || y < 3.85 || z < -5) continue;
    expect(cut(x,x,y,y,z,z)).toBe(false);
    lit++;
  }
  expect(lit).toBeGreaterThan(100);
});

it("brings the lit opening closer on each leg without showing it above ground", () => {
  expect(sceneBuilder("greek-eleusis-lower-precinct")).not.toBe(riverWorld);
  const doors = route.map((id) => {
    const { vertices } = build(id);
    const points = [];
    for (let i = 0; i < vertices.length; i += 7)
      if (vertices[i + 6] === 4 && vertices[i + 2] < -5 && Math.abs(vertices[i]) < 2.4)
        points.push(vertices.subarray(i, i + 3));
    expect(points.length, id).toBeGreaterThan(0);
    return points;
  });
  for (const aspect of [0.46, 1.6, 2.3]) {
    const heights = doors.map((points, i) => {
      const camera = liveCamera(route[i], aspect);
      const projected = points.map(p => project(p, camera, aspect));
      expect(projected.every(([x, y]) => x > 0 && x < 1 && y > 0 && y < 0.76)).toBe(true);
      const ys = projected.map(p => p[1]);
      return Math.max(...ys) - Math.min(...ys);
    });
    expect(heights[0]).toBeLessThan(heights[1]);
    expect(heights[1]).toBeLessThan(heights[2]);
  }
});
