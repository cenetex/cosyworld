import { describe, expect, it } from "vitest";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { owesGiving } from "../v2/card-game/world/arcana-record.mjs";
import {
  arcanumTerms, candidates, dealSpread, listenerOffer, nextSpread, recordOf, sells, takes,
} from "../v2/card-game/world/arcana.mjs";
import { boxDefs } from "../v2/card-game/world/boxes.mjs";
import { giveUpForGood } from "../v2/card-game/world/for-good.mjs";
import {
  createWorld, encodeSave, holdChoice, legalActions, play, validateWorld,
} from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";

const FOOL = "arcanum-0", MAGICIAN = "arcanum-1", PRIESTESS = "arcanum-2";
const quiet = (s) => holdChoice(s, "vale", { item: null, revision: s.revision });
const reward = (s) => legalActions(s, "vale").find((a) => a.label === "Collect");
const claim = (s) => act(s, (a) => a.label === "Collect");
const initial = () => {
  const s = createPipWorld(5);
  s.actors.vale.arcana = {
    proved: [], did: [], need: [FOOL],
    spread: [{ card: FOOL, face: "down", base: { visited: s.actors.vale.visited.length } }],
  };
  return s;
};
const turnFool = (s) => act(s, (a) => a.label === "Turn over");
const finishFool = (s) => {
  for (const item of Object.values(s.items))
    if (item.holder === "vale") item.holder = s.actors.vale.place;
  return act(s, { kind: "move", target: "station" });
};

