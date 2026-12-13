import { describe, expect, it } from "vitest";
import {
  footfall,
  frameCamera,
  progress,
  projectFoot,
  shoreCamera,
} from "../v2/card-game/shore-route.mjs";

const route = Array.from({ length: 101 }, (_, i) => i / 100);

describe("3D shore paths", () => {
  it("traces the bank, climbs the step and goes around the platform wall", () => {
    for (const companion of [false, true]) {
      const end = footfall(0, 1, companion);
      const start = footfall(1, 0, companion);
      expect(end.x).toBeCloseTo(start.x);
      expect(end.z).toBeCloseTo(start.z);
      expect(end.y).toBeCloseTo(0.608);
      const bank = route.map((u) => footfall(0, u, companion));
      for (const { x, z } of bank) {
        const d =
          Math.hypot((x - 2) * 1.22, (z + 1.26) * 0.885) -
          5.35 +
          0.205 * Math.sin(1.34 * x + 0.22 * z) +
          0.13 * Math.cos(1.76 * z - 0.44 * x);
        expect(d).toBeGreaterThan(1);
        expect(Math.hypot(x + 4.85, z - 4.46)).toBeGreaterThan(0.7);
        expect(Math.hypot(x + 6.67, z - 2.84)).toBeGreaterThan(0.7);
      }
      const yard = route.map((u) => footfall(1, u, companion));
      expect(
        yard.filter((p) => p.x < -8 && p.x > -9).every((p) => p.z > 0),
      ).toBe(true);
      expect(yard.at(-1).x).toBeLessThan(-10);
      expect(yard.at(-1).y).toBeCloseTo(0.32);
    }
  });

  it("reverses each journey along the same route", () => {
    for (const t of route)
      expect(progress(t, true)).toBeCloseTo(progress(1 - t, false));
    expect(progress(0, false)).toBe(0);
    expect(progress(1, false)).toBe(1);
  });

  it.each([
    [390, 844],
    [320, 568],
    [1280, 760],
    [960, 680],
  ])("keeps both walkers in view at %i × %i", (w, h) => {
    for (const leg of [0, 1]) {
      for (const u of route) {
        const camera = frameCamera(
          shoreCamera(leg + u),
          w,
          h,
          0.48,
          { leg, u, pair: true },
          1,
        );
        for (const companion of [true, false]) {
          const point = footfall(leg, u, companion);
          const { left, top, pixels } = projectFoot(point, camera, w, h, 0.48);
          expect(left).toBeGreaterThan(w * 0.14);
          expect(left).toBeLessThan(w * 0.86);
          expect(top - 1.8 * pixels).toBeGreaterThan(0);
          expect(top).toBeLessThan(h * 0.6);
        }
      }
    }
  });
});
