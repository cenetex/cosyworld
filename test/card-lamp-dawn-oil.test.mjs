import { describe, expect, it } from "vitest";
import { availableCards, sealedReason } from "../v2/card-game/cards.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { giveUpForGood } from "../v2/card-game/world/for-good.mjs";
import { createWorld, decodeSave, encodeSave, holdChoice, shutBoxesAt, validateWorld } from "../v2/card-game/world.mjs";
import { act, legal, reload } from "./helpers/play.mjs";

const dawn = DAYLIGHT_TURNS * 2;
const place = "greek-battlefield";
const sanctuary = "greek-sanctuary";
const plainWait = a => a.kind === "wait" && !a.sleep && !a.guards;
const arrivals = world => world.log.filter(e => e.itemId === "oil" && e.text.includes("At dawn"));

function beforeDawn(holder = "vale", rooms = 0, at = place) {
  const world = createWorld({ seed: 23, packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = dawn - 1;
  world.actors.vale.place = at;
  world.actors.vale.heldItem = null;
  world.items.oil.holder = "station";
  Object.assign(world.items.lamp, { holder, fuel: rooms * 4, fuelRooms: rooms, fuelPlace: at, fuelVisit: true, lit: false });
  return world;
}
const restUntilDawn = world => {
  world.turn = world.revision = dawn - 3;
  world = act(world, plainWait);
  while (world.turn < dawn) world = act(world, a => a.sleep);
  return world;
};
const asleepIn = (world, id, at) => {
  world.actors[id].place = at;
  world.actors[id].sleeping = { since: world.turn - 1, place: at, present: [id] };
};

describe("the Oil flask at dawn", () => {
  it("leaves one flask to take beside the Lamp after a rest at a sanctuary, with an ordinary refill after pickup", () => {
    let world = restUntilDawn(beforeDawn("vale", 0, sanctuary));
    expect(world.turn).toBeGreaterThanOrEqual(dawn);
    expect(world.items.oil.holder).toBe(sanctuary);
    expect(world.items.lamp.fuelRooms).toBe(0);
    expect(availableCards(world)).toContain("oil");
    expect(arrivals(world)).toMatchObject([{ actorId: null, locationId: sanctuary, kind: "narration" }]);
    world = act(reload(world), { kind: "take", item: "oil" });
    expect(world.items.lamp.fuelRooms).toBe(3);
    expect(world.items.oil.holder).toBe("station");
    expect(world.log.filter(e => e.verb === "refuel")).toHaveLength(1);
  });

  it("brings the flask after a sanctuary rest even while the Lamp still has oil", () => {
    const world = restUntilDawn(beforeDawn("vale", 2, sanctuary));
    expect(world.items.lamp.fuelRooms).toBe(2);
    expect(world.items.oil.holder).toBe(sanctuary);
    expect(arrivals(world)).toHaveLength(1);
  });

  it("brings the flask after a rest at the Empty station or the Eleusinian Sanctuary", () => {
    const station = beforeDawn("vale", 0, "station");
    station.items.oil.holder = "keeper";
    expect(restUntilDawn(station).items.oil.holder).toBe("station");
    const eleusis = restUntilDawn(beforeDawn("vale", 0, "greek-eleusis"));
    expect(eleusis.items.oil.holder).toBe("greek-eleusis");
    expect(arrivals(eleusis)).toMatchObject([{ locationId: "greek-eleusis" }]);
  });

  it("brings the flask when the Lamp spends the night at a sanctuary, with no one asleep", () => {
    const held = act(beforeDawn("vale", 0, sanctuary), plainWait);
    expect(held.turn).toBe(dawn);
    expect(held.actors.vale.sleeping).toBeFalsy();
    expect(held.items.oil.holder).toBe(sanctuary);
    const left = beforeDawn(sanctuary, 0, sanctuary);
    left.actors.vale.place = place;
    const lying = act(left, plainWait);
    expect(lying.items.oil.holder).toBe(sanctuary);
    expect(arrivals(lying)).toMatchObject([{ locationId: sanctuary }]);
  });

  it("keeps the flask in a plain locked box beside a Lamp at a sanctuary until dawn", () => {
    const night = beforeDawn("vale", 0, sanctuary);
    expect(shutBoxesAt(night, sanctuary, "vale").find(box => box.id === "oil")).toMatchObject({ kind: "dawn", open: false });
    expect(availableCards(night)).toContain("oil");
    expect(sealedReason(night, "oil")).toBe("A locked box.");
    expect(shutBoxesAt(beforeDawn(), place, "vale").some(box => box.id === "oil")).toBe(false);
    const day = act(night, plainWait);
    expect(day.items.oil.holder).toBe(sanctuary);
    expect(shutBoxesAt(day, sanctuary, "vale").some(box => box.id === "oil")).toBe(false);
    expect(sealedReason(day, "oil")).toBe(null);
  });

  it("leaves the flask at home after a night away from any sanctuary", () => {
    const waited = act(beforeDawn(), plainWait);
    expect(waited.turn).toBe(dawn);
    expect(waited.items.oil.holder).toBe("station");
    const slept = restUntilDawn(beforeDawn());
    expect(slept.turn).toBeGreaterThanOrEqual(dawn);
    expect(slept.items.oil.holder).toBe("station");
    expect([...arrivals(waited), ...arrivals(slept)]).toEqual([]);
  });

  it("finds a grounded lamp only where its traveler rests", () => {
    const away = beforeDawn(place);
    away.actors.vale.place = "attic";
    expect(restUntilDawn(away).items.oil.holder).toBe("station");
    let world = beforeDawn("attic", 0, "attic");
    world.turn = world.revision = dawn - 3;
    world = act(world, plainWait);
    expect(world.items.oil.holder).toBe("station");
    world = act(world, a => a.sleep);
    expect(world.turn).toBeGreaterThanOrEqual(dawn);
    expect(world.items.oil.holder).toBe("attic");
    expect(arrivals(world)).toMatchObject([{ turn: dawn, locationId: "attic" }]);
  });

  it("finds a remote bearer's lamp at a sanctuary in a shared world and on replay", () => {
    const first = dispatchShared({ op: "create", save: encodeSave(beforeDawn()) }).world;
    first.items.lamp.holder = "mara";
    asleepIn(first, "mara", sanctuary);
    const players = { actor: "vale", claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const run = (world) => dispatchShared({ ...players, op: "play", world, action: legal(world, plainWait).key });
    const result = run(first);
    expect(result.ok, result.error).toBe(true);
    expect(result.world.items.oil.holder).toBe(sanctuary);
    expect(run(JSON.parse(JSON.stringify(first))).world).toEqual(result.world);
    expect(arrivals(result.world)).toHaveLength(1);
  });

  it("keeps a flask its traveler already carries", () => {
    const world = beforeDawn("vale", 2, sanctuary);
    world.items.oil.holder = "vale";
    const next = restUntilDawn(world);
    expect(next.items.oil.holder).toBe("vale");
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
    const old = beforeDawn("vale", 0, sanctuary);
    for (const key of ["fuelRooms", "fuelVisit", "fuelPlace"]) delete old.items.lamp[key];
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.items.oil.holder).toBe("station");
    expect(restUntilDawn(loaded).items.oil.holder).toBe(sanctuary);
  });

  it("settles the hand and the dispute when the old holder was defending the flask", () => {
    const world = beforeDawn("attic");
    world.actors.vale.place = world.actors.keeper.place = "station";
    asleepIn(world, "moth", "attic");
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
    const world = beforeDawn("vale", 0, sanctuary);
    world.items.oil.holder = "behind-station";
    expect(giveUpForGood(world, "lamp")).toBe(true);
    validateWorld(world);
    const next = restUntilDawn(world);
    expect(next.items.oil.holder).toBe("behind-station");
    expect(arrivals(next)).toEqual([]);
  });
});
