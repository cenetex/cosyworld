import { expect, it } from "vitest";
import { atticaLink, cliffWalk, buildAttica } from "../v2/card-game/landscape/attica.mjs";
import { realmPaths } from "../v2/card-game/realm-routes.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import weather from "../v2/card-game/weather.json" with { type: "json" };

const attica = new Set(Object.values(weather.places.attica).flat());
const passes = [...realmPaths.values()].filter(({ from, to }) => atticaLink(from, to));

it("only carves open Attic paths, leaving ships, interiors and approaches outside Attica alone", () => {
  expect(passes).toHaveLength(19);
  for (const { from, to } of passes) {
    expect(attica.has(from) && attica.has(to)).toBe(true);
    expect(weather.places.attica.shelter).not.toContain(from);
    expect(weather.places.attica.shelter).not.toContain(to);
  }
  expect(atticaLink("greek-athens", "greek-acropolis")).toBeDefined();
  expect(atticaLink("greek-piraeus", "greek-ship")).toBeUndefined();
  expect(atticaLink("greek-harbor", "greek-road-thebes")).toBeUndefined();
});

it.each(passes)("gives $from and $to the same ledge and the same two level thresholds both ways", ({ from, to }) => {
  const pass = atticaLink(from, to);
  const walk = cliffWalk(pass, 4, 2, 1);
  const reverse = atticaLink(to, from);
  expect(cliffWalk(reverse, 4, 2, 1)).toEqual(walk);
  const { halfSpan, rise, depth, sign } = pass;
  for (const side of [-1, 1]) {
    const edge = walk.ends.at(side < 0 ? 0 : -1);
    expect(edge[0]).toBeCloseTo(4 + side * halfSpan);
    expect(edge[1]).toBeCloseTo(2 + side * sign * rise * 0.5);
    expect(edge[2]).toBeCloseTo(1 + side * sign * depth * 0.5);
  }
  expect(walk.ends[20][2]).toBeGreaterThan(2.5);
  for (const { a, b, stepped } of walk.decks) {
    expect(stepped).toBe(false);
    expect(Math.abs(b[1] - a[1]) / (b[0] - a[0])).toBeLessThan(0.26);
  }
  const [{ vertices }] = buildTerrain(kit => buildAttica(kit, { ...pass, ...walk }, true));
  const ys = vertices.filter((_, i) => i % 9 === 1);
  expect(Math.min(...ys)).toBeLessThan(-5);
  expect(Math.max(...ys)).toBeGreaterThan(7);
});
