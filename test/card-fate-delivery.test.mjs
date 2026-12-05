import { expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { carried } from "../v2/card-game/world/items.mjs";

const cassandra = "greek-story-aeschylus-agamemnon-second";
const fresh = () => createWorld({ seed: 31, packScopes: { "greek-drama": "full" } });
const take = (s, kind) => {
  const action = legalActions(s).find((a) => a.kind === kind);
  expect(action).toBeDefined();
  const result = play(s, action);
  expect(result.ok, result.error).toBe(true);
  return result.state;
};

it("deals Cassandra her starting Fate and excludes an ordinary wordless voice", () => {
  const s = fresh();
  expect(s.actors[cassandra].fateCards).toEqual({ raving: 0 });
  expect(s.actors["lonely-forest-skull"].fateCards).toBeUndefined();
});

it("delivers a landed curse alongside Death without using an item slot", () => {
  const s = fresh();
  s.actors.vale.curse = { fate: "mute", by: cassandra, turn: 0 };
  const before = take(s, "wait");
  expect(before.actors.vale.fateCards).toBeUndefined();
  before.actors.vale.metTurn = before.turn;
  const landed = take(before, "wait");
  expect(landed.actors.vale.fateCards).toEqual({ mute: landed.turn });
  expect(carried(landed, "vale")).toEqual(carried(before, "vale"));
  const { fateCards } = landed.actors.vale;
  expect(take(landed, "wait").actors.vale.fateCards).toEqual(fateCards);
  expect(decodeSave(encodeSave(landed)).actors.vale.fateCards).toEqual(fateCards);
});

it("rejects an unknown, future or unfounded receipt", () => {
  for (const cards of [{ mute: 0 }, { raving: 1 }, { missing: 0 }, []]) {
    const s = fresh();
    s.actors.vale.fateCards = cards;
    expect(() => validateWorld(s)).toThrow();
  }
});
