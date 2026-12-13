import { expect, it } from "vitest";
import { samples } from "../v2/card-game/landscape/relief.mjs";
import {
  dolly,
  fixedCamera,
  project,
  mark,
  stillLife,
  glass,
} from "../v2/card-game/black-pond/ink/pond-camera.mjs";
import {
  landscape,
  objectMesh,
} from "../v2/card-game/black-pond/ink/pond-world.mjs";

it("keeps existing landscape samples in the standalone studio", () => {
  expect(
    [0, 31, 143, 0xffffffff].map((seed) =>
      samples(seed, "reflected-shore")("bank-ink")(7, 2),
    ),
  ).toEqual([
    0.8212018008343875,
    0.9741181076969951,
    0.9549962035380304,
    0.3459889949299395,
  ]);
});

it.each([0.46, 1.0, 1.8, 2.7])(
  "keeps marks and props in frame at aspect %s",
  (aspect) => {
    for (const key of ["stage", "wide", "vista"]) {
      const [x, y, k] = project(mark, fixedCamera(key, aspect), aspect);
      expect(x).toBeGreaterThan(0.2);
      expect(x).toBeLessThan(0.55);
      expect(y).toBeLessThan(0.96);
      expect(y - k * 1.9).toBeGreaterThan(0.05);
    }
    const [mirror] = project(glass, fixedCamera("vista", aspect), aspect);
    expect(mirror).toBeGreaterThan(0.37);
    expect(mirror).toBeLessThan(0.99);
    for (const [key, origin] of Object.entries({ ...stillLife, glass })) {
      const [x, y, k] = project(origin, fixedCamera(key, aspect), aspect);
      expect(x).toBeCloseTo(0.5);
      expect(y).toBeCloseTo(key === "glass" ? 0.5 : 0.72);
      expect(k).toBeGreaterThan(0);
    }
  },
);

it("can reverse a move in place and cut directly for reduced motion", () => {
  const move = dolly(),
    a = fixedCamera("wide", 1.5),
    b = fixedCamera("glass", 1.5);
  expect(move("wide", a, 0)).toEqual(a);
  const middle = move("glass", b, 0.27);
  middle.forEach((v, i) => expect(v).toBeCloseTo((a[i] + b[i]) / 2));
  expect(move("wide", a, 0)).toEqual(middle);
  expect(move("wide", a, 0.54)).toEqual(a);
  expect(move("glass", b, 0, false)).toEqual(b);
});

it("seeds the shore without exposing the hidden station or yard", () => {
  const shore = landscape(31, false, false, false);
  const other = landscape(32, false, false, false);
  expect(shore.count).toBeGreaterThan(1000);
  expect(shore.vertices.every(Number.isFinite)).toBe(true);
  expect(shore.strokes.every(Number.isFinite)).toBe(true);
  expect(shore.strokes.some((v, i) => v !== other.strokes[i])).toBe(true);
  const repeat = landscape(31, false, false, false);
  expect(shore.strokes.every((v, i) => v === repeat.strokes[i])).toBe(true);
  const station = landscape(31, true, false, false);
  expect(station.vertices.length).toBeGreaterThan(shore.vertices.length);
  expect(landscape(31, true, false, true).vertices.length).toBeGreaterThan(
    station.vertices.length,
  );
});

it.each([...Object.keys(stillLife), "glass"])(
  "uploads finite triangles and tapered paths for %s",
  (id) => {
    const { vertices, strokes, count } = objectMesh(id);
    if (id !== "glass")
      expect(objectMesh(id, true).grip.every(Number.isFinite)).toBe(true);
    expect(vertices.length % 21).toBe(0);
    expect(vertices.every(Number.isFinite)).toBe(true);
    expect(strokes.length % 11).toBe(0);
    expect(strokes.every(Number.isFinite)).toBe(true);
    expect(count).toBeGreaterThan(30);
  },
);
