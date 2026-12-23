import { expect, it } from "vitest";
import { samples } from "../v2/card-game/landscape/relief.mjs";
import {
  dolly,
  fixedCamera,
  project,
  mark,
  stillLife,
  glass,
} from "../v2/card-game/realms/pond-camera.mjs";
import {
  objectMesh,
} from "../v2/card-game/realms/pond-world.mjs";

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

