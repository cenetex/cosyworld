import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { fateAvatars, humanAvatars } from "../v2/card-game/human-cast.mjs";
import { CURSES } from "../v2/card-game/world/fates.mjs";
import {
  fateCardIds, fateCardOf, holdsFate, installFates, layCurse, layFate, passFateCards, settleCurses,
} from "../v2/card-game/world/fate-cards.mjs";
import { cardObservation } from "../v2/card-game/cards.mjs";
import { fateAvatarFor } from "./fixtures/fate-stacks.mjs";

const drawer = humanAvatars.find((a) => a.carriesFates).id;
const level = () => 1;
const synthetic = () => {
  const actors = { "test-a": { place: "test-here" }, "test-b": { place: "test-there" }, "test-c": { place: "test-there" } };
  for (const { id } of fateAvatars) actors[id] = { place: "test-loft", visited: [], fateStack: [] };
  actors[drawer] = { place: "test-loft", fateStack: [] };
  return { turn: 4, run: { seed: 9 }, sharedVersion: 1, packs: { "shared-homes": { revision: 2, met: {} } }, actors };
};
const stackOf = (s, fate) => s.actors[fateAvatarFor(fate)].fateStack;

describe("Fate stacks", () => {
  it("gives a curse to the Fate of that fate, not the cursed, and never to the drawer", () => {
    const s = synthetic();
    expect(layFate(s, "test-a", "test-b", "blind")).toBe(true);
    expect(stackOf(s, "blind")).toEqual([{ fate: "blind", for: "test-a", by: "test-b", turn: 4 }]);
    expect(s.actors["test-a"].curses).toBeUndefined();
    expect(s.actors["test-a"].fateCards).toBeUndefined();
    expect(s.actors[drawer].fateStack).toEqual([]);
    expect(layCurse(s, "test-c", "test-b")).toBe(true);
    const laid = fateAvatars.flatMap(({ id }) => s.actors[id].fateStack).filter((card) => card.for === "test-c");
    expect(laid).toHaveLength(1);
    expect(stackOf(s, laid[0].fate)).toContainEqual(laid[0]);
  });

  it("hands a card over only where the Fate and the cursed share a place", () => {
    const s = synthetic();
    layFate(s, "test-a", "test-b", "mute");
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
    s.actors["test-a"].place = "test-loft";
    passFateCards(s, level);
    expect(s.actors["test-a"].doom).toMatchObject({ by: "test-b", turn: 4, want: true });
  });

  it("never lays a fate twice, and stacks different fates", () => {
    const s = synthetic();
    expect(layFate(s, "test-a", "test-b", "blind")).toBe(true);
    expect(layFate(s, "test-a", "test-c", "blind")).toBe(false);
    expect(layFate(s, "test-a", "test-c", "mad")).toBe(true);
    s.actors["test-a"].place = "test-loft";
    passFateCards(s, level);
    expect(Object.keys(s.actors["test-a"].curses).sort()).toEqual(["blind", "mad"]);
    expect(holdsFate(s, "test-a", "blind")).toBe(true);
    expect(layFate(s, "test-a", "test-b", "blind")).toBe(false);
    for (const fate of CURSES.filter((one) => !["blind", "mad"].includes(one))) layFate(s, "test-a", "test-b", fate);
    expect(layCurse(s, "test-a", "test-c")).toBe(false);
  });

  it("keeps the drawer's stack full: a new card the moment one passes", () => {
    const s = synthetic();
    passFateCards(s, level);
    const [first] = s.actors[drawer].fateStack;
    expect(s.actors[drawer].fateStack).toHaveLength(1);
    expect(first.by).toBe(drawer);
    expect(first.for).not.toBe(drawer);
    expect(CURSES).toContain(first.fate);
    expect(holdsFate(s, first.for, first.fate)).toBe(true);
    s.actors[first.for].place = "test-loft";
    s.turn++;
    passFateCards(s, level);
    expect(s.actors[first.for].curses[first.fate]).toEqual({ by: drawer, turn: 5 });
    expect(s.actors[drawer].fateStack).toHaveLength(1);
    expect(s.actors[drawer].fateStack[0]).not.toEqual(first);
    const again = synthetic();
    passFateCards(again, level);
    expect(again.actors[drawer].fateStack).toEqual([first]);
  });

  it("shows carried cards by their fate only, never their target", () => {
    const s = synthetic();
    layFate(s, "test-a", "test-b", "exile");
    const bearer = fateAvatarFor("exile");
    const ids = fateCardIds(s, bearer);
    expect(ids).toHaveLength(1);
    expect(ids[0]).not.toContain("test-a");
    expect(fateCardOf(s, ids[0])).toEqual({ holder: bearer, fate: "exile", carried: true });
    expect(cardObservation(s, ids[0])).not.toContain("test-a");
  });

  it("settles a bereaved curse onto the Fate's stack the turn its dead dies", () => {
    const s = synthetic();
    s.actors["test-c"].trust = { "test-b": 2 };
    s.actors["test-b"].fate = { state: "shade", place: "test-there", turn: 4 };
    settleCurses(s, level);
    expect(s.actors["test-b"].fate.mourner).toBe("test-c");
    const card = fateAvatars.flatMap(({ id }) => s.actors[id].fateStack).find((one) => one.for === "test-c");
    expect(card).toMatchObject({ by: "test-b", turn: 4 });
    expect(s.actors["test-c"].curses).toBeUndefined();
  });

  it("turns an old save's laid curse into its Fate's card and keeps a landed one", () => {
    const s = synthetic();
    for (const id of Object.keys(s.actors)) delete s.actors[id].fateStack;
    s.actors["test-a"].curse = { fate: "unbelieved", by: "test-b", turn: 2 };
    s.actors["test-c"].curse = { fate: "blind", by: "test-b", turn: 1, landed: 3 };
    installFates(s);
    expect(s.actors["test-a"].curse).toBeUndefined();
    expect(stackOf(s, "raving")).toEqual([{ fate: "raving", for: "test-a", by: "test-b", turn: 2 }]);
    expect(s.actors["test-c"].curses).toEqual({ blind: { by: "test-b", turn: 3 } });
    expect(s.actors[drawer].fateStack).toHaveLength(1);
  });

  it("loads an old save with a laid curse", () => {
    const old = createWorld({ seed: 5 });
    const target = Object.keys(old.actors).find((id) => !old.actors[id].fateStack && !old.actors[id].fateCards);
    old.actors[target].curse = { fate: "mute", by: "vale", turn: 0 };
    for (const { id } of fateAvatars) delete old.actors[id].fateStack;
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.actors[target].curse).toBeUndefined();
    expect(stackOf(loaded, "mute")).toContainEqual({ fate: "mute", for: target, by: "vale", turn: 0 });
    expect(decodeSave(encodeSave(loaded)).actors[target]).toEqual(loaded.actors[target]);
  });
});
