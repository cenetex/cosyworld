import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { matchesWantedItem, tasteWant, validWant } from "../v2/card-game/want.mjs";
import { wantWords } from "../v2/card-game/world/want-words.mjs";
import { boxOpen, boxWant } from "../v2/card-game/world/boxes.mjs";
import {
  WILDERNESS_MONSTER_IDS,
  activeExpedition,
  applyWildernessAction,
  journeyDoors,
  settleTolls,
} from "../v2/card-game/world/wilderness.mjs";

const SHINY = ["wilderness-emerald", "wilderness-amber"];
const HARPY = "wilderness-scree-harpy";
const saved = new Map();
function tag(ids, tagName) {
  for (const id of ids) {
    if (!saved.has(id)) saved.set(id, packThings[id].tags);
    packThings[id].tags = [...(packThings[id].tags ?? []), tagName];
  }
}
function bare() {
  for (const id of Object.keys(packThings)) {
    if (!saved.has(id)) saved.set(id, packThings[id].tags);
    delete packThings[id].tags;
  }
}
afterEach(() => {
  for (const [id, tags] of saved) {
    if (tags === undefined) delete packThings[id].tags;
    else packThings[id].tags = tags;
  }
  saved.clear();
});

describe("a want for a kind of thing", () => {
  it("is met by any item that carries the tag", () => {
    tag(SHINY, "test-shiny");
    const want = { kind: "item", target: SHINY[0], tag: "test-shiny" };
    expect(matchesWantedItem(want, SHINY[1])).toBe(true);
    expect(matchesWantedItem(want, "wilderness-moss-locket")).toBe(false);
    expect(matchesWantedItem({ kind: "item", target: SHINY[0] }, SHINY[1])).toBe(false);
  });

  it("is worded by its tag, not by the item it was drawn from", () => {
    const want = { kind: "item", target: SHINY[0], tag: "shiny", step: { verb: "give", to: HARPY } };
    expect(wantWords(want, (id) => id === HARPY)).toBe("give something shiny to Scree Harpy");
  });
});

describe("new wants from tastes", () => {
  beforeEach(bare);

  it("draws an item of a tag the resident likes, the same from the same seed", () => {
    tag(SHINY, "shiny");
    const s = createWorld({ seed: 9 });
    const want = tasteWant(s, HARPY);
    expect(want).toMatchObject({ kind: "item", tag: "shiny", refusals: 0 });
    expect(SHINY).toContain(want.target);
    expect(tasteWant(createWorld({ seed: 9 }), HARPY)).toEqual(want);
    s.actors[HARPY].want = want;
    expect(validWant(s, HARPY)).toBe(true);
    const next = tasteWant(s, HARPY, want);
    expect(next.target).not.toBe(want.target);
  });

  it("draws nothing when no item carries a liked tag, or the resident has no tags", () => {
    const s = createWorld({ seed: 9 });
    expect(tasteWant(s, HARPY)).toBeNull();
    tag(SHINY, "shiny");
    expect(tasteWant(s, "wilderness-brook-serpent")).toBeNull();
  });
});

describe("a guard who wants a kind of thing", () => {
  function journey() {
    tag(SHINY, "test-shiny");
    const actors = { "test-ann": { place: "test-door" } };
    for (const id of WILDERNESS_MONSTER_IDS)
      actors[id] = {
        place: "test-den",
        want: { kind: "item", target: SHINY[0], tag: "test-shiny", since: 0, refusals: 0 },
      };
    const s = {
      turn: 5,
      run: { seed: 31 },
      actors,
      items: Object.fromEntries(SHINY.map((id) => [id, { holder: "test-ann", history: [] }])),
      standoffs: [],
      peaceUntil: {},
    };
    applyWildernessAction(s, { actor: "test-ann", phase: "enter", target: "test-beyond", text: "" }, { consumeItem: () => {} });
    const [first, second] = activeExpedition(s, "test-ann").stops;
    return { s, first, door: { kind: "guarded", at: first.room, id: second.room } };
  }

  it("opens for any item of the tag and keeps that gift at its depth", () => {
    const { s, first, door } = journey();
    expect(journeyDoors(s)[0]).toMatchObject({ wants: SHINY[0], wantsTag: "test-shiny" });
    expect(boxWant(s, door, "test-ann")).toEqual({
      kind: "item",
      target: SHINY[0],
      tag: "test-shiny",
      step: { verb: "give", to: first.monster },
    });
    expect(boxOpen(s, door, "test-ann")).toBe(false);
    s.items[SHINY[1]].holder = first.monster;
    expect(boxOpen(s, door, "test-ann")).toBe(true);
    settleTolls(s);
    expect(first.monsterCleared).toBe(true);
    expect(s.wilderness.finds[1]).toEqual([SHINY[1]]);
    expect(s.items[SHINY[0]].holder).toBe("test-ann");
  });
});
