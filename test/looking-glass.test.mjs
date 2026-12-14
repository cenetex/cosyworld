import { it, expect } from "vitest";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { lookingGlass } from "../v2/card-game/landscape/looking-glass.mjs";

function geometry(night) {
  const batches = buildTerrain(lookingGlass, { x: -13, y: 2, z: 7, night });
  expect(batches).toHaveLength(1);
  expect(batches[0].material).toBe("");
  return batches[0].vertices;
}

it("keeps the entire mirror assembly behind the Attic crossing", () => {
  const vertices = geometry(false);
  expect(vertices.length / 9).toBeLessThan(30000);
  const axis = n => vertices.filter((_, i) => i % 9 === n);
  expect(Math.min(...axis(0))).toBeGreaterThan(-13 - 3.2);
  expect(Math.max(...axis(0))).toBeLessThan(-13 + 3.2);
  expect(Math.min(...axis(1))).toBeLessThanOrEqual(2);
  expect(Math.max(...axis(1))).toBeGreaterThan(2 + 3.5);
  expect(Math.max(...axis(2))).toBeLessThanOrEqual(7 - .8);
  expect(Math.max(...axis(2)) - Math.min(...axis(2))).toBeGreaterThan(1);
});

it("relights the glass at night without moving the geometry", () => {
  const day = geometry(false), night = geometry(true);
  expect(day.length).toBe(night.length);
  expect(day.every((v, i) => i % 9 > 2 || v === night[i])).toBe(true);
  expect(day.some((v, i) => i % 9 === 6 && night[i] > 1.4 * v)).toBe(true);
});
