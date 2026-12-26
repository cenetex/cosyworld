import { expect, it } from "vitest";
import { cardActions, playLabel } from "../v2/card-game/cards.mjs";
import { wildernessClue } from "../v2/card-game/wilderness-spread-view.mjs";
import { currentExpeditionLayer, nameOf, theName, wildernessSpread } from "../v2/card-game/rules.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { FAR_BANK } from "../v2/card-game/world/aether.mjs";
import { wildernessScenery } from "../v2/card-game/world/wilderness.mjs";
import { woodlandClue } from "../v2/card-game/world/wilderness-spread.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";

const door = "forest-trail", orb = "wilderness-earth-orb";
const reload = (s) => decodeSave(encodeSave(s));
const carries = (world, id, holder) => {
  world.usedUp = world.usedUp.filter((used) => used !== id);
  world.items[id].holder = holder;
};
const matches = (fields) => (action) => Object.entries(fields).every(([k, v]) => action[k] === v);

function step(s, fields) {
  const action = legalActions(s, "vale").find(matches(fields));
  expect(action, JSON.stringify(fields)).toBeTruthy();
  const result = play(s, action, s.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

function entrance(seed) {
  const s = createWorld({ seed });
  s.actors.vale.place = door;
  carries(s, orb, door);
  // An experienced traveler with the opening guard's toll already in hand.
  s.actors.vale.arcana = { proved: [], did: [], questCount: 231, readings: 21 };
  const scouting = step(s, { phase: "enter" });
  carries(s, currentExpeditionLayer(scouting, "vale").toll, "vale");
  return s;
}

it.each([[2, false], [4, true]])("travels from the preview to the real reward on seed %i", (seed, hunts) => {
  let s = entrance(seed);
  const original = encodeSave(s);
  const deal = wildernessSpread(s, "vale");
  expect(Boolean(deal.monster)).toBe(hunts);
  expect(wildernessSpread(s, "vale")).toEqual(deal);
  expect(encodeSave(s)).toEqual(original);
  expect(deal.atDoor).toBe(true);
  expect(woodlandClue(s, "vale")).toBe("");
  s = step(s, { phase: "enter" });
  expect(woodlandClue(s, "vale")).toBe(`The Earth Door bears the outline of ${theName(deal.key)}.`);
  expect(s.log.some(entry => entry.actorId === "vale" && entry.text.includes(woodlandClue(s, "vale")))).toBe(true);
  expect(wildernessScenery(s, deal.room, "vale")).toContain(woodlandClue(s, "vale"));
  const wait = cardActions(s, [deal.room]).actions[0];
  expect(playLabel(wait, s)).toBe("Wait");
  expect(wildernessClue(s, "vale", deal.room, playLabel(wait, s))).toEqual({ heading: woodlandClue(s, "vale") });
  expect(wildernessClue(s, "vale", deal.room, "Wake")).toEqual({ note: woodlandClue(s, "vale") });
  expect(wildernessClue(s, "vale", deal.room, undefined)).toEqual({ note: woodlandClue(s, "vale") });
  expect(wildernessClue(s, "vale", orb, "Stow")).toBeNull();
  expect(wildernessSpread(s, "vale")).toEqual({ ...deal, atDoor: false });
  expect(s.actors.vale.place).toBe(deal.room);
  expect(s.usedUp).toContain(deal.prize);
  expect(s.items[deal.key].holder).toBe(deal.monster ?? deal.otherRoom);
  expect(legalActions(s, "vale").some(matches({ phase: "unlock-carving" }))).toBe(false);

  const first = currentExpeditionLayer(s, "vale");
  s = step(s, { kind: "give", item: first.toll, target: first.monster });
  s = step(s, { phase: "descend", target: deal.otherRoom });
  if (hunts) {
    const patrol = new Set([s.actors[deal.monster].place]);
    for (let i = 0; i < 8 && !legalActions(s, "vale").some(matches({ phase: "engage-carrier" })); i++) {
      expect(woodlandClue(s, "vale")).toBe("");
      s = step(s, { kind: "wait" });
      patrol.add(s.actors[deal.monster].place);
    }
    expect(patrol).toEqual(new Set([deal.room, deal.otherRoom]));
    expect(s.actors[deal.monster].place).toBe(deal.otherRoom);
    expect(woodlandClue(s, "vale")).toBe(`${nameOf(deal.monster)} carries ${theName(deal.key)}.`);
    s = step(s, { phase: "engage-carrier", target: deal.monster });
    expect(s.log.findLast((e) => e.verb === "expedition" && e.actorId === "vale")?.text).toContain(nameOf(deal.monster));
    expect(s.standoffs.some((c) => c.location === deal.otherRoom && Object.hasOwn(c.resolve, deal.monster))).toBe(true);
    s = reload(s);
    for (let hits = 0; hits < 8 && s.items[deal.key].holder === deal.monster; hits++) {
      s = step(s, { kind: "attack", target: deal.monster });
    }
  }
  expect(s.items[deal.key].holder).toBe(deal.otherRoom);
  expect(woodlandClue(s, "vale")).toBe(`The ${nameOf(deal.key)} lies here.`);
  expect(wildernessClue(s, "vale", deal.key, "Take")).toEqual({ note: woodlandClue(s, "vale") });
  s = step(s, { kind: "take", item: deal.key });
  expect(wildernessClue(s, "vale", deal.key, "Stow")).toEqual({ heading: woodlandClue(s, "vale") });
  expect(woodlandClue(s, "vale")).toBe(`The ${nameOf(deal.key)} opens the Earth Door in ${nameOf(deal.room)}.`);
  expect(s.usedUp).toContain(deal.prize);
  s = step(s, { phase: "backtrack", target: deal.room });
  s = reload(s);
  expect(cardActions(s, [deal.key, deal.room]).actions[0]?.phase).toBe("unlock-carving");
  s = step(s, { phase: "unlock-carving", item: deal.key });
  expect(s.items[deal.prize].holder).toBe(deal.room);
  expect(woodlandClue(s, "vale")).toBe(`The ${nameOf(deal.prize)} lies here.`);
  s = step(s, { kind: "take", item: deal.prize });
  expect(woodlandClue(s, "vale")).toBe("");
  expect(wildernessSpread(s, "vale")).toMatchObject({ unlocked: true, claimed: true });
  s = step(s, { phase: "descend" });
  s = step(s, { phase: "backtrack" });
  expect(legalActions(s, "vale").some(matches({ phase: "unlock-carving" }))).toBe(false);
  expect(reload(s).items[deal.prize].holder).toBe("vale");
});

it("keeps another traveler's items and existing journey in their own custody", () => {
  const s = entrance(2);
  const firstDeal = wildernessSpread(s, "vale");
  carries(s, firstDeal.prize, "mara");
  expect(wildernessSpread(s, "vale").prize).not.toBe(firstDeal.prize);
  let world = dispatchShared({ op: "create", save: encodeSave(s) }).world;
  world.actors.mara.place = door;
  const people = ["vale", "mara"];
  const enter = (id) => {
    const ask = (op, extra) => dispatchShared({ world, actor: id, claimed: people, present: people, op, ...extra });
    const action = ask("view").actions.find(matches({ phase: "enter" }));
    expect(action).toBeTruthy();
    const result = ask("play", { action });
    expect(result.ok, result.error).toBe(true);
    world = result.world;
  };
  enter("vale");
  const vale = wildernessSpread(world, "vale");
  carries(world, orb, door);
  const before = wildernessSpread(world, "mara");
  expect([before.key, before.prize]).not.toContain(vale.key);
  expect([before.key, before.prize]).not.toContain(vale.prize);
  enter("mara");
  expect(wildernessSpread(world, "vale")).toEqual(vale);
  expect(world.items[firstDeal.prize].holder).toBe("mara");
  expect(world.items[vale.key].holder).toBe(vale.monster ?? vale.otherRoom);
});

it("opens older expeditions and Aether voyages with their original stops", () => {
  const old = step(entrance(4), { phase: "enter" });
  delete old.wilderness.active.vale.spread;
  const saved = reload(old);
  expect(wildernessSpread(saved, "vale")).toBeNull();
  expect(woodlandClue(saved, "vale")).toBe("");
  expect(saved.wilderness.active.vale.stops).toEqual(old.wilderness.active.vale.stops);

  const aether = createWorld({ seed: 2 });
  aether.actors.vale.place = FAR_BANK;
  const voyage = step(aether, { phase: "enter-aether" });
  expect(wildernessSpread(reload(voyage), "vale")).toBeNull();
  expect(legalActions(voyage, "vale").some(matches({ phase: "retreat", target: FAR_BANK }))).toBe(true);
});
