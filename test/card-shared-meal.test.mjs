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
const { cardPlay } = await import("../v2/card-game/cards.mjs");
const { play } = await import("../v2/card-game/rules.mjs");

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
  it("is carried food eaten from its own card", () => {
    const world = mealHall();
    expect(cardPlay(world, [BREAD]).action).toMatchObject({ kind: "eat", item: BREAD });
    expect(cardPlay(world, [BREAD]).action.target ?? null).toBeNull();
    expect(cardPlay(world, ["vale", BREAD, GUEST]).action?.kind).not.toBe("eat");
  });

  it("is shared with everyone here who would share it", () => {
    const world = mealHall();
    world.actors[GUEST].trust.vale = 1;
    const result = play(world, cardPlay(world, [BREAD]).action, world.revision, "vale");
    expect(result.ok).toBe(true);
    const meal = result.state.log.findLast((e) => e.verb === "eat");
    expect(meal.sharedWithIds).toEqual([GUEST]);
    expect(meal.text).toContain("Guest shares it.");
  });

  it("is eaten alone when no one here would share it", () => {
    const world = mealHall();
    world.actors[GUEST].trust.vale = 0;
    const result = play(world, cardPlay(world, [BREAD]).action, world.revision, "vale");
    const meal = result.state.log.findLast((e) => e.verb === "eat");
    expect(meal.sharedWithIds).toBeUndefined();
  });
});
