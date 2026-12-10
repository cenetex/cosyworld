import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { matchesWantedItem, taggedItems, tasteWant, validWant } from "../v2/card-game/want.mjs";
import { wantWords } from "../v2/card-game/world/want-words.mjs";
import { boxOpen, boxWant } from "../v2/card-game/world/boxes.mjs";
import {
  WILDERNESS_MONSTER_IDS,
  activeExpedition,
  applyWildernessAction,
  journeyDoors,
  settleTolls,
} from "../v2/card-game/world/wilderness.mjs";

const HARPY = "wilderness-scree-harpy";
const shiny = () => taggedItems("shiny").filter((id) => packThings[id].packId === "wilderness");
const notShiny = () =>
  Object.keys(packThings).find((id) => packThings[id].packId === "wilderness" && !packThings[id].tags?.includes("shiny"));

describe("a want for a kind of thing", () => {
  it("is met by any item that carries the tag", () => {
    const [first, second] = shiny();
    const want = { kind: "item", target: first, tag: "shiny" };
    expect(matchesWantedItem(want, second)).toBe(true);
    expect(matchesWantedItem(want, notShiny())).toBe(false);
    expect(matchesWantedItem({ kind: "item", target: first }, second)).toBe(false);
  });

  it("is worded by its tag, not by the item it was drawn from", () => {
    const want = { kind: "item", target: shiny()[0], tag: "shiny", step: { verb: "give", to: HARPY } };
    expect(wantWords(want, (id) => id === HARPY)).toBe("give something shiny to Scree Harpy");
  });
});

describe("new wants from tastes", () => {
  it("draws an item of a tag the resident likes, the same from the same seed", () => {
    const s = createWorld({ seed: 9 });
    const want = tasteWant(s, HARPY);
    expect(want).toMatchObject({ kind: "item", tag: "shiny", refusals: 0 });
    expect(packThings[want.target].tags).toContain("shiny");
    expect(tasteWant(createWorld({ seed: 9 }), HARPY)).toEqual(want);
    s.actors[HARPY].want = want;
    expect(validWant(s, HARPY)).toBe(true);
    expect(tasteWant(s, HARPY, want).target).not.toBe(want.target);
  });

  it("draws nothing for a resident whose tastes list no tags", () => {
    const s = createWorld({ seed: 9 });
    const plain = Object.keys(s.actors).find((id) => s.actors[id] && !WILDERNESS_MONSTER_IDS.has(id));
    expect(tasteWant(s, plain)).toBeNull();
  });
});

describe("a guard who wants a kind of thing", () => {
  function journey() {
    const [wanted, other] = shiny();
    const actors = { "test-ann": { place: "test-door" } };
    for (const id of WILDERNESS_MONSTER_IDS)
      actors[id] = { place: "test-den", want: { kind: "item", target: wanted, tag: "shiny", since: 0, refusals: 0 } };
    const s = {
      turn: 5,
      run: { seed: 31 },
      actors,
      items: Object.fromEntries([wanted, other].map((id) => [id, { holder: "test-ann", history: [] }])),
      standoffs: [],
      peaceUntil: {},
    };
    applyWildernessAction(s, { actor: "test-ann", phase: "enter", target: "test-beyond", text: "" }, { consumeItem: () => {} });
    const [first, second] = activeExpedition(s, "test-ann").stops;
    return { s, first, wanted, other, door: { kind: "guarded", at: first.room, id: second.room } };
  }

  it("opens for any item of the tag and keeps that gift at its depth", () => {
    const { s, first, wanted, other, door } = journey();
    expect(journeyDoors(s)[0]).toMatchObject({ wants: wanted, wantsTag: "shiny" });
    expect(boxWant(s, door, "test-ann")).toEqual({
      kind: "item",
      target: wanted,
      tag: "shiny",
      step: { verb: "give", to: first.monster },
    });
    expect(boxOpen(s, door, "test-ann")).toBe(false);
    s.items[other].holder = first.monster;
    expect(boxOpen(s, door, "test-ann")).toBe(true);
    settleTolls(s);
    expect(first.monsterCleared).toBe(true);
    expect(s.wilderness.finds[1]).toEqual([other]);
    expect(s.items[wanted].holder).toBe("test-ann");
  });
});
