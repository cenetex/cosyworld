import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { dreamHandChoices } from "../v2/card-game/listener-reading.mjs";
import { levelCards } from "../v2/card-game/quest-card.mjs";
import { acceptTarot, discardTarot, offerDreamReading, tarotFinalReflection, tarotRewardDue, tarotTierHistory } from "../v2/card-game/world/arcana.mjs";
import { questThreshold, recordQuestCompletion, STARTER } from "../v2/card-game/world/arcana-record.mjs";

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

describe("the Listener's six tarot milestones", () => {
  it("counts qualifying quests, then deals the Fool face up on level three's Sleep", () => {
    let s = traveler();
    for (let i = 0; i < 5; i++) recordQuestCompletion(s, "vale");
    expect(tarotRewardDue(s, "vale")).toBeNull();
    const before = sleep(s);
    expect(choose(before)).toEqual([]);
    expect(recordQuestCompletion(s, "vale")).toBe(true);
    s = sleep(s);
    expect(choose(s).map(slot => slot.face)).toEqual(["up", "down", "locked"]);
    expect(choose(s)[0]).toMatchObject({ card: STARTER, tierLevel: 3 });
    const pick = legalActions(s, "vale").find(action => action.label === "Dream The Fool");
    s = play(s, pick, s.revision, "vale").state;
    const collect = legalActions(s, "vale").find(action => action.label === "Collect");
    expect(collect).toBeDefined();
    s = play(s, collect, s.revision, "vale").state;
    s = reload(s);
    expect(tarotTierHistory(s, "vale")).toEqual([{ level: 3, card: STARTER }]);
    expect(choose(sleep(s))).toEqual([]);
    expect(tarotRewardDue(s, "mara")).toBeNull();
    const mara = s.actors.mara;
    mara.arcana = { proved: [], did: [], questCount: 6, readings: 0 };
    mara.sleeping = { since: s.turn };
    expect(offerDreamReading(s, "mara", () => {})).toBe(true);
    expect(choose(s, "mara").map(slot => slot.face)).toEqual(["up", "down", "locked"]);
    expect(choose(s, "mara")[0].card).toBe(STARTER);
    expect(tarotTierHistory(s, "vale")).toEqual([{ level: 3, card: STARTER }]);
  });

  it("upgrades only an unchosen single-Fool save and keeps the same cards on reload", () => {
    let s = traveler();
    atLevel(s, 3);
    s = sleep(s);
    const offered = structuredClone(choose(s));
    s.actors.vale.arcana.spread = [offered[0]];
    s = reload(s);
    expect(choose(s)).toEqual(offered);
    expect(choose(reload(s))).toEqual(offered);
    expect(s.actors.vale.arcana.readings).toBe(0);
    acceptTarot(s, "vale", 0);
    expect(reload(s).actors.vale.arcana.spread).toEqual([
      { card: STARTER, face: "reward", dream: true, tierLevel: 3 },
    ]);
  });

  it.each(["down", "locked"])("keeps the first %s choice as its own quest and credits it only once", face => {
    let s = traveler();
    atLevel(s, 3);
    s = sleep(s);
    const index = choose(s).findIndex(slot => slot.face === face);
    const { card } = choose(s)[index];
    expect(acceptTarot(s, "vale", index)).toBe(true);
    s = reload(s);
    expect(s.actors.vale.arcana.spread).toMatchObject([{ card, face: face === "down" ? "up" : "locked", tierLevel: 3 }]);
    expect(s.actors.vale.arcana.tierTarots).toEqual({});
    expect(acceptTarot(s, "vale", 0)).toBe(false);
    expect(tarotRewardDue(s, "vale")).toBeNull();
    // Settlement marks a dream quest as a reward when its proof is met.
    Object.assign(s.actors.vale.arcana.spread[0], { face: "reward", done: true });
    expect(acceptTarot(s, "vale", 0)).toBe(true);
    s = reload(s);
    expect(tarotTierHistory(s, "vale")).toEqual([{ level: 3, card }]);
    expect(s.actors.vale.arcana.foolAt).toBeUndefined();
    expect(choose(sleep(s))).toEqual([]);
    atLevel(s, 6);
    s = sleep(s);
    expect(choose(s).map(slot => slot.face)).toEqual(["up", "down", "locked"]);
    expect(choose(s).every(slot => slot.card !== card)).toBe(true);
  });

  it("deals one distinct tarot per later tier and stops after a final reflection", () => {
    let s = traveler();
    const ids = new Set();
    for (const level of [3, 6, 11, 15, 19, 21]) {
      atLevel(s, level);
      s = sleep(s);
      expect(choose(s).map(slot => slot.face)).toEqual(["up", "down", "locked"]);
      const shown = dreamHandChoices(s, "vale", levelCards(s));
      expect(shown.map(slot => slot.face)).toEqual(["up", "down", "locked"]);
      expect(shown.map(slot => slot.target)).toEqual([choose(s)[0].card, null, null]);
      expect(choose(s).every(slot => !ids.has(slot.card) && slot.tierLevel === level)).toBe(true);
      const picked = choose(s)[0].card;
      const record = s.actors.vale.arcana;
      expect(acceptTarot(s, "vale", record.spread.findIndex(slot => slot.card === picked))).toBe(true);
      const reward = record.spread.find(slot => slot.card === picked);
      reward.face = "reward";
      expect(acceptTarot(s, "vale", record.spread.indexOf(reward))).toBe(true);
      s = reload(s);
      ids.add(picked);
      expect(tarotTierHistory(s, "vale").at(-1)).toEqual({ level, card: picked });
      expect(tarotRewardDue(s, "vale")).toBeNull();
    }
    expect(ids.size).toBe(6);
    expect(tarotFinalReflection(s, "vale")).toBe(false);
    s = sleep(s);
    expect(choose(s)).toEqual([]);
    expect(tarotFinalReflection(reload(s), "vale")).toBe(true);
    expect(s.log.filter(beat => beat.text.includes("in the reflection."))).toHaveLength(1);
    s = sleep(s);
    expect(tarotFinalReflection(s, "vale")).toBe(false);
    expect(choose(s)).toEqual([]);
    expect(s.log.filter(beat => beat.text.includes("in the reflection."))).toHaveLength(1);
  });

  it("preserves existing Fool ownership and reoffers a discarded milestone quest once", () => {
    let s = traveler();
    Object.assign(atLevel(s, 6), { cards: { [STARTER]: 1 }, level: 1, readings: 5 });
    s.actors.vale.upgrades = [STARTER];
    s = sleep(s);
    expect(tarotTierHistory(s, "vale")).toEqual([{ level: 3, card: STARTER }]);
    const record = s.actors.vale.arcana;
    expect(choose(s)).toHaveLength(3);
    expect(acceptTarot(s, "vale", 0)).toBe(true);
    expect(tarotRewardDue(s, "vale")).toBeNull();
    discardTarot(s, "vale", 0);
    expect(tarotRewardDue(reload(s), "vale")).toBe(6);
    delete s.actors.vale.sleeping;
    s = sleep(s);
    expect(choose(s).every(slot => slot.tierLevel === 6 && slot.card !== STARTER)).toBe(true);
    expect(s.actors.vale.arcana.cards[STARTER]).toBe(1);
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
    expect(offerDreamReading(s, "vale", () => {})).toBe(false);
  });
});
