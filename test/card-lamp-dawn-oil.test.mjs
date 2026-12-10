import { describe, expect, it } from "vitest";
import { availableCards } from "../v2/card-game/cards.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { giveUpForGood } from "../v2/card-game/world/for-good.mjs";
import { createWorld, decodeSave, encodeSave, holdChoice, validateWorld } from "../v2/card-game/world.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const dawn = DAYLIGHT_TURNS * 2;
const place = "greek-battlefield";
const plainWait = a => a.kind === "wait" && !a.sleep && !a.guards;
const arrivals = world => world.log.filter(e => e.itemId === "oil" && e.text.includes("At dawn"));

function beforeDawn(holder = "vale", rooms = 0) {
  const world = createWorld({ seed: 23, packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = dawn - 1;
  world.actors.vale.place = place;
  world.actors.vale.heldItem = null;
  world.items.oil.holder = "station";
  Object.assign(world.items.lamp, { holder, fuel: rooms * 4, fuelRooms: rooms, fuelPlace: place, fuelVisit: true, lit: false });
  return world;
}

describe("the Oil flask at dawn", () => {
  it("leaves one flask to take beside an empty lamp, with an ordinary refill after pickup", () => {
    let world = act(beforeDawn(), plainWait);
    expect(world.turn).toBe(dawn);
    expect(world.items.oil.holder).toBe(place);
    expect(world.items.lamp.fuelRooms).toBe(0);
    expect(availableCards(world)).toContain("oil");
    expect(arrivals(world)).toMatchObject([{ actorId: null, locationId: place, kind: "narration" }]);
    world = act(reload(world), { kind: "take", item: "oil" });
    expect(world.items.lamp.fuelRooms).toBe(3);
    expect(world.items.oil.holder).toBe("station");
    expect(world.log.filter(e => e.verb === "refuel")).toHaveLength(1);
  });

  it("finds a grounded lamp while its traveler sleeps through dawn", () => {
    let world = beforeDawn(place);
    world.actors.vale.place = "attic";
    world.turn = world.revision = dawn - 3;
    world = act(world, plainWait);
    expect(world.items.oil.holder).toBe("station");
    world = act(world, a => a.sleep);
    expect(world.turn).toBeGreaterThanOrEqual(dawn);
    expect(world.items.oil.holder).toBe(place);
    expect(arrivals(world)).toMatchObject([{ turn: dawn, locationId: place }]);
  });

  it("finds a remote bearer's lamp on deck in a shared world and on replay", () => {
    const first = dispatchShared({ op: "create", save: encodeSave(beforeDawn()) }).world;
    first.items.lamp.holder = "mara";
    first.actors.mara.place = "greek-scylla";
    const players = { actor: "vale", claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const run = (world) => dispatchShared({ ...players, op: "play", world, action: legal(world, plainWait).key });
    const result = run(first);
    expect(result.ok, result.error).toBe(true);
    expect(result.world.items.oil.holder).toBe("greek-scylla");
    expect(run(JSON.parse(JSON.stringify(first))).world).toEqual(result.world);
    expect(arrivals(result.world)).toHaveLength(1);
  });

  it("keeps fueled, stowed and covered lamps from calling the flask", () => {
    const world = beforeDawn("vale", 2);
    world.actors.vale.place = "station";
    world.items.cloth.holder = "lamp";
    world.items.oil.holder = "attic";
    const next = act(world, plainWait);
    expect(next.items.lamp.fuelRooms).toBe(2);
    expect(next.items.oil.holder).toBe("attic");
    expect(arrivals(next)).toEqual([]);
  });

  it.each(["oil", "greek-oil-flask"])("lets carried %s refill first at dawn", fuel => {
    const world = beforeDawn();
    world.usedUp = world.usedUp.filter(id => id !== fuel);
    world.items[fuel].holder = "vale";
    const olive = structuredClone(world.items["greek-oil-flask"]);
    const next = act(world, plainWait);
    expect(next.items.lamp.fuelRooms).toBe(3);
    expect(next.items.oil.holder).toBe("station");
    expect(next.log.filter(e => e.verb === "refuel")).toMatchObject([{ itemId: fuel }]);
    if (fuel === "oil") expect(next.items["greek-oil-flask"]).toEqual(olive);
    expect(arrivals(next)).toEqual([]);
  });

  it("keeps a same-turn load or hand choice from moving the flask", () => {
    const world = beforeDawn();
    world.turn = world.revision = dawn;
    const loaded = reload(world);
    holdChoice(loaded, "vale", { item: "lamp", revision: loaded.revision });
    expect(loaded.items.oil.holder).toBe("station");
    expect(arrivals(act(loaded, plainWait))).toEqual([]);
  });

  it("brings oil on the next dawn after importing an old dry fuel gauge", () => {
    const old = beforeDawn();
    for (const key of ["fuelRooms", "fuelVisit", "fuelPlace"]) delete old.items.lamp[key];
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.items.oil.holder).toBe("station");
    expect(act(loaded, plainWait).items.oil.holder).toBe(place);
  });

  it("settles the hand and the dispute when the old holder was defending the flask", () => {
    const world = beforeDawn("attic");
    world.actors.vale.place = world.actors.keeper.place = "station";
    world.items.oil.holder = "keeper";
    world.actors.keeper.heldItem = "oil";
    const fighters = value => ({ vale: value, keeper: value });
    world.standoffs = [{
      challenger: "vale", defender: "keeper", location: "station", item: "oil",
      opened: world.turn - 1, answered: true, resolve: fighters(4),
      guarding: fighters(false), struck: fighters(true), steppedBack: fighters(false),
    }];
    const next = act(world, plainWait);
    expect(next.items.oil.holder).toBe("attic");
    expect(next.actors.keeper.heldItem).not.toBe("oil");
    expect(next.standoffs.some(fight => fight.item === "oil")).toBe(false);
    expect(reload(next)).toEqual(next);
  });

  it("leaves the flask alone when the lamp is out of play", () => {
    const world = beforeDawn();
    world.items.oil.holder = "behind-station";
    expect(giveUpForGood(world, "lamp")).toBe(true);
    validateWorld(world);
    const next = act(world, plainWait);
    expect(next.items.oil.holder).toBe("behind-station");
    expect(arrivals(next)).toEqual([]);
  });
});
