import { expect, it } from "vitest";
import { lookingGlass } from "../v2/card-game/black-pond/ink/looking-glass.mjs";

it("fits the pond aperture and keeps the lit attic behind the engraving", () => {
  const { triangles, paths } = lookingGlass();
  expect(triangles.length).toBeLessThan(6000);
  const valid = ([x, y, z]) =>
    Math.abs(x - 4.04) < 1.04 &&
    Math.abs(y - 1.97) < 2.14 &&
    Math.abs(z - 0.18) < 0.45;
  const pigment = (c) => /^#[a-f0-9]{6}$/.test(c);
  const surface = ([a, b, c, col]) => {
    if (!pigment(col) || ![a, b, c].every(valid)) return false;
    const [x, y, z] = a.map((n, i) => n - b[i]);
    const [u, v, w] = a.map((n, i) => n - c[i]);
    return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) > 1e-8;
  };
  expect(triangles.every(surface)).toBe(true);
  const window = triangles.filter(
    (t) => t[3] === "#fff4bf" || t[3] === "#ffdc79",
  );
  expect(window.length).toBeGreaterThan(40);
  expect(window.every((t) => t.slice(0, 3).every((p) => p[2] < 0.18))).toBe(
    true,
  );
  expect(
    paths.some(
      (p) => p.points.length > 24 && p.points.every((q) => q[2] > 0.18),
    ),
  ).toBe(true);
  expect(
    paths.every(
      (p) =>
        p.width > 0 &&
        pigment(p.color) &&
        p.points.length >= 2 &&
        p.points.every(valid),
    ),
  ).toBe(true);
  expect(lookingGlass().paths).toEqual(paths);
});
