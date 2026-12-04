import { expect, it } from "vitest";
import * as W from "../v2/card-game/world.mjs";
import { narrativeContext, sensesOf } from "../v2/card-game/narrative.mjs";

it("sends no senses for a sighted cast", () => {
  const world = W.createWorld();
  expect(sensesOf(world, "vale")).toEqual([]);
  const context = narrativeContext(world, null);
  expect(context.entities.some((entity) => "senses" in entity)).toBe(false);
});
