import { it, expect } from "vitest";
import { itemModel } from "../v2/card-game/black-pond/ink/pond-items.mjs";

const paint = /^#[0-9a-f]{6}$/;
const point = (p) => p.length === 3 && p.every(Number.isFinite);
it.each(["lamp", "oil", "cloth", "bell"])(
  "binds strokes to closed, grounded %s geometry",
  (id) => {
    const { triangles, paths, grip } = itemModel(id);
    const edges = new Map();
    const vertices = [];
    for (const [a, b, c, color] of triangles) {
      vertices.push(a, b, c);
      if (!paint.test(color)) throw Error("Invalid pigment");
      const [x, y, z] = b.map((v, i) => v - a[i]),
        [u, v, w] = c.map((q, i) => q - a[i]);
      if (Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) < 1e-10)
        throw Error("Collapsed triangle");
      for (const [from, to] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const order = String(from) < String(to) ? 1 : -1;
        const key = order > 0 ? [from, to].join("|") : [to, from].join("|");
        edges.set(key, (edges.get(key) || 0) + order);
      }
    }
    expect(vertices.every(point)).toBe(true);
    expect([...edges.values()].every((n) => n === 0)).toBe(true);
    for (const k of [0, 1, 2]) {
      const coordinates = vertices.map((p) => p[k]);
      const min = Math.min(...coordinates),
        max = Math.max(...coordinates);
      expect(max - min).toBeGreaterThan(0.25);
      expect(grip[k]).toBeGreaterThanOrEqual(min);
      expect(grip[k]).toBeLessThanOrEqual(max);
      if (k === 1) expect(min).toBe(0);
    }
    expect(paths.length).toBeGreaterThan(20);
    expect(
      paths.every(
        ({ points, color, width }) =>
          points.length >= 2 &&
          points.every(point) &&
          paint.test(color) &&
          width > 0,
      ),
    ).toBe(true);
    expect(triangles.some((t) => ["#ffdc79", "#fff4bf"].includes(t[3]))).toBe(
      id === "lamp",
    );
  },
);
it("exposes the flame separately from the handle and leaves unknown props alone", () => {
  const { grip, wick } = itemModel("lamp");
  expect(wick[1]).toBeGreaterThan(0);
  expect(wick[1]).toBeLessThan(grip[1]);
  expect(itemModel("unknown")).toBeNull();
});
