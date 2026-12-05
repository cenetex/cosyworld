import { expect, it } from "vitest";
import * as W from "../v2/card-game/world.mjs";
import { narrativeContext, seedOf, sensesOf } from "../v2/card-game/narrative.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";

it("sends no senses for a sighted cast", () => {
  const world = W.createWorld();
  expect(sensesOf(world, "vale")).toEqual([]);
  const context = narrativeContext(world, null);
  expect(context.entities.some((entity) => "senses" in entity)).toBe(false);
  expect(context.entities.some((entity) => "seed" in entity)).toBe(false);
});

it("sends a form's seed in place of the profile's", () => {
  const resident = "greek-rhapsode";
  const original = structuredClone(packPeople[resident]);
  try {
    const world = W.createWorld({ seed: 17 });
    expect(seedOf(world, resident)).toBe(null);
    Object.assign(packPeople[resident], {
      poses: [
        {
          requires: [{ kind: "level", actor: resident, min: 0 }],
          seed: "A rhapsode, hoarse from the road.",
        },
      ],
    });
    expect(seedOf(world, resident)).toBe("A rhapsode, hoarse from the road.");
    expect(seedOf(world, "vale")).toBe(null);
  } finally {
    for (const key of Object.keys(packPeople[resident]))
      delete packPeople[resident][key];
    Object.assign(packPeople[resident], original);
  }
});
