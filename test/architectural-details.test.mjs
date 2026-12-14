import { expect, it } from "vitest";
import { archiveWorld } from "../v2/card-game/black-pond/ink/archive-world.mjs";
import { homeWorld } from "../v2/card-game/black-pond/ink/home-world.mjs";
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { places } from "../v2/card-game/rules.mjs";

const home = ["station", "behind-station", "attic", "forest-cottage", "belfry", "glasshouse"];
const archives = Object.keys(places).filter((id) => /^(hoppycat-|solar-|clearing$)/.test(id));
function draw(id, painting = "", night = false) {
  const g = geometry();
  const make = home.includes(id) ? homeWorld : archiveWorld;
  make(g, { id, painting, night, seed: 852 });
  return g.pack();
}
it.each([...home, ...archives])("keeps the actor marks clear of %s architecture", (id) => {
  const { vertices, strokes } = draw(id, "", true);
  expect(vertices.every(Number.isFinite)).toBe(true);
  expect(strokes.every(Number.isFinite)).toBe(true);
  let headroom = Infinity;
  for (let i = 0; i < vertices.length; i += 7) {
    const x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    if (Math.abs(x) < 1.29 && z > -0.39 && y > 0.71) headroom = Math.min(headroom, y);
  }
  expect(headroom).toBeGreaterThan(2.74);
});
it.each([
  ["attic", 1.55],
  ["forest-cottage", -1.64],
])("cuts through the rear wall of %s for a layered view", (id, x) => {
  const { vertices } = draw(id);
  let far = 0;
  for (let i = 0; i < vertices.length; i += 21) {
    const points = [i, i + 7, i + 14];
    if (points.every((p) => vertices[p + 2] < -4.9 && vertices[p + 1] > 0.3)) far++;
    if (points.every((p) => Math.abs(vertices[p + 2] + 3) < 0.01)) {
      const xs = points.map((p) => vertices[p]),
        ys = points.map((p) => vertices[p + 1]);
      expect(
        Math.min(...xs) < x && Math.max(...xs) > x && Math.max(...ys) > 2.32 && Math.min(...ys) < 2.32,
      ).toBe(false);
    }
  }
  expect(far).toBeGreaterThan(20);
});
it.each([
  ["attic", "attic-lit-cottage.webp"],
  ["behind-station", "behind-station-staff-open.webp"],
  ["hoppycat-signal-jetty", "ship-at-berth.webp"],
  ["solar-bell-court", "bell-court-returned.webp"],
])("keeps the alternate %s landmark in its story state", (id, painting) => {
  expect(draw(id, painting).vertices.length).not.toBe(draw(id).vertices.length);
});
