import { expect, it } from "vitest";
import { clamp, cross, dot, hash, mix, smooth } from "../v2/card-game/math.mjs";

it("shares pure scalar and vector helpers", () => {
  expect([clamp(-1), clamp(2), clamp(.25), clamp(9, -2, 4)]).toEqual([0, 1, .25, 4]);
  expect([mix(2, 6, .25), smooth(0), smooth(.5), smooth(1)]).toEqual([3, 0, .5, 1]);
  expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
  expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
  expect(hash(3, 1)).toBe(hash(3, 1));
  expect(hash(3, 1)).not.toBe(hash(3, 2));
  expect(hash(3, 1)).toBeGreaterThanOrEqual(0);
  expect(hash(3, 1)).toBeLessThan(1);
});
