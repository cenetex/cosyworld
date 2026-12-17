import { expect, it } from "vitest";
import { starField } from "../v2/card-game/star-field.mjs";

it("reserves the comet for doom, then brightens a fixed light with burial and each gift", () => {
  const vale = {}, world = { run: { seed: 4 }, actors: { vale, mara: {} } };
  const field = () => [...starField(world, "vale").slice(0, 4)];
  expect(field()).toEqual([6, 0, 0, 0]);
  vale.doom = { remaining: 1 };
  expect(field()[1]).toBeCloseTo(2 / 3);
  expect(field()[3]).toBe(1);
  vale.fate = { state: "shade" };
  expect(field()).toEqual([6, 1, 0, 2]);
  expect([...starField(world, "mara").slice(29, 32)]).toEqual([1, 0, 3]);
  vale.fate.state = "grave";
  expect(field()).toEqual([6, 1, 1, 3]);
  vale.fate.offerings = [{ item: "greek-water-jar" }];
  expect(field()).toEqual([6, 1, 2, 3]);
  expect([...starField(world, "mara").slice(29, 32)]).toEqual([1, 2, 4]);
  expect(starField(world, "unknown")[0]).toBe(-1);
});
