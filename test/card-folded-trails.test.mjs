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
  for (const { from, to, sign, points } of worldTrails()) {
    if (from !== hub && to !== hub) continue;
    const [a, b] = (from === hub) === (sign > 0) ? points : points.slice().reverse();
    const angle = Math.atan2(b[2] - a[2], b[0] - a[0]);
    for (const other of angles)
      expect(Math.acos(Math.cos(angle - other))).toBeGreaterThan(Math.PI / 8);
    angles.push(angle);
  }
  expect(angles).toHaveLength(count);
});

it("winds back horizontally along the pond approach and longer regional walks", () => {
  const returns = [];
  for (const { from, to, points } of worldTrails()) {
    let far = -Infinity;
    for (const [x] of points) {
      if (far - x > 1) {
        returns.push(from + "/" + to);
        break;
      }
      far = Math.max(x, far);
    }
  }
  expect(returns).toContain("clearing/pond");
  expect(returns.length).toBeGreaterThanOrEqual(6);
});
