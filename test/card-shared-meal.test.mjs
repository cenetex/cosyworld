import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const food = (name) => ({
    name,
    text: `${name}.`,
    holder: "meal-hall",
    home: "meal-hall",
    persona: `${name}.`,
    art: "assets/meal-pack/i.png",
    tags: ["food"],
  });
  const mealPack = {
    schemaVersion: 1,
    id: "meal-pack",
    packId: "cosyworld.meal-pack",
    revision: 1,
    name: "Meal Test Pack",
    description: "Invented pack for shared meal rules.",
    entry: "meal-hall",
    places: {
      "meal-hall": {
        name: "Meal Hall",
        text: "Meal Hall.",
        persona: "Meal Hall.",
        exits: [],
        backdrop: "assets/meal-pack/p.png",
      },
    },
    avatars: {
      "meal-guest": {
        name: "Guest",
        text: "Guest.",
        place: "meal-hall",
        home: "meal-hall",
        seed: "Guest.",
        portrait: "assets/meal-pack/a.png",
        tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
      },
    },
    items: {
      "meal-bread": food("Bread"),
      "meal-figs": food("Dried Figs"),
    },
    crossings: [
      { id: "station-meal-hall", from: "station", to: "meal-hall", travelers: "any", travel: "into the hall", requires: [] },
      { id: "meal-hall-station", from: "meal-hall", to: "station", travelers: "any", travel: "back to station", requires: [] },
    ],
    choices: [],
    bridge: { id: "shore-meal-pack", description: "Invented." },
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, mealPack],
    },
  };
});

const { createWorld } = await import("../v2/card-game/world.mjs");
const { enableMotives } = await import("../v2/card-game/motives.mjs");
const { cardPlay, sharedMeal } = await import("../v2/card-game/cards.mjs");

const HALL = "meal-hall";
const GUEST = "meal-guest";
const BREAD = "meal-bread";
const FIGS = "meal-figs";

function mealHall() {
  const world = enableMotives(createWorld());
  world.actors.vale.place = HALL;
  world.actors[GUEST].place = HALL;
  world.crossings["station-meal-hall"].discovered = true;
  world.items[BREAD].holder = "vale";
  return world;
}

describe("a shared meal", () => {
  it("is not carried food chosen with the place and a loose thing", () => {
    const world = mealHall();
    const cards = [BREAD, HALL, FIGS];
    expect(cardPlay(world, cards).action?.kind).toBe("eat");
    expect(sharedMeal(world, cards)).toBe(false);
    expect(cardPlay(world, [FIGS]).action?.kind).toBe("take");
  });

  it("is food chosen with the player and someone to share it with", () => {
    const world = mealHall();
    const cards = ["vale", BREAD, GUEST];
    expect(cardPlay(world, cards).action).toMatchObject({
      kind: "eat",
      target: GUEST,
    });
    expect(sharedMeal(world, cards)).toBe(true);
  });
});
