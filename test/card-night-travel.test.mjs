import { describe, expect, it } from "vitest";
import { availableCards, cardActions, offerLamp, restPlays, shutBoxes, withCardLocks } from "../v2/card-game/cards.mjs";
import { inspectClosedCards, isLockedBox, lampInvitation, lockCaption } from "../v2/card-game/locked-box.mjs";
import { createWorld, exits, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { ajaxCamp } from "./helpers/greek-ajax.mjs";
import { ensureWilderness } from "../v2/card-game/world/wilderness.mjs";
import { nightTrailDarkness } from "../v2/card-game/world/trail-light.mjs";
import { packPlaces } from "../v2/card-game/pack-registry.mjs";
import { sceneLightTurn } from "../v2/card-game/daylight.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const town = "greek-corinth";
const road = "greek-road-isthmian-grove";
const local = "greek-troezen";
const context = { actor: "vale", claimed: ["vale"], present: ["vale"] };
function at(place, turn = DAYLIGHT_TURNS) {
  const world = createWorld({ packScopes: { "greek-drama": "full" } });
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = place;
  world.turn = world.revision = turn;
  return world;
}
function holdLamp(world, actor = "vale", rooms = 3) {
  Object.assign(world.items.lamp, {
    holder: actor, fuelRooms: rooms, fuel: rooms * 4,
    fuelPlace: world.actors[actor].place, fuelVisit: true,
  });
  holdChoice(world, actor, { item: "lamp", revision: world.revision });
}

describe("night travel by lamplight", () => {
  it("keeps the road visible at dusk and lets a traveler wait for dawn", () => {
    let world = at(town, DAYLIGHT_TURNS - 1);
    const step = legal(world, { kind: "move", target: road });
    world = act(world, "wait");
    expect(exits(world, town, "vale")).toContain(local);
    expect(exits(world, town, "vale")).not.toContain(road);
    expect(availableCards(world)).toContain(road);
    expect(cardActions(world, [road])).toMatchObject({ actions: [], hint: "carry a lamp" });
    expect(play(world, step, world.revision).ok).toBe(false);
    const shared = dispatchShared({ ...context, op: "play", world, action: step.key });
    expect(shared.ok).toBe(false);
    expect(shared.world.turn).toBe(world.turn);
    world = act(at(town, 2 * DAYLIGHT_TURNS - 1), "wait");
    expect(legal(world, { kind: "move", target: road })).toBeDefined();
    expect(isLockedBox(world, road)).toBe(false);
  });

  it("shows how to rest at Cithaeron without naming a dark trail or committing a play", () => {
    const here = "greek-cithaeron-shrine";
    const trail = "greek-cithaeron";
    let world = at(here);
    world.items.lamp.holder = "pond";
    const known = id => id === here;
    const inspect = () => inspectClosedCards(world, [trail], null, () => true, known);
    const preview = again => restPlays(world, cardActions(world, [here]).actions, again, [here])[0];
    const hint = "Carry a lamp. To rest, choose Wait on your place card, then pick it again for Sleep.";
    expect(inspect()).toEqual({ id: trail, text: hint, cards: [], status: "Locked" });
    expect(cardActions(world, [trail], known)).toEqual({ actions: [], hint });
    expect(lockCaption(world, trail, known)).toBe("carry a lamp");
    expect(preview(true).sleep).toBeFalsy();
    const wait = preview(false);
    expect(wait.kind).toBe("wait");
    expect(world.turn).toBe(DAYLIGHT_TURNS);
    world = act(world, { key: wait.key });
    expect(preview(false).sleep).toBeFalsy();
    expect(preview(true)).toMatchObject({ label: "Sleep", sleep: true });
    expect(world.turn).toBe(DAYLIGHT_TURNS + 1);
    world.turn = 2 * DAYLIGHT_TURNS - 1;
    expect(inspect().text).toBe("carry a lamp");
  });

  it("requires the light to travel with the party, with the flame uncovered", () => {
    const world = at(town);
    world.actors.moth.place = town;
    world.actors.moth.trust.vale = 2;
    world.items.lamp.holder = town;
    expect(exits(world, town, "vale")).not.toContain(road);
    holdLamp(world, "moth");
    expect(exits(world, town, "vale")).not.toContain(road);
    const ask = cardActions(world, ["moth", road]).actions[0];
    expect(isLockedBox(world, road)).toBe(true);
    expect(lampInvitation(world, [ask], () => false)).toEqual(ask);
    expect(lampInvitation(world, [ask], id => id === "moth")).toBeUndefined();
    expect(ask).toMatchObject({ kind: "accompany", target: "moth", destination: road });
    expect(legalActions(world).filter(a => a.kind === "accompany" && a.destination === road)
      .every(a => a.target === "moth")).toBe(true);
    const together = act(world, { key: ask.key });
    expect([together.actors.moth.place, together.actors.vale.place]).toEqual([road, road]);
    expect(together.items.lamp.fuelRooms).toBe(2);
    holdChoice(world, "moth", { item: null, revision: world.revision });
    expect(legalActions(world).some(a => a.key === ask.key)).toBe(false);
    holdLamp(world);
    world.items.cloth.holder = "lamp";
    expect(legalActions(world).some(a => a.kind === "move" && a.target === road)).toBe(false);
    world.items.cloth.holder = town;
    expect(exits(world, town, "vale")).toContain(road);
  });

  it("requires light in both directions on a blazed trail between ordinary places", () => {
    const world = at("forest-trail");
    const gate = { id: "trail-test", fromRoad: "forest-trail", toPlace: town };
    ensureWilderness(world).gates.push(gate);
    world.wilderness.knownGates.vale = [gate.id];
    for (const [from, to] of [[gate.fromRoad, town], [town, gate.fromRoad]]) {
      world.actors.vale.place = from;
      expect(exits(world, from, "vale")).not.toContain(to);
      expect(cardActions(world, [to])).toMatchObject({ actions: [], hint: "carry a lamp" });
    }
    world.turn = 2 * DAYLIGHT_TURNS;
    expect(exits(world, town, "vale")).toContain(gate.fromRoad);
  });

  it("offers a quiet raise at the dark pond and on the station’s locked return", () => {
    const seen = id => id === "lamp";
    let world = createWorld({ opening: true, seed: 17 });
    holdChoice(world, "vale", { item: null, revision: world.revision });
    expect(offerLamp(world, seen)).toBe(false);
    world = act(world, { kind: "move", target: "pond" });
    expect(nightTrailDarkness(world)).toBe(1);
    expect(offerLamp(world, seen)).toBe(true);
    expect(offerLamp(world, () => false)).toBe(false);
    const pond = reload(world);
    holdChoice(pond, "vale", { item: "lamp", revision: pond.revision });
    expect(pond.turn).toBe(world.turn);
    expect(nightTrailDarkness(pond)).toBeLessThan(1);
    expect(offerLamp(pond, seen)).toBe(false);
    world = reload(act(world, { kind: "move", target: "station" }));
    expect(offerLamp(world, seen)).toBe(true);
    expect(lockCaption(world, "pond", seen)).toBe("Raise the Lamp");
    expect(cardActions(world, ["pond"], seen).hint).toBe("Raise the Lamp");
    expect(lockCaption(world, "pond", () => false)).toBe("carry a lamp");
    const turn = world.turn;
    holdChoice(world, "vale", { item: "lamp", revision: world.revision });
    expect(world.turn).toBe(turn);
    expect(isLockedBox(world, "pond")).toBe(false);
    expect(offerLamp(world, seen)).toBe(false);
    expect(exits(world, "station", "vale")).toContain("pond");
  });

  it("never suggests raising a depleted, covered or borrowed-away lamp", () => {
    const world = at(town);
    holdLamp(world);
    holdChoice(world, "vale", { item: null, revision: world.revision });
    expect(offerLamp(world, () => true)).toBe(true);
    world.items.cloth.holder = "lamp";
    expect(offerLamp(world, () => true)).toBe(false);
    world.items.cloth.holder = town;
    world.items.lamp.fuelRooms = 0;
    expect(offerLamp(world, () => true)).toBe(false);
    world.items.lamp.fuelRooms = 3;
    world.items.lamp.holder = "moth";
    expect(offerLamp(world, () => true)).toBe(false);
  });

  it("lets a stranded traveler borrow Pip’s lamp at the Station and walk back to the Pond", () => {
    let world = createWorld({ opening: true, seed: 23 });
    holdChoice(world, "vale", { item: null, revision: world.revision });
    world = act(world, { kind: "move", target: "pond" });
    holdChoice(world, "vale", { item: "lamp", revision: world.revision });
    world = act(world, { kind: "give", item: "lamp", target: "moth" });
    world = act(world, { kind: "move", target: "station" });
    expect(exits(world, "station", "vale")).not.toContain("pond");
    expect(cardActions(world, ["pond"]).hint).toBe("carry a lamp");
    expect(inspectClosedCards(world, ["pond"], null, () => true, () => false)).toEqual({
      id: "pond", text: "carry a lamp", cards: [], status: "Locked",
    });
    world = act(world, { kind: "talk", target: "keeper" });
    expect(world.actors.moth.place).toBe("station");
    expect(world.items.lamp).toMatchObject({ holder: "moth", lit: false });
    world = act(reload(world), { kind: "ask", item: "lamp", target: "moth" });
    expect(world.pondLampLoan.borrower).toBe("vale");
    holdChoice(world, "vale", { item: "lamp", revision: world.revision });
    world = act(world, { kind: "move", target: "pond" });
    expect(world.items.lamp).toMatchObject({ holder: "vale", lit: true });
  });

  it("lets Vale walk out of the unlit grave through the battlefield to the city gate", () => {
    const world = at("greek-polynices-hollow");
    const field = "greek-battlefield", gate = "greek-gate";
    expect(exits(world, world.actors.vale.place, "vale")).toEqual([field]);
    const outside = act(world, { kind: "move", target: field });
    expect(exits(reload(outside), field, "vale")).toContain(gate);
    expect(exits(outside, field, "vale")).not.toContain("greek-cithaeron");
    expect(act(outside, { kind: "move", target: gate }).actors.vale.place).toBe(gate);
  });

  it("names the next step and the reachable light on the doused trip home", () => {
    const hollow = "greek-polynices-hollow", field = "greek-battlefield", gate = "greek-gate";
    let world = act(at(field, 36), { kind: "talk", target: "greek-polynices-shade" });
    holdLamp(world);
    world = act(world, { kind: "move", target: hollow });
    holdChoice(world, "vale", { item: null, revision: world.revision });
    expect(cardActions(world, [field]).actions[0].shown).toMatch(/through the Exposed Battlefield.*torches at the Theban gate/i);
    const blocked = { ...world, standoffs: [{ location: field }] };
    expect(exits(blocked, hollow, "vale")).not.toContain(field);
    const returned = reload(act(world, { kind: "move", target: field }));
    expect(cardActions(returned, [hollow])).toMatchObject({ actions: [], hint: "carry a lamp" });
    expect(cardActions(returned, [gate]).actions[0].shown).toMatch(/torches at the Theban gate/i);
    holdLamp(returned, "vale", 2);
    expect(cardActions(returned, [hollow]).actions[0]).toMatchObject({ kind: "move", target: hollow });
    expect(cardActions(returned, [hollow]).actions[0].shown).toBeUndefined();
    expect(cardActions(at("pond"), ["station"]).actions[0].shown).toMatch(/Station lamps/);
  });

  it("keeps an untraveled grave locked when its lamp is visible from the field", () => {
    const world = at("greek-battlefield", 36);
    const grave = "greek-polynices-hollow", gate = "greek-gate";
    Object.assign(world.items.lamp, { holder: grave, lit: true, fuelRooms: 2, fuel: 8 });
    expect(cardActions(world, [gate]).actions[0].shown).toMatch(/torches at the Theban gate/i);
    expect(lockCaption(world, grave)).not.toBe("carry a lamp");
    expect(cardActions(world, [grave]).actions).toEqual([]);
    world.packs["greek-drama"].flags["greek-polynices-heard"] = true;
    expect(cardActions(world, [gate]).actions[0].shown).toMatch(/torches at the Theban gate/i);
    expect(cardActions(world, [grave])).toEqual({ actions: [], hint: "carry a lamp" });
    world.items.cloth.holder = "lamp";
    expect(cardActions(world, [grave])).toEqual({ actions: [], hint: "carry a lamp" });
  });

  it("shares the available cards only within a redraw and keeps each caller’s order independent", () => {
    const world = at(town);
    const read = () => withCardLocks(world, () => {
      const hand = availableCards(world);
      hand.length = 0;
      return availableCards(world);
    });
    expect(read()).toContain(town);
    world.actors.vale.place = road;
    expect(read()).toEqual(availableCards(world));
    expect(read()).toContain(road);
  });

  it("redraws the lock when the lamp is raised, stowed, or dawn arrives in the same room", () => {
    const world = at(town);
    const redraw = () => withCardLocks(world, () => [
      lockCaption(world, road), shutBoxes(world).some(box => box.kind === "lamp" && box.id === road),
    ]);
    expect(redraw()).toEqual(["carry a lamp", true]);
    holdLamp(world);
    expect(redraw()).toEqual([null, false]);
    holdChoice(world, "vale", { item: null, revision: world.revision });
    expect(redraw()).toEqual(["carry a lamp", true]);
    world.turn = 2 * DAYLIGHT_TURNS;
    expect(redraw()).toEqual([null, false]);
  });

  it("lets spare oil extend a journey when the lamp would go out", () => {
    let world = at(town);
    world.items.oil.holder = "vale";
    holdLamp(world, "vale", 1);
    world = act(world, { kind: "move", target: road });
    expect(world.items.lamp).toMatchObject({ fuelRooms: 3, lit: true });
    expect(world.items.oil.holder).toBe("station");
    expect(nightTrailDarkness(world)).toBeLessThan(1);
    expect(legal(world, { kind: "move", target: "greek-colonus" })).toBeDefined();
  });

  it("keeps an unlit shore visible from the ship until a traveler raises a lamp", () => {
    const ship = "greek-scylla", shore = "greek-lemnos";
    const world = at(ship);
    Object.assign(world.transports[ship], { phase: "docked", dock: shore });
    expect(availableCards(world)).toContain(shore);
    expect(legalActions(world).some(a => a.kind === "move" && a.target === shore)).toBe(false);
    holdLamp(world);
    expect(legal(world, { kind: "move", target: shore })).toBeDefined();
  });

  it("uses the Scylla’s berth light at Ajax’s Landing while the ship is there", () => {
    const landing = "greek-ajax-landing";
    const world = ajaxCamp();
    world.actors.vale.place = landing;
    while (world.turn % (2 * DAYLIGHT_TURNS) < DAYLIGHT_TURNS) world.turn += 1;
    world.revision = Math.max(world.turn, world.revision);
    const ship = world.transports["greek-scylla"];
    Object.assign(ship, { phase: "docked", dock: landing });
    holdLamp(world);
    expect(world.items.lamp.lit).toBe(false);
    expect(nightTrailDarkness(world)).toBe(0);
    ship.dock = "greek-pagasae";
    holdLamp(world);
    expect(world.items.lamp.lit).toBe(true);
    expect(nightTrailDarkness(world)).toBeGreaterThan(0);
  });

  it("keeps the Solar Temple at noon all night and preserves the traveler's oil", () => {
    const solar = Object.keys(packPlaces).filter(id => packPlaces[id].packId === "solar-temple");
    expect(solar).toHaveLength(5);
    const world = at(town, 36);
    holdLamp(world);
    const fuel = world.items.lamp.fuelRooms;
    for (const place of solar) {
      world.actors.vale.place = place;
      holdChoice(world, "vale", { item: "lamp", revision: world.revision });
      expect(world.items.lamp).toMatchObject({ fuelRooms: fuel, lit: false });
      expect(sceneLightTurn(place, 36)).toBe(12);
      expect(nightTrailDarkness(world)).toBe(0);
    }
    expect(sceneLightTurn("greek-battlefield", 36)).toBe(36);
  });

  it("spends the last room of fuel on arrival and rechecks light for the next leg", () => {
    const world = at(town);
    holdLamp(world, "vale", 1);
    const step = legal(world, { kind: "move", target: road });
    const shared = dispatchShared({ ...context, op: "play", world, action: step.key });
    expect(shared.ok).toBe(true);
    const arrived = reload(act(world, { kind: "move", target: road }));
    expect(arrived.actors.vale.place).toBe(road);
    expect(arrived.items.lamp).toMatchObject({ fuelRooms: 0, lit: false });
    expect(shared.world.items.lamp).toEqual(arrived.items.lamp);
    expect(exits(arrived, road, "vale")).toEqual([town]);
    const returned = act(arrived, { kind: "move", target: town });
    expect(returned.actors.vale.place).toBe(town);
    expect(legalActions(arrived).some(a => a.kind === "wait")).toBe(true);
  });
});
