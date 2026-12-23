import { expect, it } from "vitest";
import { atelier } from "../v2/card-game/realms/aegean-art.mjs";
import { hollow } from "../v2/card-game/landscape/ruin-homes.mjs";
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

const nearestOf = (faces, x, y) => Math.max(...faces.flatMap(([a, b, c]) => {
  const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d;
  const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
  return Math.abs(d) > 1e-6 && u >= 0 && v >= 0 && u + v <= 1 ? [a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])] : [];
}));

it("opens a real door through a thick wall into a room", () => {
  const { solids, faces } = draw(art => art.room(0, .65, -3, 4, 3, 2, [[0, 0, 1.4, 2.2]], {
    wall: "#a8574a", inside: () => art.hearth(0, .656, -4.35, 1),
  }));
  expect(solids).toHaveLength(1);
  expect(solids[0].faces).toHaveLength(faces.length);
  const nearest = (x, y) => nearestOf(faces, x, y);
  expect(nearest(1.4, 1.5)).toBeCloseTo(-3);
  expect(nearest(.6, 2.7)).toBeLessThan(-4.5);
  expect(nearest(0, 1.2)).toBeLessThan(-4);
  const jamb = faces.filter(f => f.every(p => Math.abs(p[0] - .7) < 1e-6)).flat().map(p => p[2]);
  expect(Math.max(...jamb) - Math.min(...jamb)).toBeGreaterThan(.5);
});

it("opens the doors and windows of a small house, by day and by night", () => {
  for (const night of [false, true]) {
    const faces = [], add = p => faces.push([p[0], p[1], p[2]], [p[0], p[2], p[3]]);
    const holes = [{ x: -.5, y: 0, w: .8, h: 1.6 }, { x: .6, y: .9, w: .5, h: .6 }, { x: -.3, y: 2, w: .7, h: .8 }];
    hollow({ quad: (_, p) => add(p), box: () => {} }, { x0: -1.2, x1: 1.2, y: 0, z: -4, h: 3, depth: 2, wall: "#ffffff", night }, holes);
    for (const { x, y, w, h } of holes) {
      expect(nearestOf(faces, x + .05, y + h / 2 + .03)).toBeCloseTo(-5.9);
      expect(nearestOf(faces, x + w / 2 + .03, y + h / 2 + .03)).toBeCloseTo(-4);
    }
  }
});
