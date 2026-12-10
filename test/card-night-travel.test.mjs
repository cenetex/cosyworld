import { describe, expect, it } from "vitest";
import { availableCards, cardActions } from "../v2/card-game/cards.mjs";
import { createWorld, exits, holdChoice, legalActions, play } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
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
