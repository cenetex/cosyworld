import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { fateAvatars } from "../v2/card-game/human-cast.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { exits } from "../v2/card-game/world/geography.mjs";
import { passFateCards, scatterFates, scatterPlaces } from "../v2/card-game/world/fate-cards.mjs";

const terrace = "greek-fates-terrace", sanctuary = "greek-sanctuary", tiresias = "greek-tiresias";
const fates = fateAvatars.map((a) => a.id);
const world = (turn = 0) => {
  const s = createWorld({ seed: 7 });
  s.sharedVersion = 1;
  s.turn = turn;
  s.actors.vale.place = sanctuary;
  return s;
};
const open = (s, who = "vale") => exits(s, sanctuary, who).includes(terrace);

describe("the Fates' Terrace", () => {
  it("is home to the six Fates and to Tiresias", () => {
    const s = world();
    for (const id of [...fates, tiresias]) expect(packPeople[id].home).toBe(terrace);
    for (const id of fates) expect(s.actors[id].place).toBe(terrace);
  });

  it("opens to a visitor at dawn only while all six Fates are home", () => {
    expect(open(world(0))).toBe(true);
    expect(open(world(2 * DAYLIGHT_TURNS + 3))).toBe(true);
    expect(open(world(7))).toBe(true);
    expect(open(world(8))).toBe(false);
    expect(open(world(DAYLIGHT_TURNS))).toBe(false);
    const away = world(0);
    away.actors[fates[3]].place = "greek-palace";
    expect(open(away)).toBe(false);
  });

  it("always lets the Fates and Tiresias go home", () => {
    const s = world(10);
    s.actors[fates[0]].place = "greek-palace";
    expect(open(s)).toBe(false);
    for (const id of [...fates, tiresias]) expect(open(s, id)).toBe(true);
  });

  it("sends a Fate out while it carries a card and home once it carries none", () => {
    const s = world(0);
    const [{ id, fate }] = fateAvatars;
    s.actors[id].fateStack = [{ fate, for: "greek-creon", by: "vale", turn: 0 }];
    scatterFates(s);
    expect(s.actors[id].place).not.toBe(terrace);
    for (const other of fates.slice(1)) expect(s.actors[other].place).toBe(terrace);
    s.turn += 1;
    s.actors[id].fateStack = [];
    scatterFates(s);
    expect(s.actors[id].place).toBe(terrace);
    s.actors[id].fateStack = [{ fate, for: "greek-creon", by: "vale", turn: 1 }];
    scatterFates(s);
    expect(s.actors[id].place).toBe(terrace);
    s.turn = 4 * DAYLIGHT_TURNS;
    scatterFates(s);
    expect(s.actors[id].place).not.toBe(terrace);
  });

  it("carries one card out at a time and rests at home until the next day after each", () => {
    const s = world(0);
    const [{ id, fate }] = fateAvatars;
    const targets = ["greek-creon", "greek-antigone"];
    s.actors[id].fateStack = targets.map((target) => ({ fate, for: target, by: "vale", turn: 0 }));
    scatterFates(s);
    const spot = s.actors[id].place;
    for (const target of targets) s.actors[target].place = spot;
    passFateCards(s, () => 1);
    expect(Object.keys(s.actors[targets[0]].fateCards ?? {})).toContain(fate);
    expect(s.actors[id].fateStack.map((card) => card.for)).toEqual([targets[1]]);
    s.turn += 1;
    scatterFates(s);
    passFateCards(s, () => 1);
    expect(s.actors[id].place).toBe(terrace);
    expect(s.actors[id].fateStack).toHaveLength(1);
    s.turn = 2 * DAYLIGHT_TURNS;
    scatterFates(s);
    expect(s.actors[id].place).not.toBe(terrace);
  });

  it("carries a card only for someone already in the world", () => {
    const s = world(0);
    const [{ id, fate }] = fateAvatars;
    s.actors[id].fateStack = [{ fate, for: "greek-patroclus", by: "vale", turn: 0 }];
    scatterFates(s);
    expect(s.actors[id].place).toBe(terrace);
    s.actors[id].fateStack.push({ fate, for: "greek-creon", by: "vale", turn: 0 });
    scatterFates(s);
    s.actors["greek-creon"].place = s.actors[id].place;
    passFateCards(s, () => 1);
    expect(s.actors[id].fateStack.map((card) => card.for)).toEqual(["greek-patroclus"]);
  });

  it("lands a Fate on a ship's deck and brings it home from there", () => {
    const s = world(0);
    const [{ id, fate }] = fateAvatars;
    expect(scatterPlaces(s)).toContain("greek-ship");
    Object.assign(s.actors[id], { place: "greek-ship", fateStack: [{ fate, for: "greek-creon", by: "vale", turn: 0 }], scattered: 0 });
    s.actors["greek-creon"].place = "greek-ship";
    passFateCards(s, () => 1);
    expect(Object.keys(s.actors["greek-creon"].fateCards ?? {})).toContain(fate);
    s.turn += 1;
    scatterFates(s);
    expect(s.actors[id].place).toBe(terrace);
  });
});
