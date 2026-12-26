import { expect, it } from "vitest";
import { garmentWear } from "../v2/card-game/render/garment-wear.mjs";
import { glassInk, inks, plateHead, plateInk, portraitInk } from "../v2/card-game/render/portrait-ink.mjs";

const kinds = (marker) => {
  const positions = Float32Array.from([0, 1, 0, .1, 1, 0, 0, 1.1, 0]);
  const mesh = {
    indices: Uint16Array.from([0, 1, 2]), positions, normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    colors: new Float32Array(9).fill(.4), fibers: Int8Array.from([0, 0, marker, 0, 0, 0, marker, 0, 0, 0, marker, 0]),
  };
  const lanes = new Int8Array(12);
  for (const _ of garmentWear(mesh, [{ start: 0, size: 3, material: 0 }], lanes, 0));
  return [lanes[3], lanes[7], lanes[11]];
};

it("tells plated bodies from worn bronze", () => {
  expect(kinds(-127)).toEqual([98, 98, 98]);
  expect(kinds(127)).toEqual([97, 97, 97]);
});

it("reads a plated head from every way of naming it", () => {
  for (const metal of ["robot", "head", ["neck", "head"], { robot: "brass" }, { head: "bronze" }]) expect(plateHead({ metal })).toBe(true);
  expect(plateHead({ cut: "chassis" })).toBe(true);
  for (const look of [undefined, {}, { metal: "arm.L" }, { metal: { "arm.L": "steel" } }, { cut: "chassis", metal: ["arms"] }])
    expect(plateHead(look)).toBe(false);
});

it("inks a plated face without losing its features", () => {
  const points = new Float32Array(3 * 4491);
  const field = (index, plate) => portraitInk(points, "bald", plate)[3 * index + 2];
  expect([field(0, true), field(4000, true), field(2784, true), field(2917, true)]).toEqual([plateInk, plateInk, glassInk, inks.iris]);
  expect([field(4000, false), field(2784, false)]).toEqual([0, inks.white]);
});
