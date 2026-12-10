import { describe, expect, it } from "vitest";
import { dreamHandChoices, readingFor } from "../v2/card-game/listener-reading.mjs";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { acceptTarot } from "../v2/card-game/world/arcana.mjs";
import { lastCollectedCards } from "../v2/card-game/rules.mjs";

const fool = "arcanum-0", rope = "arcanum-12", blade = "arcanum-13";
const earned = [fool, rope, blade];

function traveler() {
  const world = createWorld(7);
  world.actors.vale.arcana = {
    did: [], proved: [], cards: Object.fromEntries(earned.map(id => [id, 1])), level: 3,
  };
  return world;
}

describe("the Listener remembers a traveler's own Collects", () => {
  it("reads the center blade before the bound figure even when earned in another order", () => {
    const w = traveler();
    w.actors.vale.arcana.lastCards = [rope, fool, blade];
    const saved = decodeSave(encodeSave(w));
    expect(lastCollectedCards(saved, "vale")).toEqual([rope, fool, blade]);
    const reading = readingFor(saved, "vale");
    expect(reading.history.map(card => card.id)).toEqual([fool, blade, rope]);
    expect(reading.history.map(card => card.reversed)).toEqual([false, false, true]);
    expect(reading.history[0].name).toBe("The Fool");
    expect(reading.history[2]).toMatchObject({ name: "The Hanged Man, reversed", line: expect.stringContaining("ankle") });
    expect(reading.question).toBe("What still holds?");
  });
  it("reverses the Hanged Man only after the Nameless Card cuts the scarf", () => {
    const w = traveler();
    w.actors.vale.arcana.lastCards = [rope, fool];
    expect(readingFor(w, "vale").history[0]).toMatchObject({ name: "The Hanged Man", reversed: false });
    w.actors.vale.arcana.lastCards = [rope, blade];
    expect(readingFor(w, "vale").history.map(card => [card.id, card.reversed])).toEqual([[blade, false], [rope, true]]);
  });
  it("moves a repeat Collect to the newest position and keeps only three distinct cards", () => {
    const w = createWorld({ seed: 7 });
    w.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
    for (const card of [fool, rope, blade, fool, "arcanum-1"]) {
      w.actors.vale.arcana.spread = [{ card, face: "reward", done: true }];
      expect(acceptTarot(w, "vale", 0)).toBe(true);
    }
    expect(lastCollectedCards(decodeSave(encodeSave(w)), "vale")).toEqual([blade, fool, "arcanum-1"]);
  });
  it("recovers the order from this traveler's retained Collect receipts in an older save", () => {
    const w = traveler();
    w.log = [
      ["vale", "Vale collects The Fool."], ["vale", "Vale collects The Hanged Man."],
      ["vale", "Vale collects The Fool."], ["cass", "Cass collects The Nameless Card."],
      ["vale", "Vale chooses a locked card in the Listener’s dream."],
    ].map(([actorId, text]) => ({ actorId, text, kind: "action", verb: "accept" }));
    expect(lastCollectedCards(w, "vale")).toEqual([rope, fool]);
    w.log = [];
    expect(readingFor(w, "vale").history).toEqual([]);
  });
  it("rejects duplicate, unknown, and unearned card IDs in a saved reading", () => {
    for (const history of [[rope, rope], ["another-card"], ["arcanum-1"]]) {
      const w = traveler();
      w.actors.vale.arcana.lastCards = history;
      expect(() => validateWorld(w)).toThrow();
    }
  });
});

describe("the Listener reads each tier group together", () => {
  const mirror = ["arcanum-4", "arcanum-7", "arcanum-8"];
  const milestones = [fool, blade, rope, ...mirror].map((card, i) => ({
    card, level: [3, 6, 11, 15, 19, 21][i],
  }));

  it("keeps every card in the first group upright, including the Hanged Man", () => {
    const history = readingFor(traveler(), "vale", milestones.slice(0, 3)).history;
    expect(history.map(({ id, reversed }) => [id, reversed])).toEqual([
      [fool, false], [blade, false], [rope, false],
    ]);
    expect(readingFor(traveler(), "vale", milestones.slice(0, 1)).history).toHaveLength(1);
  });

  it("reads only reflected rewards once the second group begins", () => {
    const w = traveler();
    expect(readingFor(w, "vale", milestones.slice(0, 4)).history).toMatchObject([
      { id: mirror[0], reversed: true },
    ]);
    const history = readingFor(w, "vale", milestones).history;
    expect(history.map(({ id, reversed }) => [id, reversed])).toEqual(mirror.map(id => [id, true]));
    expect(history[2]).toMatchObject({ name: "Justice, reversed", line: expect.stringContaining("pan") });
  });

  it("keeps the scarf reading when the Nameless leads into a reflected Hanged Man", () => {
    const reading = readingFor(traveler(), "vale", [
      { card: blade, level: 15 }, { card: rope, level: 19 },
    ]);
    expect(reading.history[1]).toMatchObject({ name: "The Hanged Man, reversed", line: expect.stringContaining("ankle") });
    expect(reading.question).toBe("What still holds?");
  });
});

it("shuffles the three legal choices once per reading and keeps each saved slot", () => {
  const options = [0, 1, 2].map(index => ({ index, choice: true, dream: true }));
  const w = traveler(), mix = world => dreamHandChoices(world, "vale", options);
  const positions = mix(w).map(card => card.index);
  expect([...positions].sort()).toEqual([0, 1, 2]);
  expect(mix(decodeSave(encodeSave(w))).map(card => card.index)).toEqual(positions);
  const layouts = new Set();
  for (let n = 0; n < 12; n++) {
    w.actors.vale.arcana.readings = n;
    const hand = mix(w);
    expect(hand.every(card => options[card.index] === card)).toBe(true);
    layouts.add(hand.map(card => card.index).join(""));
  }
  expect(layouts.size).toBeGreaterThan(1);
});
