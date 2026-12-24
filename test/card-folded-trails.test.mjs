import { expect, it } from "vitest";
import { worldTrails } from "../v2/card-game/realm-routes.mjs";
import { spiral } from "../v2/card-game/landscape/spiral.mjs";

it("nests smaller opposing curls without displacing the mouth, hinge or tip", () => {
  for (const t of [0, .5, 1]) expect(spiral(t)).toEqual(spiral(t, 1));
  for (let level = 2; level <= 3; level++) {
    const offset = t => spiral(t, level).map((v, i) => v - spiral(t, level - 1)[i]);
    const a = offset(.1875), b = offset(.6875);
    expect(Math.hypot(...a)).toBeGreaterThan(.01);
    expect(Math.hypot(a[0] + b[0], a[1] + b[1])).toBeLessThan(1e-12);
  }
});

it.each([["clearing", 7], ["greek-argive-jury", 3]])("separates the first steps out of %s", (hub, count) => {
  const angles = [];
  for (const { from, to, sign, points, at } of worldTrails()) {
    if ((from !== hub && to !== hub) || (at && at !== hub)) continue;
    const [a, b] = (at ? sign > 0 : (from === hub) === (sign > 0)) ? points : points.slice().reverse();
    const angle = Math.atan2(b[2] - a[2], b[0] - a[0]);
    for (const other of angles)
      expect(Math.acos(Math.cos(angle - other))).toBeGreaterThan(Math.PI / 8);
    angles.push(angle);
  }
  expect(angles).toHaveLength(count);
});

it("gives filmed exits from a place their own spots to tap, but not yet on the pond path", () => {
  const exits = new Map();
  for (const { from, to, sign, points, at } of worldTrails()) {
    if (!at) continue;
    const walk = sign > 0 ? points : points.slice().reverse();
    if (!exits.has(at)) exits.set(at, []);
    exits.get(at).push({ next: at === from ? to : from, walk: walk.slice(0, 11) });
  }
  const shared = new Set();
  for (const [place, ways] of exits) for (const [i, a] of ways.entries())
    for (const b of ways.slice(i + 1))
      if (Math.max(...a.walk.map((p, k) => Math.hypot(...p.map((v, j) => v - b.walk[k][j])))) < .9) shared.add(place);
  expect([...shared]).toEqual(["pond"]);
});
