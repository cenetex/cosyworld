import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { acceptTarot, tarotTierHistory } from "../v2/card-game/world/arcana.mjs";
import { questThreshold, STARTER } from "../v2/card-game/world/arcana-record.mjs";

function traveler(id = "vale") {
  const world = createWorld({ seed: 7 });
  world.actors[id].arcana = { proved: [], did: [] };
  // Sleep behind the station, which is no sanctuary, so a nap is only a nap.
  world.actors[id].place = "behind-station";
  return world;
}

function atLevel(world, level, id = "vale") {
  delete world.actors[id].levelQuest;
  const record = world.actors[id].arcana;
  record.questCount = questThreshold(level);
  record.readings ??= 0;
  return record;
}

function sleep(world, id = "vale") {
  const before = world.actors[id];
  delete before.sleeping;
  let action = legalActions(world, id).find(action => action.sleep);
  let result;
  if (!action) {
    result = play(world, legalActions(world, id).find(action => action.kind === "wait"), world.revision, id);
    expect(result.ok).toBe(true);
    world = result.state;
    action = legalActions(world, id).find(action => action.sleep);
  }
  expect(action?.sleep).toBe(true);
  result = play(world, action, world.revision, id);
  expect(result.ok).toBe(true);
  return result.state;
}

const choose = (s, id = "vale") => s.actors[id].arcana.spread?.filter(card => card.dream && card.choice) ?? [];
const reload = s => decodeSave(encodeSave(s));

describe("retired Listener milestones", () => {
  it.each([3, 6, 11, 15, 19, 21])("sleep at level %i no longer discovers cards", level => {
    let s = traveler();
    atLevel(s, level);
    s = reload(sleep(s));
    expect(choose(s)).toEqual([]);
    expect(s.actors.vale.arcana.readings).toBe(0);
    expect(legalActions(s).some(a => a.tarot !== undefined)).toBe(false);
  });

  it("keeps an accepted quest from a previous reading collectible exactly once", () => {
    const s = traveler();
    const record = atLevel(s, 3);
    record.readings = 1;
    record.tierTarots = {};
    record.spread = [{ card: STARTER, face: "reward", dream: true, tierLevel: 3 }];
    const loaded = reload(s);
    expect(acceptTarot(loaded, "vale", 0)).toBe(true);
    const finished = reload(loaded);
    expect(acceptTarot(finished, "vale", 0)).toBe(false);
    expect(tarotTierHistory(finished, "vale")).toEqual([{ level: 3, card: STARTER }]);
    expect(choose(sleep(finished))).toEqual([]);
  });

  it("rejects saved receipts for an unearned card, a future level or a duplicate", () => {
    const s = traveler();
    const record = atLevel(s, 6);
    const card = "arcanum-1";
    record.cards = { [STARTER]: 1, [card]: 1 };
    for (const receipts of [{ 3: STARTER, 6: "arcanum-2" }, { 3: STARTER, 11: card }, { 3: STARTER, 6: STARTER }]) {
      record.tierTarots = receipts;
      expect(() => validateWorld(s)).toThrow();
    }
    delete record.tierTarots;
    record.tarotReflected = s.turn;
    expect(() => validateWorld(s)).toThrow();
  });
});
