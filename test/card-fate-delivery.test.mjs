import { expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { settleFateCards } from "../v2/card-game/world/fate-cards.mjs";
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

it("deals the starting Fates to Cassandra, Skull and Whiskerwind", () => {
  const s = fresh();
  expect(s.actors[cassandra].fateCards).toEqual({ raving: 0 });
  expect(s.actors.skull.fateCards).toEqual({ mute: 0 });
  expect(s.actors.whiskerwind.fateCards).toEqual({ raving: 0 });
});

it("delivers a landed curse without using an item slot", () => {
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

it("misses a departing avatar, then delivers only on a fresh, stationary met want", () => {
  const start = fresh();
  start.actors.vale.curse = { fate: "blind", by: cassandra, turn: 0 };
  const before = take(start, "wait");
  before.actors.vale.metTurn = before.turn;
  const escaped = take(before, "move");
  expect(escaped.actors.vale.curse.landed).toBe(escaped.turn);
  expect(escaped.actors.vale.fateCards).toBeUndefined();
  const waiting = take(escaped, "wait");
  expect(waiting.actors.vale.fateCards).toBeUndefined();
  const met = structuredClone(waiting);
  met.actors.vale.metTurn = ++met.turn;
  settleFateCards(met, waiting);
  expect(met.actors.vale.fateCards).toEqual({ blind: met.turn });
});

it("keeps an old save's missing cards pending, then deals multiple eligible cards once", () => {
  const old = fresh();
  const actor = old.actors[cassandra];
  delete actor.fateCards;
  actor.doom = { by: "greek-tiresias", turn: 0, tier: 0, want: true };
  const loaded = decodeSave(encodeSave(old));
  expect(loaded.actors[cassandra].fateCards).toBeUndefined();
  const next = structuredClone(loaded);
  next.turn++;
  next.actors[cassandra].metTurn = next.turn;
  settleFateCards(next, loaded);
  expect(next.actors[cassandra].fateCards).toEqual({ raving: next.turn, death: next.turn });
  expect(Object.hasOwn(next.items, "raving")).toBe(false);
  expect(Object.hasOwn(next.items, "death")).toBe(false);
});

it("deals Death on the turn doom arrives, before death itself", () => {
  const before = fresh();
  const next = structuredClone(before);
  next.turn++;
  next.actors.vale.doom = { by: "greek-tiresias", turn: next.turn, tier: 0, want: true };
  settleFateCards(next, before);
  expect(next.actors.vale.fateCards).toEqual({ death: next.turn });
  expect(next.actors.vale.fate).toBeUndefined();
});

it("rejects an unknown, future or unfounded receipt", () => {
  for (const cards of [{ mute: 0 }, { raving: 1 }, { missing: 0 }, []]) {
    const s = fresh();
    s.actors.vale.fateCards = cards;
    expect(() => validateWorld(s)).toThrow();
  }
});
