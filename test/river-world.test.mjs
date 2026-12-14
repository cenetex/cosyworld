import { expect, it } from "vitest";
import weather from "../v2/card-game/weather.json" with { type: "json" };
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { riverWorld } from "../v2/card-game/black-pond/ink/river-world.mjs";
import { sceneBuilder, skyFor } from "../v2/card-game/black-pond/ink/pond-stage.mjs";
import { realmCamera } from "../v2/card-game/black-pond/ink/realm-camera.mjs";
import { project } from "../v2/card-game/black-pond/ink/pond-camera.mjs";

const banks = ["greek-underworld", "greek-aether-bank"];
const route = [...banks, "greek-aether"];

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
  for (const aspect of [0.46, 1.6, 2.3]) for (const arrival of [true, false]) {
    const heights = doors.map((points, i) => {
      const camera = realmCamera(route[i], aspect, arrival);
      const projected = points.map(p => project(p, camera, aspect));
      expect(projected.every(([x, y]) => x > 0 && x < 1 && y > 0 && y < 0.76)).toBe(true);
      const ys = projected.map(p => p[1]);
      return Math.max(...ys) - Math.min(...ys);
    });
    expect(heights[0]).toBeLessThan(heights[1]);
    expect(heights[1]).toBeLessThan(heights[2]);
  }
});
