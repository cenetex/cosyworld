import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, exits, legalActions, play } from "../v2/card-game/world.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { fateAvatars } from "../v2/card-game/human-cast.mjs";
import { CURSES } from "../v2/card-game/world/fates.mjs";
import {
  fateCardIds, fateCardOf, handOver, holdsFate, installFates, layCurse, layFate, passFateCards, settleCurses, settleShearsWool,
} from "../v2/card-game/world/fate-cards.mjs";
import { avoidsStandoffs } from "../v2/card-game/pack-registry.mjs";
import { applyDeathCurse } from "../v2/card-game/world/prophecy.mjs";
import { arrowDeath } from "../v2/card-game/world/bow.mjs";
import { handWithQuest, questId } from "../v2/card-game/quest-card.mjs";
import { besideOwners } from "../v2/card-game/quest-hand.mjs";
import { availableCards, cardObservation, cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { gone } from "../v2/card-game/item-use.mjs";
import { fateAvatarFor } from "./fixtures/fate-stacks.mjs";

const keeper = "greek-tiresias";
const level = () => 1;
const synthetic = () => {
  const actors = { "test-a": { place: "test-here" }, "test-b": { place: "test-there" }, "test-c": { place: "test-there" } };
  for (const { id } of fateAvatars) actors[id] = { place: "test-loft", visited: [], fateStack: [] };
  actors.ada = { place: "test-loft" };
  actors[keeper] = { place: "test-tower" };
  const items = { shears: { holder: "ada", history: [] } };
  return { turn: 4, run: { seed: 9 }, sharedVersion: 1, packs: { "shared-homes": { revision: 2, met: {} } }, actors, items };
};
const stackOf = (s, fate) => s.actors[fateAvatarFor(fate)].fateStack;
const queued = (s, fate) => (s.actors[keeper].fateQueue ?? []).filter((card) => card.fate === fate);
const carry = (s, fate) => {
  stackOf(s, fate).push(...queued(s, fate));
  s.actors[keeper].fateQueue = s.actors[keeper].fateQueue.filter((card) => card.fate !== fate);
};

describe("Fate stacks", () => {
  it("queues a curse with Tiresias, not the Fate or the cursed, and never on Sage", () => {
    const s = synthetic();
    expect(layFate(s, "test-a", "test-b", "blind")).toBe(true);
    expect(queued(s, "blind")).toEqual([{ fate: "blind", for: "test-a", by: "test-b", turn: 4 }]);
    expect(stackOf(s, "blind")).toEqual([]);
    expect(s.actors["test-a"].curses).toBeUndefined();
    expect(s.actors["test-a"].fateCards).toBeUndefined();
    expect(s.actors.ada.fateStack).toBeUndefined();
    expect(layCurse(s, "test-c", "test-b")).toBe(true);
    const laid = s.actors[keeper].fateQueue.filter((card) => card.for === "test-c");
    expect(laid).toHaveLength(1);
  });

  it("hands a card over only where the Fate and the cursed share a place", () => {
    const s = synthetic();
    layFate(s, "test-a", "test-b", "mute");
    carry(s, "mute");
    passFateCards(s, level);
    expect(stackOf(s, "mute")).toHaveLength(1);
    expect(s.actors["test-a"].curses).toBeUndefined();
    s.actors[fateAvatarFor("mute")].place = "test-here";
    s.turn++;
    passFateCards(s, level);
    expect(stackOf(s, "mute")).toEqual([]);
    expect(s.actors["test-a"].curses).toEqual({ mute: { by: "test-b", turn: 5 } });
    expect(s.actors["test-a"].fateCards).toEqual({ mute: 5 });
  });

  it("turns a death card into a doom when it passes", () => {
    const s = synthetic();
    layFate(s, "test-a", "test-b", "death");
    carry(s, "death");
    s.actors["test-a"].place = "test-loft";
    passFateCards(s, level);
    expect(s.actors["test-a"].doom).toMatchObject({ by: "test-b", turn: 4, remaining: 3 });
  });

  it("never lays a fate twice, and stacks different fates", () => {
    const s = synthetic();
    expect(layFate(s, "test-a", "test-b", "blind")).toBe(true);
    expect(layFate(s, "test-a", "test-c", "blind")).toBe(false);
    expect(layFate(s, "test-a", "test-c", "mad")).toBe(true);
    carry(s, "blind");
    carry(s, "mad");
    s.actors["test-a"].place = "test-loft";
    passFateCards(s, level);
    expect(Object.keys(s.actors["test-a"].curses).sort()).toEqual(["blind", "mad"]);
    expect(holdsFate(s, "test-a", "blind")).toBe(true);
    expect(layFate(s, "test-a", "test-b", "blind")).toBe(false);
    for (const fate of CURSES.filter((one) => !["blind", "mad"].includes(one))) layFate(s, "test-a", "test-b", fate);
    expect(layCurse(s, "test-a", "test-c")).toBe(false);
  });

  it("keeps landed Fates next to each avatar before their belongings and quests", () => {
    const world = createWorld({ seed: 23, packScopes: { "greek-drama": "full" } });
    const jocasta = "greek-story-euripides-phoenician-women-first", room = "greek-jocasta-rooms";
    const carrier = fateAvatarFor("blind");
    for (const id of ["vale", jocasta, carrier]) world.actors[id].place = room;
    world.items.lamp.holder = "vale";
    world.items["greek-water-jar"].holder = jocasta;
    world.items.cloth.holder = carrier;
    world.actors[carrier].fateStack = [{ fate: "blind", for: "moth", by: keeper, turn: 0 }];
    handOver(world, { fate: "blind", for: "vale", by: keeper }, level);
    handOver(world, { fate: "death", for: jocasta, by: keeper }, level);
    const loaded = decodeSave(encodeSave(world));
    const quest = questId(), offer = `offer:${jocasta}`;
    const cards = besideOwners(handWithQuest(availableCards(loaded), loaded, [quest]), [{ id: offer, owner: jocasta }], loaded);
    const next = (id, count) => cards.slice(cards.indexOf(id) + 1, cards.indexOf(id) + 1 + count);

    expect(next("vale", 3)).toEqual(["fate:vale:blind", "lamp", quest]);
    expect(next(jocasta, 2)).toEqual([`fate:${jocasta}:death`, "greek-water-jar"]);
    expect(cards.indexOf(offer)).toBeGreaterThan(cards.indexOf("greek-water-jar"));
    expect(next(carrier, 2)).toEqual(["cloth", `fate:${carrier}:blind:0`]);
  });

  it("cuts any landed or carried fate card with Sage's Shears, consumes them for good, and closes the Sail Loft door permanently", () => {
    let s = createWorld({ seed: 11 });
    s.sharedVersion = 1;
    s.controlledActors = s.presentActors = ["vale", "ada"];
    const door = s.doors.loft;
    s.actors.vale.place = door;
    s.items.shears.holder = "vale";
    expect(exits(s, door, "vale")).toContain("loft");
    // Cut a landed death curse/doom off Moth.
    s.actors.moth.place = door;
    s.actors.moth.curses = { death: { by: "fates", turn: 0 } };
    s.actors.moth.fateCards = { death: 0 };
    s.actors.moth.doom = { by: "fates", turn: 0, remaining: 3 };
    const cardId = "fate:moth:death";
    const chosen = cardPlay(s, [cardId]).action;
    expect(chosen?.kind).toBe("cut");
    expect(chosen?.text).toContain("spending the shears for good");
    expect(playLabel(chosen, s)).toBe("Cut");
    expect(cardPlay(s, ["shears", cardId]).action?.key).toBe(chosen.key);
    s = play(s, chosen).state;
    expect(s.actors.moth.curses).toBeUndefined();
    expect(s.actors.moth.fateCards).toBeUndefined();
    expect(s.actors.moth.doom).toBeUndefined();
    expect(gone(s, "shears")).toBe(true);
    expect(exits(s, door, "vale")).not.toContain("loft");

    // Also cuts a carried fate card off a Fate avatar, and allows exiting loft if used inside.
    let s2 = createWorld({ seed: 11 });
    s2.sharedVersion = 1;
    s2.controlledActors = s2.presentActors = ["vale", "ada"];
    s2.actors.vale.place = "loft";
    s2.items.shears.holder = "vale";
    const bearer = fateAvatarFor("blind");
    s2.actors[bearer].place = "loft";
    s2.actors[bearer].fateStack = [{ fate: "blind", for: "moth", by: "fates", turn: 0 }];
    const carriedId = `fate:${bearer}:blind:0`;
    const cutCarried = legalActions(s2, "vale").find((a) => a.kind === "cut" && a.fateCard === carriedId);
    expect(cutCarried).toBeTruthy();
    s2 = play(s2, cutCarried).state;
    expect(s2.actors[bearer].fateStack).toEqual([]);
    expect(gone(s2, "shears")).toBe(true);
    expect(exits(s2, "loft", "vale")).toContain(s2.doors.loft);
    expect(exits(s2, s2.doors.loft, "vale")).not.toContain("loft");
  });

  it("moves unique Wool onto a road when Shears are held there, at most once a day per holder", () => {
    let s = createWorld({ seed: 11 });
    s.sharedVersion = 1;
    s.items.cloth.holder = "station";
    const roadA = "greek-road-thebes", roadB = "greek-road-sacred-way", wool = "greek-wool-fillets";
    s.items.shears.holder = roadA;
    settleShearsWool(s);
    expect(s.items[wool].holder).not.toBe(roadA);
    s.actors.vale.place = roadA;
    s.items.shears.holder = "vale";
    s = play(s, legalActions(s).find((a) => a.kind === "wait" && !a.sleep)).state;
    expect(s.items[wool].holder).toBe(roadA);
    expect(decodeSave(encodeSave(s)).items.shears.woolDay).toEqual({ vale: 0 });
    s.actors.vale.place = roadB;
    s = play(s, legalActions(s).find((a) => a.kind === "wait" && !a.sleep)).state;
    expect(s.items[wool].holder).toBe(roadA);
    s.actors.ada.place = roadB;
    s.items.shears.holder = "ada";
    settleShearsWool(s);
    expect(s.items[wool].holder).toBe(roadB);
    s.turn = 2 * DAYLIGHT_TURNS;
    s.actors.vale.place = roadA;
    s.items.shears.holder = "vale";
    settleShearsWool(s);
    expect(s.items[wool].holder).toBe(roadA);
    // Even after Sage's Shears are spent cutting a fate card, road Wool keeps appearing once a day.
    s.usedUp = [...(s.usedUp || []), "shears"];
    s.items.shears.holder = "loft";
    s.turn = 4 * DAYLIGHT_TURNS;
    s.actors.vale.place = roadB;
    settleShearsWool(s);
    expect(s.items[wool].holder).toBe(roadB);
  });

  it("shows carried cards by their fate only, never their target", () => {
    const s = synthetic();
    layFate(s, "test-a", "test-b", "exile");
    carry(s, "exile");
    const bearer = fateAvatarFor("exile");
    const ids = fateCardIds(s, bearer);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toContain("test-a");
    expect(fateCardOf(s, ids[0])).toEqual({ holder: bearer, fate: "exile", carried: true });
    expect(cardObservation(s, ids[0])).not.toContain("test-a");
  });

  it("queues a bereaved curse with Tiresias the turn its dead dies", () => {
    const s = synthetic();
    s.actors["test-c"].trust = { "test-b": 2 };
    s.actors["test-b"].fate = { state: "shade", place: "test-there", turn: 4 };
    settleCurses(s, level);
    expect(s.actors["test-b"].fate.mourner).toBe("test-c");
    const card = s.actors[keeper].fateQueue.find((one) => one.for === "test-c");
    expect(card).toMatchObject({ by: "test-b", turn: 4 });
    expect(s.actors["test-c"].curses).toBeUndefined();
  });

  it("queues an old save's laid curse with Tiresias and clears legacy Sage and Shears stacks", () => {
    const s = synthetic();
    for (const id of Object.keys(s.actors)) delete s.actors[id].fateStack;
    s.actors.ada.fateStack = [{ fate: "blind", for: "test-b", by: "ada", turn: 1 }];
    s.items.shears.fateStack = [{ fate: "mute", for: "test-b", by: "shears", turn: 1 }];
    s.items.shears.fateDay = 0;
    s.actors["test-a"].curse = { fate: "unbelieved", by: "test-b", turn: 2 };
    s.actors["test-c"].curse = { fate: "blind", by: "test-b", turn: 1, landed: 3 };
    installFates(s);
    expect(s.actors["test-a"].curse).toBeUndefined();
    expect(queued(s, "raving")).toEqual([{ fate: "raving", for: "test-a", by: "test-b", turn: 2 }]);
    expect(s.actors["test-c"].curses).toEqual({ blind: { by: "test-b", turn: 3 } });
    expect(s.actors.ada.fateStack).toBeUndefined();
    expect(s.items.shears.fateStack).toBeUndefined();
    expect(s.items.shears.fateDay).toBeUndefined();
  });

  it("loads an old save with a laid curse", () => {
    const old = createWorld({ seed: 5 });
    const target = Object.keys(old.actors).find((id) => !old.actors[id].fateStack && !old.actors[id].fateCards);
    old.actors[target].curse = { fate: "mute", by: "vale", turn: 0 };
    for (const { id } of fateAvatars) delete old.actors[id].fateStack;
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.actors[target].curse).toBeUndefined();
    expect(loaded.actors[keeper].fateQueue).toContainEqual({ fate: "mute", for: target, by: "vale", turn: 0 });
    expect(decodeSave(encodeSave(loaded)).actors[target]).toEqual(loaded.actors[target]);
  });

  it("keeps all six Fates immune to curses, prophecy doom, arrow death, and standoffs", () => {
    const s = synthetic();
    for (const { id } of fateAvatars) {
      expect(avoidsStandoffs(id)).toBe(true);
      for (const fate of CURSES) expect(layFate(s, id, keeper, fate)).toBe(false);
      expect(layCurse(s, id, keeper)).toBe(false);
      applyDeathCurse(s, id, keeper, "greek-doom-card");
      expect(s.actors[id].doom).toBeUndefined();
      expect(s.actors[id].curses).toBeUndefined();
      expect(arrowDeath(s, { resolve: { [id]: 0 } }, "test-a", id, (x) => x)).toBeNull();
    }
    expect(s.actors[keeper].fateQueue).toBeUndefined();
  });
});
