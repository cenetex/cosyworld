import { cypress } from "../v2/card-game/landscape/coast.mjs";
import { buildCadmea } from "../v2/card-game/shore-cadmea.mjs";
import { roadHeight } from "../v2/card-game/shore-escort.mjs";
import { theban } from "../v2/card-game/shore-materials.mjs";
import { expect, it } from "vitest";
import { buildBank } from "../v2/card-game/landscape/bank.mjs";
import { groves } from "../v2/card-game/landscape/groves.mjs";
import { watershed } from "../v2/card-game/landscape/watershed.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";

it.each([0, 23, 143, 0xffffffff])(
  "packs seed %i into the existing landscape batches",
  (seed) => {
    const bank = buildTerrain(buildBank, { seed, station: true });
    const valley = buildTerrain((kit) => groves(kit, watershed(seed)));
    expect(bank).toHaveLength(4);
    expect(valley).toHaveLength(1);
    const count = (batches) =>
      batches.reduce((n, { vertices }) => n + vertices.length / 9, 0);
    expect(count(bank)).toBeLessThan(75_000);
    expect(count(valley)).toBeLessThan(95_000);
  },
);

it("joins cypress faces along every crown edge within the old triangle budget", () => {
  const [{ vertices }] = buildTerrain(kit => cypress(kit, 21, 2.38, -17.5, 4.3));
  const edges = new Map();
  for (let i = 0; i < vertices.length; i += 27) {
    if (vertices[i + 8] !== theban.needles.effect) continue;
    const points = [i, i + 9, i + 18].map(j => vertices.slice(j, j + 3).join(","));
    if (new Set(points).size < 3) continue;
    for (let k = 0; k < 3; k++) {
      const edge = [points[k], points[(k + 1) % 3]].sort().join("/");
      edges.set(edge, 1 + (edges.get(edge) ?? 0));
    }
  }
  expect(new Set(edges.values())).toEqual(new Set([2]));
  expect(vertices.length / 27).toBeLessThanOrEqual(140);
});

it("anchors each roadside blade and lets only the upper part sway", () => {
  const [{ vertices }] = buildTerrain(buildCadmea);
  let blades = 0;
  for (let i = 0; i < vertices.length; i += 54) {
    if (vertices[i + 8] !== theban.reed.effect) continue;
    blades++;
    const root = vertices[i + 1], tip = vertices[i + 19];
    expect(root).toBeLessThan(roadHeight(vertices[i]));
    expect(tip).toBeGreaterThan(roadHeight(vertices[i + 18]));
    expect(vertices[i + 4]).toBe(1);
    expect(vertices[i + 22]).toBe(0);
  }
  expect(blades).toBeGreaterThan(0);
});
