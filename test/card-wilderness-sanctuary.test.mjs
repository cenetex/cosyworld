import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { placeLightSource, pathIsLit } from "../v2/card-game/world/trail-light.mjs";
import { expeditionLightRoutes, wildernessScenery } from "../v2/card-game/world/wilderness.mjs";
import { isWildSanctuary, placeSanctuaries, restPlace } from "../v2/card-game/world/wild-sanctuaries.mjs";

const entrance = "forest-trail";
const fern = "wilderness-ferns-hollow";
const rooms = ["wilderness-willowbrook-bridge", "wilderness-blossom-meadow", fern, "wilderness-heather-rise"];

function onTrail(depth) {
  const world = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = 30;
  world.items.lamp.holder = "station";
  world.wilderness = {
    finds: { 1: [], 2: [], 3: [] }, active: {}, gates: [], knownGates: {}, listenerItems: [],
  };
  world.wilderness.active.vale = {
    from: entrance,
    depth,
    stops: rooms.map((room, i) => ({
      depth: i + 1, room, monsterCleared: i < depth - 1,
      kind: i === 2 ? "sanctuary" : i === 3 ? "exit" : "item",
    })),
  };
  world.actors.vale.place = rooms[depth - 1];
  world.wilderness.active.vale.stops[depth - 1].monsterCleared = true;
  return world;
}
const expedition = (world, phase, target) => legalActions(world, "vale").find((a) =>
  a.kind === "expedition" && a.phase === phase && (!target || a.target === target));
function step(world, choice) {
  expect(choice).toBeTruthy();
  const result = play(world, choice, world.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

describe("wilderness sanctuaries", () => {
  it("are three dark rooms of the Deep Wilderness", () => {
    expect(["wilderness-ferns-hollow", "wilderness-sunken-archway", "wilderness-snow-brook"].every(isWildSanctuary)).toBe(true);
    expect(isWildSanctuary("wilderness-mossy-crossroads")).toBe(false);
    expect(isWildSanctuary("attic")).toBe(false);
  });

  it("never come in the first two rooms of a journey", () => {
    expect(placeSanctuaries([fern, "a", "b", "c"])).toEqual(["a", "b", fern, "c"]);
    expect(placeSanctuaries(["a", fern, "wilderness-snow-brook", "b", "c"]))
      .toEqual(["a", "b", fern, "wilderness-snow-brook", "c"]);
    expect(placeSanctuaries(["a", "b", "c", fern])).toEqual(["a", "b", "c", fern]);
  });

  it("stay unlit at night until a traveller finds one, then burn for the world", () => {
    let world = onTrail(2);
    Object.assign(world.items.lamp, { holder: "vale", lit: true });
    world.actors.vale.heldItem = "lamp";
    expect(placeLightSource(world, fern)).toBeNull();
    expect(pathIsLit(world, fern)).toBe(false);
    world = step(world, expedition(world, "descend", fern));
    expect(world.items.lamp.fuelRooms).toBe(3);
    expect(world.actors.vale.place).toBe(fern);
    expect(world.wilderness.foundSanctuaries).toEqual([fern]);
    expect(world.log.find((e) => e.actorId === "vale" && e.text.includes("Fern's Hollow")).text).toContain("A sanctuary light burns here.");
    expect(wildernessScenery(world, fern, "vale")).toContain("Depth 3 sanctuary — a safe place to rest.");
    expect(placeLightSource(world, fern)).toMatchObject({ bearing: "the shrine light in Fern's Hollow" });
    expect(pathIsLit(world, fern)).toBe(true);
    expect(decodeSave(encodeSave(world)).wilderness.foundSanctuaries).toEqual([fern]);
  });

  it("is a light to walk back to from the dark room beyond it", () => {
    const lost = onTrail(4);
    expect(expeditionLightRoutes(lost, "vale").flatMap((route) => route.lights)).not.toContain(fern);
    const found = onTrail(4);
    found.wilderness.foundSanctuaries = [fern];
    expect(expeditionLightRoutes(found, "vale")).toEqual([{ step: fern, lights: [fern] }]);
    const back = step(found, expedition(found, "backtrack", fern));
    expect(back.actors.vale.place).toBe(fern);
  });

  it("brings the Oil flask at dawn to a Lamp that rested in a found sanctuary", () => {
    const dawn = DAYLIGHT_TURNS * 2;
    const restUntilDawn = (depth) => {
      let world = onTrail(depth);
      const here = rooms[depth - 1];
      world.wilderness.foundSanctuaries = [fern];
      Object.assign(world.items.lamp, { holder: here, fuel: 0, fuelRooms: 0, fuelPlace: here, fuelVisit: true, lit: false });
      world.items.oil.holder = "station";
      world.turn = world.revision = dawn - 3;
      world = step(world, legalActions(world, "vale").find((a) => a.kind === "wait" && !a.sleep && !a.guards));
      // Away from a found sanctuary the dark may draw a beast that wakes the sleeper.
      const rest = () => legalActions(world, "vale").find((a) => a.sleep) ??
        legalActions(world, "vale").find((a) => a.kind === "wait" && !a.guards);
      while (world.turn < dawn) world = step(world, rest());
      return world;
    };
    expect(restUntilDawn(3).items.oil.holder).toBe(fern);
    expect(restUntilDawn(4).items.oil.holder).toBe("station");
  });

  it("brings the flask at dawn to a Lamp kept overnight in a found shrine, with no one asleep", () => {
    const dawn = DAYLIGHT_TURNS * 2;
    const nightAt = (found) => {
      let world = onTrail(3);
      world.wilderness.foundSanctuaries = found;
      Object.assign(world.items.lamp, { holder: fern, fuel: 0, fuelRooms: 0, fuelPlace: fern, fuelVisit: true, lit: false });
      world.items.oil.holder = "station";
      world.turn = world.revision = dawn - 1;
      return step(world, legalActions(world, "vale").find((a) => a.kind === "wait" && !a.sleep && !a.guards));
    };
    expect(nightAt([fern]).items.oil.holder).toBe(fern);
    expect(nightAt([]).items.oil.holder).toBe("station");
  });
  it("rejects a found list naming anything but a wilderness sanctuary", () => {
    const world = onTrail(2);
    world.wilderness.foundSanctuaries = ["wilderness-mossy-crossroads"];
    expect(() => validateWorld(world)).toThrow();
  });
  it("marks a place as a rest only at a sanctuary, the avatar's home or a found shrine", () => {
    const world = onTrail(3);
    expect(restPlace(world, "vale", "attic")).toBe(true);
    expect(restPlace(world, "vale", "forest-cottage")).toBe(true);
    expect(restPlace(world, "vale", "behind-station")).toBe(false);
    expect(restPlace(world, "vale", fern)).toBe(false);
    world.wilderness.foundSanctuaries = [fern];
    expect(restPlace(world, "vale", fern)).toBe(true);
  });
});
