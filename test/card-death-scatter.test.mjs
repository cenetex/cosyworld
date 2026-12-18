import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { scatterTheDead } from "../v2/card-game/world/death-scatter.mjs";

const dying = () => {
  const before = createWorld({ seed: 3 });
  before.items.bell.holder = "moth";
  const after = structuredClone(before);
  after.actors.moth.fate = { state: "shade", place: after.actors.moth.place, turn: after.turn };
  return { before, after };
};

it("scatters what someone carried when they die", () => {
  const { before, after } = dying();
  scatterTheDead(after, before);
  const holder = after.items.bell.holder;
  expect(holder).not.toBe("moth");
  expect(after.actors[holder]).toBeUndefined();
});

it("leaves what a shade is given after death, like the Obols", () => {
  const { before, after } = dying();
  scatterTheDead(after, before);
  const later = structuredClone(after);
  later.items.bell.holder = "moth";
  scatterTheDead(later, structuredClone(later));
  expect(later.items.bell.holder).toBe("moth");
});
