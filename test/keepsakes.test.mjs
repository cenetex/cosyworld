import { expect, it } from "vitest";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { kiteAssets } from "../v2/card-game/kite-art.mjs";
import { hasKeepsake, keepsakeModel } from "../v2/card-game/black-pond/ink/keepsakes.mjs";
import { hasRelic } from "../v2/card-game/black-pond/ink/relics.mjs";
import { itemModel } from "../v2/card-game/black-pond/ink/pond-items.mjs";

const pigment = /^#[0-9a-f]{6}$/u;
const point = (p) => p.length === 3 && p.every(Number.isFinite);
it("covers each pack item exactly once and leaves unmodelled ids alone", () => {
  for (const id of Object.keys(packThings)) {
    const owners = [hasKeepsake(id), hasRelic(id), itemModel(id)].filter(Boolean);
    expect(owners.length, id).toBe(1);
  }
  for (const id of ["constructor", "forest-scarf", "unknown", "wilderness-invalid-orb", "lamp"]) {
    expect(keepsakeModel(id)).toBeNull();
  }
});

it("paints finite closed solids with local grips and depth-tested paths", () => {
  for (const id of Object.keys(packThings).filter(hasKeepsake)) {
    const { triangles, paths, grip } = keepsakeModel(id);
    expect(point(grip), id).toBe(true);
    expect(paths.length, id).toBeGreaterThan(1);
    expect(
      paths.every(
        ({ points, color, width }) =>
          points.length >= 2 && points.every(point) && pigment.test(color) && width > 0,
      ),
      id,
    ).toBe(true);
    const vertices = triangles.flatMap((face) => face.slice(0, 3));
    expect(vertices.every(point), id).toBe(true);
    for (const i of [0, 1, 2]) {
      const values = vertices.map((p) => p[i]);
      const lo = Math.min(...values),
        hi = Math.max(...values);
      expect(lo, id).toBeGreaterThanOrEqual(i === 1 ? -1e-6 : -0.532);
      expect(hi, id).toBeLessThanOrEqual(i === 1 ? 1.022 : 0.532);
      expect(grip[i], id).toBeGreaterThanOrEqual(lo - 1e-6);
      expect(grip[i], id).toBeLessThanOrEqual(hi + 1e-6);
    }
    const edges = new Map();
    for (const [a, b, c, color] of triangles) {
      if (!pigment.test(color)) throw Error(id + " has an invalid pigment");
      const [x, y, z] = b.map((v, i) => v - a[i]),
        [r, s, t] = c.map((v, i) => v - a[i]);
      if (Math.hypot(y * t - z * s, z * r - x * t, x * s - y * r) < 1e-10)
        throw Error(id + " has a collapsed face");
      for (const [p, q] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const sign = String(p) < String(q) ? 1 : -1;
        const key = (sign === 1 ? [p, q] : [q, p]).join("|");
        edges.set(key, (edges.get(key) ?? 0) + sign);
      }
    }
    expect(
      [...edges.values()].every((n) => !n),
      id,
    ).toBe(true);
  }
});

it("follows the authored faction kite URLs and retains the original for unknown art", () => {
  const sail = (url) => keepsakeModel("kite", url).triangles[0][3];
  const colors = new Set([sail()]);
  for (const art of kiteAssets) {
    expect(sail("https://example.com/card-game/" + art + "?h=abc#image")).toBe(sail("./" + art));
    colors.add(sail(art));
  }
  expect(colors.size).toBe(kiteAssets.length + 1);
  expect(sail("./kite-unknown.webp")).toEqual(sail());
});
