import { expect, it } from "vitest";
import { inspectClosedCards, lampInvitation, lockCaption } from "../v2/card-game/locked-box.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { createWorld, decodeSave, encodeSave, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { ensureWilderness, wildernessDoorNeedsLamp } from "../v2/card-game/world/wilderness.mjs";
import { AETHER_DOOR, FAR_BANK } from "../v2/card-game/world/aether.mjs";
import { wildernessSpread } from "../v2/card-game/rules.mjs";

const entrance = "forest-trail";
const earthDoor = "wilderness-mossy-crossroads";

function atDoor(seed) {
  const world = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  world.actors.vale.place = entrance;
  const orb = "wilderness-earth-orb";
  world.usedUp = world.usedUp.filter((id) => id !== orb);
  world.items[orb].holder = entrance;
  return world;
}

function night(world) {
  world.turn = world.revision = 30;
  return world;
}

const action = (world, phase, target) => legalActions(world, "vale").find((a) =>
  a.kind === "expedition" && a.phase === phase && (!target || a.target === target));

function step(world, choice) {
  expect(choice).toBeTruthy();
  const result = play(world, choice, world.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

it("checks the first clearing dealt behind the Earth Door before entering at night", () => {
  const lit = night(atDoor(4));
  expect(wildernessSpread(lit, "vale").room).toBe("wilderness-whispering-glade");
  const entered = step(lit, action(lit, "enter", earthDoor));
  expect(entered.actors.vale.place).toBe("wilderness-whispering-glade");
  const dark = night(atDoor(3));
  expect(wildernessSpread(dark, "vale").room).toBe("wilderness-blossom-meadow");
  expect(action(dark, "enter", earthDoor)).toBeUndefined();
  expect(lockCaption(lit, earthDoor)).toBeNull();
  expect(inspectClosedCards(dark, [earthDoor], null, () => true, () => false)).toEqual({
    id: earthDoor, text: "carry a lamp", cards: [], status: "Locked",
  });
  expect(wildernessDoorNeedsLamp(dark, "vale", earthDoor)).toBe(true);
  expect(wildernessDoorNeedsLamp(lit, "vale", earthDoor)).toBe(false);
  Object.assign(dark.items.lamp, { holder: "wilderness-blossom-meadow", lit: true });
  expect(action(dark, "enter", earthDoor)).toBeDefined();
});

it("can retrace a lit first stop to the visible entrance before clearing its guard", () => {
  let world = night(atDoor(4));
  world = step(world, action(world, "enter", earthDoor));
  const saved = structuredClone(world.wilderness.active.vale);
  expect(saved.stops[0]).toMatchObject({ room: "wilderness-whispering-glade", monsterCleared: false });
  expect(cardActions(world, [entrance]).actions[0]).toMatchObject({ phase: "backtrack", target: entrance });
  world = step(world, action(world, "backtrack", entrance));
  expect(world.actors.vale.place).toBe(entrance);
  expect(decodeSave(encodeSave(world)).wilderness.active.vale).toEqual(saved);
  expect(action(world, "enter", earthDoor)).toBeDefined();
});

it("keeps a saved journey when another door opens until the traveler explicitly ends it", () => {
  let world = night(atDoor(4));
  world = step(world, action(world, "enter", earthDoor));
  world = step(world, action(world, "backtrack", entrance));
  const saved = structuredClone(world.wilderness.active.vale);
  world.actors.vale.place = FAR_BANK;
  world = decodeSave(encodeSave(world));
  expect(action(world, "enter-aether")).toBeUndefined();
  expect(action(world, "return-ferry")).toBeDefined();
  const close = cardActions(world, [AETHER_DOOR]).actions[0];
  expect(close).toMatchObject({ phase: "end-journey", label: "End the journey from Moonlit Trail" });
  expect(world.wilderness.active.vale).toEqual(saved);
  world = step(world, close);
  expect(world.actors.vale.place).toBe(FAR_BANK);
  expect(world.wilderness.active.vale).toBeUndefined();
  expect(play(world, close).ok).toBe(false);
  world = step(world, action(world, "enter-aether"));
  expect(world.wilderness.active.vale.from).toBe(FAR_BANK);
  world = step(world, action(world, "descend"));
  const savedShade = structuredClone(world.wilderness.active.vale);
  world.actors.vale.place = FAR_BANK;
  world = step(decodeSave(encodeSave(world)), action(world, "enter-aether"));
  expect(world.wilderness.active.vale).toEqual(savedShade);
  expect(world.actors.vale.place).toBe(savedShade.stops[savedShade.depth - 1].room);
  world.actors.vale.place = entrance;
  world.items["wilderness-earth-orb"].holder = entrance;
  expect(action(world, "enter", earthDoor)).toBeUndefined();
  expect(action(world, "end-journey", earthDoor)?.label).toBe("End the journey from The Far Bank");
  expect(legalActions(world, "vale").some(a => a.kind === "move" && a.target === earthDoor)).toBe(false);
});

it("can retrace the first dark stop to the entrance past its guard and retain the journey", () => {
  const start = atDoor(3);
  const world = night(step(start, action(start, "enter")));
  const journal = structuredClone(world.wilderness.active.vale);
  expect(journal.stops[0].monsterCleared).toBe(false);
  expect(cardActions(world, [entrance]).actions.some((a) => a.phase === "backtrack")).toBe(true);
  expect(action(world, "descend")).toBeUndefined();
  const outside = step(world, action(world, "backtrack", entrance));
  const saved = decodeSave(encodeSave(outside));
  expect(saved.actors.vale.place).toBe(entrance);
  expect(saved.wilderness.active.vale).toEqual(journal);
  expect(action(saved, "enter")).toBeUndefined();
});


const meadow = "wilderness-blossom-meadow", bridge = "wilderness-willowbrook-bridge";
const heather = "wilderness-heather-rise", tarn = "wilderness-mirror-tarn";
const stop = (room, cleared = true) => ({ room, kind: "item", monsterCleared: cleared });

function onTrail(stops, depth) {
  const world = night(atDoor(3));
  ensureWilderness(world).active.vale = {
    from: entrance, depth, stops: stops.map((layer, index) => ({ depth: index + 1, ...layer })),
  };
  world.actors.vale.place = stops[depth - 1].room;
  return decodeSave(encodeSave(world));
}

it("retraces a saved trail one stop at a time even when the forward clearing is lit", () => {
  const world = onTrail([stop(meadow), stop(heather), stop(bridge), stop(tarn, false)], 3);
  expect(cardActions(world, [heather]).actions[0].shown).toMatch(/Heather Rise.*Moonlit Trail/i);
  expect(lockCaption(world, tarn)).toBe("carry a lamp");
  expect(action(world, "descend", tarn)).toBeUndefined();
  expect(legalActions(world, "vale").some(a => a.kind === "move" && a.target === tarn)).toBe(false);
  const back = step(world, action(world, "backtrack", heather));
  expect(cardActions(back, [meadow]).actions[0].shown).toMatch(/Blossom Meadow.*Moonlit Trail/i);
  expect(action(back, "descend", bridge)).toBeUndefined();
  const farther = step(back, action(back, "backtrack", meadow));
  expect(step(farther, action(farther, "backtrack", entrance)).actors.vale.place).toBe(entrance);
});

it("spends the last charge on arrival and offers the lamp bearer only while their lamp works", () => {
  const glade = "wilderness-whispering-glade";
  const start = onTrail([stop(tarn), stop(meadow, false), stop(glade, false)], 1);
  Object.assign(start.items.lamp, { holder: "vale", fuelRooms: 1, fuel: 4, fuelPlace: tarn, fuelVisit: true });
  holdChoice(start, "vale", { item: "lamp", revision: start.revision });
  const spent = step(start, action(start, "descend", meadow));
  expect(spent.items.lamp).toMatchObject({ fuelRooms: 0, lit: false });
  expect(action(spent, "descend", glade)).toBeUndefined();
  expect(action(spent, "backtrack", tarn)).toBeDefined();
  spent.actors.moth.place = meadow;
  spent.actors.moth.trust.vale = 2;
  const invitation = () => cardActions(spent, ["moth", glade]).actions.find(a => a.phase === "descend");
  expect(invitation()).toBeUndefined();
  holdChoice(spent, "vale", { item: null, revision: spent.revision });
  Object.assign(spent.items.lamp, { holder: "moth", fuelRooms: 2, fuel: 8, fuelPlace: meadow, fuelVisit: true });
  holdChoice(spent, "moth", { item: "lamp", revision: spent.revision });
  expect(action(spent, "descend", glade)).toBeUndefined();
  expect(invitation()).toMatchObject({ kind: "accompany", target: "moth", destination: glade });
  const together = step(spent, invitation());
  expect([together.actors.vale.place, together.actors.moth.place]).toEqual([glade, glade]);
});

it("keeps an old trail with no reachable light behind it closed until daylight", () => {
  const world = onTrail([stop(meadow), stop(heather), stop(tarn, false)], 2);
  world.wilderness.active.vale.from = "greek-battlefield";
  const saved = decodeSave(encodeSave(world));
  expect(action(saved, "backtrack")).toBeUndefined();
  expect(action(saved, "descend")).toBeUndefined();
  expect(action(saved, "retreat")).toBeUndefined();
  expect(lockCaption(saved, tarn)).toBe("carry a lamp");
  saved.turn = saved.revision = 48;
  expect(action(saved, "descend", tarn)).toBeDefined();
});

it("keeps a lit clearing open from another lit clearing and closes a shortcut over dark stops", () => {
  const glade = "wilderness-whispering-glade";
  const world = onTrail([stop(meadow), stop(glade), stop(tarn, false)], 2);
  const atTarn = step(world, action(world, "descend", tarn));
  expect(atTarn.actors.vale.place).toBe(tarn);
  expect(action(atTarn, "retreat")).toBeUndefined();
  expect(lockCaption(atTarn, entrance)).toBe("carry a lamp");
  expect(lockCaption(atTarn, tarn)).toBeNull();
  expect(action(atTarn, "blaze-gate")).toBeUndefined();
});

it("can back out through a dark stop when a monster blocks the nearer forward light", () => {
  const guard = { room: bridge, kind: "monster", monster: "wilderness-briar-boar", monsterCleared: false };
  const world = onTrail([stop(meadow), stop(heather), guard, stop(tarn)], 3);
  expect(cardActions(world, [heather]).actions[0].shown).toMatch(/Heather Rise.*Moonlit Trail/i);
  expect(cardActions(world, [heather]).actions[0].shown).not.toMatch(/Mirror Tarn/);
  expect(lockCaption(world, tarn)).not.toBe("carry a lamp");
  const back = step(world, action(world, "backtrack", heather));
  expect(action(back, "descend", bridge)).toBeUndefined();
  const farther = step(back, action(back, "backtrack", meadow));
  expect(step(farther, action(farther, "backtrack", entrance)).actors.vale.place).toBe(entrance);
  const fight = step(world, action(world, "engage-monster"));
  expect(action(fight, "backtrack")).toBeUndefined();
});

it("draws no new loot when retreading a cleared room from an older expedition", () => {
  const world = onTrail([stop(tarn), stop(heather), stop(bridge)], 3);
  const back = step(world, action(world, "backtrack", heather));
  const prize = back.usedUp.find((id) => id.startsWith("wilderness-") && !back.wilderness.finds[3].includes(id));
  expect(prize).toBeDefined();
  back.turn = back.revision = 48;
  back.wilderness.finds[3].push(prize);
  const revisited = step(back, action(back, "descend", bridge));
  expect(revisited.wilderness.finds[3]).toContain(prize);
  expect(revisited.usedUp).toContain(prize);
});

it("allows an invited companion to carry the lamp into a dark first clearing", () => {
  const world = night(atDoor(3));
  world.actors.moth.place = entrance;
  world.actors.moth.trust.vale = 2;
  Object.assign(world.items.lamp, { holder: "moth", fuel: 12, fuelRooms: 3, fuelPlace: entrance, fuelVisit: true });
  holdChoice(world, "moth", { item: "lamp", revision: world.revision });
  const invite = cardActions(world, ["moth", earthDoor]).actions.find((a) => a.phase === "enter");
  expect(invite).toMatchObject({ kind: "accompany", target: "moth", destination: meadow });
  expect(lampInvitation(world, [invite], () => false)).toEqual(invite);
  const together = step(world, invite);
  expect([together.actors.vale.place, together.actors.moth.place]).toEqual([meadow, meadow]);
  expect(together.items.lamp.fuelRooms).toBe(2);
});

it("keeps the lost item available for rescue when the owner retraces a different stop", () => {
  const world = onTrail([stop(tarn), stop(heather), stop(bridge)], 3);
  const lost = "greek-wheat";
  world.items[lost].holder = bridge;
  world.wilderness.active.vale.lost = lost;
  const back = step(world, action(world, "backtrack", heather));
  expect(decodeSave(encodeSave(back)).wilderness.active.vale.lost).toBe(lost);
});
