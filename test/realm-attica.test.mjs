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

it("reserves the longest grades for hilltops and bends the paths at different points", () => {
  const peaks = new Set();
  for (const { from, to } of passes) {
    const pass = atticaLink(from, to);
    expect(pass.halfSpan * 2).toBeLessThan(10);
    if (!pass.rise) continue;
    const { ends } = cliffWalk(pass, 0, 0, 0);
    const crest = Math.max(...ends.map(p => p[2]));
    peaks.add(ends.findIndex(p => p[2] === crest));
  }
  expect(peaks.size).toBeGreaterThan(5);
  expect(atticaLink("greek-athens", "greek-acropolis").rise).toBeGreaterThan(1);
});

it.each([
  ["north-gate", "assembly"], ["road-athens-piraeus", "city-road-fork"],
  ["road-athens-eleusis", "athens"], ["wine-press", "acharnae"],
])("keeps the short street from %s to %s level from threshold to threshold", (a, b) => {
  const pass = atticaLink("greek-" + a, "greek-" + b);
  const { ends } = cliffWalk(pass, 0, 2, 0);
  expect(pass.halfSpan * 2).toBeLessThan(5);
  expect(ends.every(p => p[1] === 2)).toBe(true);
  const tiles = [];
  buildTerrain(kit => buildAttica({
    ...kit,
    box(color, center, size) {
      expect(size.every(n => n > 0)).toBe(true);
      if (size[1] === .036) tiles.push({ center, size });
      kit.box(color, center, size);
    },
  }, { ...pass, ...cliffWalk(pass, 0, 2, 0) }, true));
  for (const row of [0, .6]) {
    const paving = tiles.filter(t => t.center[2] === row);
    const span = paving.reduce((n, t) => n + t.size[0] + .012, 0);
    expect(span).toBeCloseTo(2 * pass.halfSpan);
  }
});
