import { expect, it } from "vitest";
import { atelier } from "../v2/card-game/realms/aegean-art.mjs";
import { trimmed } from "../v2/card-game/realm-geometry.mjs";

const box = [-2, 2, 0, 3, -4, -1];
const cell = mask => ({ mask, offset: [0, 0, 0], site: { id: "test-court" } });
const crossing = (west, east) => cell((l, r) => l < east && r > west);

function draw(build) {
  const solids = [], faces = [], quiet = () => {};
  build(atelier({
    triangle: (a, b, c) => faces.push([a, b, c]), stroke: quiet, plant: quiet, lamp: quiet,
    solid: (at, whole) => {
      const start = faces.length;
      return () => solids.push({ box: at, whole, faces: faces.slice(start) });
    },
  }, i => i * .37 % 1));
  return { solids, faces };
}

it("leaves a block alone when no road meets it", () => {
  expect(trimmed([{ box }], crossing(5, 6))).toEqual([]);
});

it("draws a block back from a road along its edge", () => {
  const [{ less }] = trimmed([{ box }], crossing(1.6, 4));
  expect(less[1]).toBeLessThanOrEqual(1.6);
  expect(less[1]).toBeGreaterThan(1);
  expect(less.toSpliced(1, 1)).toEqual(box.toSpliced(1, 1));
});

it("takes away a block that a road goes through, and any part-blocked building", () => {
  expect(trimmed([{ box }], cell(() => true))[0]).not.toHaveProperty("less");
  expect(trimmed([{ box, whole: true }], crossing(1.6, 4))[0]).not.toHaveProperty("less");
});

it("builds a temple as one closed building with a back, sides and a roof", () => {
  const { solids, faces } = draw(art => art.temple(0, 0, -3, 5, 3.5, 6));
  expect(solids).toHaveLength(1);
  const [{ box: [l, r, y, t, back, front], whole, faces: inside }] = solids;
  expect(whole).toBe(true);
  expect(inside).toHaveLength(faces.length);
  const points = faces.flat(), span = axis => points.map(p => p[axis]);
  for (const [axis, low, high] of [[0, l, r], [1, y, t], [2, back, front]]) {
    expect(Math.min(...span(axis))).toBeGreaterThanOrEqual(low - .01);
    expect(Math.max(...span(axis))).toBeLessThanOrEqual(high + .01);
  }
  expect(Math.max(...span(2)) - Math.min(...span(2))).toBeGreaterThan(4);
});
