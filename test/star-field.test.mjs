import { expect, it } from "vitest";
import { starField } from "../v2/card-game/star-field.mjs";

it("keeps the same star across the last night, shade and burial in the shared sky", () => {
  const vale = { doom: { turn: 24 } }, world = { run: { seed: 4 }, turn: 276, actors: { vale, mara: {} } };
  const star = starField(world, "vale");
  expect([...star.slice(0,2)]).toEqual([1, .875]);
  expect(star[2]).toBeCloseTo(1 / 6);
  expect(star[3]).toBe(1);
  vale.fate = { state: "shade" };
  expect([...starField(world, "vale").slice(0,4)]).toEqual([1, 1, 0, 2]);
  expect(starField(world, "mara")[5]).toBe(0);
  vale.fate.state = "grave";
  expect([...starField(world, "vale")]).toEqual([1, 1, 0, 3, 0, 0, 0, 0]);
  expect(starField(world, "mara")[5]).toBe(1);
  expect(starField(world, "unknown")[0]).toBe(-1);
});
