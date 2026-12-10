import { describe, expect, it } from "vitest";
import { availableCards, cardActions } from "../v2/card-game/cards.mjs";
import { createWorld, exits, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { currentExpeditionLayer, activeExpedition, ensureWilderness } from "../v2/card-game/world/wilderness.mjs";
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
    expect(cardActions(world, [road])).toMatchObject({ actions: [], hint: /lamp.*dawn/i });
    expect(play(world, step, world.revision).ok).toBe(false);
    const shared = dispatchShared({ ...context, op: "play", world, action: step.key });
    expect(shared.ok).toBe(false);
    expect(shared.world.turn).toBe(world.turn);
    world = act(at(town, 2 * DAYLIGHT_TURNS - 1), "wait");
    expect(legal(world, { kind: "move", target: road })).toBeDefined();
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

  it("requires light to enter and travel between clearings, with local actions available", () => {
    const trail = "forest-trail";
    const world = at(trail);
    const orb = "wilderness-earth-orb";
    world.usedUp = world.usedUp.filter((id) => id !== orb);
    world.items[orb].holder = trail;
    const phase = (s, name) => legalActions(s).filter(a => a.phase === name);
    expect(phase(world, "enter")).toHaveLength(0);
    world.actors.moth.place = trail;
    world.actors.moth.trust.vale = 2;
    holdLamp(world, "moth");
    const entry = legal(world, { kind: "accompany", phase: "enter", target: "moth" });
    const inside = act(world, { key: entry.key });
    const layer = currentExpeditionLayer(inside, "vale");
    expect(inside.actors.moth.place).toBe(layer.room);
    expect(phase(inside, "engage-monster")).not.toHaveLength(0);
    layer.monsterCleared = true;
    const next = activeExpedition(inside, "vale").stops[1].room;
    expect(phase(inside, "descend").map(a => a.kind)).toEqual(["accompany"]);
    holdChoice(inside, "moth", { item: null, revision: inside.revision });
    expect(phase(inside, "descend")).toHaveLength(0);
    expect(cardActions(inside, [next])).toMatchObject({ actions: [], hint: /lamp.*dawn/i });
    expect(legal(inside, "wait")).toBeDefined();
    holdLamp(inside);
    expect(act(inside, { kind: "expedition", phase: "descend" }).actors.vale.place).toBe(next);
  });

  it("requires light in both directions on a blazed trail between ordinary places", () => {
    const world = at("forest-trail");
    const gate = { id: "trail-test", fromRoad: "forest-trail", toPlace: town };
    ensureWilderness(world).gates.push(gate);
    world.wilderness.knownGates.vale = [gate.id];
    for (const [from, to] of [[gate.fromRoad, town], [town, gate.fromRoad]]) {
      world.actors.vale.place = from;
      expect(exits(world, from, "vale")).not.toContain(to);
      expect(cardActions(world, [to])).toMatchObject({ actions: [], hint: /lamp.*dawn/i });
    }
    world.turn = 2 * DAYLIGHT_TURNS;
    expect(exits(world, town, "vale")).toContain(gate.fromRoad);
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
    expect(exits(arrived, road, "vale")).toEqual([]);
    expect(legalActions(arrived).some(a => a.kind === "wait")).toBe(true);
  });
});
