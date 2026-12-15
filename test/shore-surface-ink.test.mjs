import { expect, it } from "vitest";
import { ribbons, strokeCoverage } from "../v2/card-game/black-pond/ink/surface-ink.mjs";

it("brings line detail back gradually as the projected head grows", () => {
  expect(strokeCoverage(12)).toEqual([0, 0]);
  expect(strokeCoverage(24)).toEqual([0.5, 0]);
  expect(strokeCoverage(46)).toEqual([1, 0.5]);
  expect(strokeCoverage(80)).toEqual([1, 1]);
  expect(strokeCoverage(Infinity)).toEqual([1, 1]);
});

it("keeps recognisable eyes, lips, grip and lamp in a distant silhouette", () => {
  function level(kind, id) {
    const path = { kind, id, points: [0, 1], width: 2, color: "#ffffff" };
    const { data } = ribbons([path]);
    return [data[3], data[14]];
  }
  for (const mark of ["L.lash", "R.brow", "R.pupil", "L.glint", "lip.seam"])
    expect(level("face", "face." + mark)).toEqual([-1, 1]);
  expect(level("cloth", "moth-smile-14113")).toEqual([-1, 1]);
  expect(level("cloth", "keeper-eye-2048")).toEqual([-1, 1]);
  expect(level("hand", "grip-thumb")).toEqual([-1, 1]);
  expect(level("lamp", "lamp-wick")).toEqual([-1, 1]);
  expect(level("face", "face.L.iris")).toEqual([-2, 2]);
  expect(level("face", "face.L.crease")).toEqual([-3, 3]);
  expect(level("cloth", "keeper-numeral-1536")).toEqual([-3, 3]);
});
