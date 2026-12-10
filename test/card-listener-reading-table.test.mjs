import { describe, expect, it } from "vitest";
import { readingFor } from "../v2/card-game/listener-reading.mjs";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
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
    expect(reading.question).toBe("What still holds?");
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