describe("earned tarot rewards", () => {
  it("collects the helper objective quietly without proving the Fool's later deed", () => {
    let s = initial();
    s = finishFool(s);
    expect(s.actors.vale.arcana.spread[0].done).toBeUndefined();
    s = reload(turnFool(s));
    expect(s.actors.vale.arcana.spread[0]).toMatchObject({ face: "reward" });
    expect(s.actors.vale.upgrades || []).not.toContain(FOOL);
    expect(arcanumTerms(s, "vale", 0)).toEqual([]);
    expect(legalActions(s).some((a) => a.kind === "drop" && a.tarot === 0)).toBe(false);
    const action = reward(s), before = { turn: s.turn, revision: s.revision };
    expect(action).toMatchObject({ kind: "accept", tarot: 0, label: "Collect" });
    expect(action.key).toContain(`:tarot:0:${FOOL}`);
    expect(cardPlay(s, ["vale"]).action).toMatchObject({ kind: "accept", tarot: 0, label: "Collect" });
    expect(play(s, action, s.revision - 1).ok).toBe(false);
    s = claim(s);
    expect(s.turn).toBe(before.turn);
    expect(s.revision).toBe(before.revision + 1);
    expect(recordOf(s, "vale")).toMatchObject({ level: 1, proved: [], spread: [], need: [] });
    expect(s.actors.vale.upgrades).toContain(FOOL);
    expect(s.log.slice(-2).map((e) => e.text)).toEqual(["Vale collects The Fool.", "Vale rises a level."]);
    expect(play(s, action, s.revision).ok).toBe(false);
    expect(validateWorld(reload(s))).toBeTruthy();
  });

  it("redeems an older paid reading, chooses the face-up Fool, and levels it up on duplicate proof", () => {
    let s = claim(turnFool(initial()));
    s.actors.vale.arcana = { level: 1, proved: [], did: [], paid: true, offer: "pond" };
    s = reload(s);
    expect(nextSpread(s, "vale")).toContainEqual(expect.objectContaining({ card: FOOL, face: "up", choice: true }));
    s = act(s, { kind: "accept", tarot: "offer" });
    const foolIdx = s.actors.vale.arcana.spread.findIndex((slot) => slot.card === FOOL);
    s = act(s, (a) => a.take && a.tarot === foolIdx);
    expect(reward(s)).toBeUndefined();
    s = finishFool(s);
    expect(s.actors.vale.arcana.spread.find((slot) => slot.card === FOOL)).toMatchObject({ face: "reward", done: true });
    expect(recordOf(s, "vale").proved).not.toContain(FOOL);
    s = claim(s);
    expect(recordOf(s, "vale").proved).toContain(FOOL);
    expect(recordOf(s, "vale").cards[FOOL]).toBe(2);
    expect(recordOf(s, "vale").level).toBe(2);
  });

  it("levels up a duplicate known tarot card and sets avatar level to the sum of card levels", () => {
    let s = createPipWorld(5);
    s.actors.vale.upgrades = [FOOL, MAGICIAN, PRIESTESS];
    s.actors.vale.arcana = { proved: [FOOL, MAGICIAN], did: [], cards: { [FOOL]: 1, [MAGICIAN]: 1 }, level: 2 };
    expect(dealSpread(s, "vale")).toBe(true);
    expect(s.actors.vale.arcana.spread).toHaveLength(3);
    expect(s.actors.vale.arcana.spread.every((slot) => slot.choice)).toBe(true);
    const knownIdx = s.actors.vale.arcana.spread.findIndex((slot) => s.actors.vale.upgrades.includes(slot.card));
    const picked = s.actors.vale.arcana.spread[knownIdx].card;
    s = act(s, (a) => a.take && a.tarot === knownIdx);
    expect(s.actors.vale.arcana.spread).toHaveLength(1);
    s.actors.vale.arcana.spread[0] = { ...s.actors.vale.arcana.spread[0], face: "reward", done: true };
    const after = claim(s);
    expect(recordOf(after, "vale").cards[picked]).toBe((s.actors.vale.arcana.cards[picked] ?? 0) + 1);
    expect(recordOf(after, "vale").level).toBe(3);
  });

  it("pins legacy progression before collecting a new canonical proof", () => {
    const s = createPipWorld(5);
    s.actors.vale.upgrades = [FOOL];
    s.actors.vale.arcana = {
      proved: [FOOL], did: [], need: [MAGICIAN],
      spread: [{ card: MAGICIAN, face: "reward", done: true, base: { opened: 0 } }],
    };
    expect(recordOf(claim(s), "vale")).toMatchObject({ level: 2, proved: [FOOL, MAGICIAN], need: [] });
  });

  it("keeps earned rewards despite lost bindings and stale sale state", () => {
    const s = createPipWorld(5), food = candidates(s, "item", "food")[0];
    s.actors.vale.arcana = {
      proved: [], did: [], level: 3, sale: true, need: ["arcanum-3"],
      spread: [{ card: "arcanum-3", face: "reward", done: true, bind: { thing: food, someone: "moth" } }],
    };
    expect(giveUpForGood(s, food)).toBe(true);
    quiet(s);
    const slot = structuredClone(s.actors.vale.arcana.spread[0]);
    expect(sells(s, "vale")).toBe(false);
    expect(nextSpread(s, "vale")).toEqual([]);
    expect(dealSpread(s, "vale")).toBe(false);
    expect(reload(s).actors.vale.arcana.spread).toEqual([slot]);
    const after = claim(s);
    expect(after.actors.vale.arcana.proved).toContain("arcanum-3");
    expect(recordOf(after, "vale")).toMatchObject({ paid: false, spread: [] });
    s.actors.vale.arcana.spread = [{ card: "arcanum-13", face: "reward", done: true }];
    expect(owesGiving(s, "vale")).toBe(false);
    expect(takes(s, "vale")).toBe(false);
  });

  it("keeps one paid draw when its gift also earns a bonus reward", () => {
    let s = createWorld({ seed: 5 });
    s.actors.vale.upgrades = [FOOL, "arcanum-13"];
    s.actors.vale.arcana = {
      proved: [], did: [], level: 2, sale: true, dreamt: true,
      spread: [{ card: "arcanum-13", face: "up", bonus: true }],
    };
    s.actors.listener.place = s.actors.vale.place;
    s.items.bell.holder = "vale";
    expect(sells(s, "vale")).toBe(true);
    expect(listenerOffer(s, "vale")).toMatchObject({ kind: "spread", ready: false });
    const offered = (world) => legalActions(world, "vale").find((a) => a.tarot === "offer");
    expect(offered(s)).toBeUndefined();
    const gift = legalActions(s, "vale").find((a) =>
      a.kind === "give" && a.target === "listener" && a.item === "bell");
    const given = play(s, gift, s.revision, "vale");
    expect(given.ok, given.error).toBe(true);
    s = reload(given.state);
    expect(recordOf(s, "vale")).toMatchObject({
      paid: true, spread: [{ card: "arcanum-13", face: "reward", bonus: true, done: true }],
    });
    expect(s.usedUp).toContain("bell");
    expect(sells(s, "vale")).toBe(false);
    expect(takes(s, "vale")).toBe(false);
    expect(dealSpread(s, "vale")).toBe(false);
    const turn = s.turn;
    s = claim(s);
    expect(s.turn).toBe(turn);
    expect(recordOf(s, "vale")).toMatchObject({ paid: true, spread: [] });
    s = reload(s);
    expect(listenerOffer(s, "vale")).toMatchObject({ kind: "spread", ready: true });
    const accept = offered(s);
    expect(accept).toMatchObject({ kind: "accept", target: "listener", label: "Accept spread" });
    const accepted = play(s, accept, s.revision, "vale");
    expect(accepted.ok, accepted.error).toBe(true);
    s = accepted.state;
    expect(s.turn).toBe(turn);
    expect(play(s, accept, s.revision, "vale").ok).toBe(false);
    expect(recordOf(s, "vale")).toMatchObject({ paid: false, sale: false, level: 3, proved: ["arcanum-13"] });
    expect(recordOf(s, "vale").spread.length).toBeGreaterThan(0);
    expect(recordOf(s, "vale").spread.every((slot) => slot.face !== "reward")).toBe(true);
    const dealt = structuredClone(recordOf(s, "vale").spread);
    quiet(s);
    expect(recordOf(reload(s), "vale").spread).toEqual(dealt);
  });

  it("migrates the 209 Fool screenshot without awarding a level or false proof", () => {
    const old = initial();
    old.actors.vale.upgrades = [FOOL];
    old.actors.vale.arcana.spread[0].face = "up";
    const s = reload(reload(old));
    expect(recordOf(s, "vale")).toMatchObject({ level: null, proved: [], spread: [{ face: "reward" }] });
    expect(s.actors.vale.upgrades).toEqual([FOOL]);
    expect(recordOf(claim(s), "vale")).toMatchObject({ level: 1, proved: [] });
    old.actors.vale.arcana.spread[0].face = "down";
    expect(reload(old).actors.vale.arcana.spread[0]).not.toHaveProperty("bonus");
  });

  it.each([false, true])("migrates a known down slot with canonical completion=%s", (done) => {
    const old = createPipWorld(5);
    old.actors.vale.upgrades = [FOOL, MAGICIAN];
    old.actors.vale.arcana = {
      proved: [FOOL], did: [], level: 2, calls: 2, callers: ["keeper", "moth"],
      need: [MAGICIAN, PRIESTESS],
      spread: [{ card: MAGICIAN, face: "down", base: { opened: 0 }, ...(done ? { done: true } : {}) }],
    };
    const s = reload(old), record = recordOf(s, "vale");
    expect(record).toMatchObject({ level: 2, calls: 2, proved: [FOOL], need: [PRIESTESS] });
    expect(record.spread[0]).toMatchObject({ face: done ? "reward" : "up", bonus: true });
    if (done) expect(recordOf(claim(s), "vale")).toMatchObject({ level: 3, proved: [FOOL, MAGICIAN] });
    else expect(reward(s)).toBeUndefined();
    old.actors.vale.arcana.spread[0] = { card: MAGICIAN, face: "up", base: { opened: 0 } };
    old.actors.vale.arcana.need = [PRIESTESS];
    expect(reload(old).actors.vale.arcana.spread[0]).toMatchObject({ face: "up", bonus: true });
  });

  it("replays shared Collect from the same saved reward and rejects a second claim", () => {
    const context = { actor: "vale", claimed: ["vale"], present: ["vale"] };
    const start = dispatchShared({ op: "create", save: encodeSave(turnFool(initial())) }).world;
    const action = dispatchShared({ ...context, op: "view", world: start }).actions.find((a) => a.label === "Collect");
    const request = { ...context, op: "play", world: start, revision: start.revision, action };
    const first = dispatchShared(request), replay = dispatchShared(JSON.parse(JSON.stringify(request)));
    expect(first.ok).toBe(true);
    expect(replay.world).toEqual(first.world);
    expect(first.world.turn).toBe(start.turn);
    expect(first.world.actors.vale.upgrades).toContain(FOOL);
    const loaded = dispatchShared({ op: "create", save: JSON.stringify(first.world) }).world;
    expect(loaded.actors.vale.arcana.level).toBe(1);
    expect(loaded.actors.vale.arcana.proved).toEqual([]);
    expect(loaded.actors.vale.upgrades || []).not.toContain(FOOL);
    expect(dispatchShared({ ...request, world: loaded, revision: loaded.revision }).ok).toBe(false);
  });
});
