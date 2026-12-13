import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS, isNight } from "../v2/card-game/level-tiers.mjs";
import { createWorld, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { pathIsLit } from "../v2/card-game/world/trail-light.mjs";
import { DEPTH_MONSTERS, darkSleepAmbush } from "../v2/card-game/world/wilderness.mjs";

const entrance = "forest-trail";
const fern = "wilderness-ferns-hollow";
const rooms = ["wilderness-willowbrook-bridge", "wilderness-blossom-meadow", fern, "wilderness-heather-rise"];
const night = DAYLIGHT_TURNS * 3;

function asleepAt(depth, turn = night) {
  const world = createWorld({ seed: 7, packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = turn;
  world.items.lamp.holder = "station";
  world.items.lamp.lit = false;
  world.wilderness = {
    finds: { 1: [], 2: [], 3: [] }, active: {}, gates: [], knownGates: {}, listenerItems: [],
  };
  world.wilderness.active.vale = {
    from: entrance,
    depth,
    stops: rooms.map((room, i) => ({
      depth: i + 1, room, monsterCleared: i < depth,
      kind: i === 2 ? "sanctuary" : i === 3 ? "exit" : "item",
    })),
  };
  const here = rooms[depth - 1];
  world.actors.vale.place = here;
  world.actors.vale.sleeping = { since: turn, place: here, present: ["vale"] };
  return world;
}
// Calls the ambush once a turn, as each round does, until it strikes.
function sleepThrough(world, turns) {
  for (let i = 0; i < turns; i++) {
    const lines = darkSleepAmbush(world);
    if (lines.length) return lines;
    world.turn += 1;
  }
  return [];
}

describe("sleeping in the dark of the wilderness", () => {
  it("draws a beast of that depth into a fight with the sleeper", () => {
    const world = asleepAt(2);
    expect(isNight(world)).toBe(true);
    expect(pathIsLit(world, rooms[1])).toBe(false);
    const [line] = sleepThrough(world, 12);
    expect(line.room).toBe(rooms[1]);
    expect(line.text).toContain("comes out of the dark at");
    const fight = world.standoffs.find((c) => c.location === rooms[1]);
    expect(fight.challenger).toBe("vale");
    expect(DEPTH_MONSTERS[2]).toContain(fight.defender);
    expect(world.actors[fight.defender].place).toBe(rooms[1]);
    expect(() => validateWorld(world)).not.toThrow();
  });

  it("wakes the sleeper on the turn it comes", () => {
    let world = asleepAt(2);
    let woke = null;
    for (let i = 0; i < 12 && !woke; i++) {
      const sleep = legalActions(world, "vale").find((a) => a.sleep);
      expect(sleep).toBeTruthy();
      const result = play(world, sleep, world.revision);
      expect(result.ok, result.error).toBe(true);
      world = result.state;
      woke = world.log.find((e) => e.text?.includes("comes out of the dark"));
    }
    expect(woke).toBeTruthy();
    expect(world.actors.vale.sleeping).toBeUndefined();
    expect(world.log.at(-1).text).toMatch(/^Vale wakes as .+ arrives\.$/);
    expect(world.standoffs.some((c) => c.challenger === "vale")).toBe(true);
  });

  it("leaves a sleeper alone beside a lit Lamp", () => {
    const world = asleepAt(2);
    Object.assign(world.items.lamp, { holder: "vale", lit: true });
    world.actors.vale.heldItem = "lamp";
    expect(pathIsLit(world, rooms[1])).toBe(true);
    expect(sleepThrough(world, 40)).toEqual([]);
    expect(world.standoffs).toEqual([]);
  });

  it("leaves a sleeper alone in a found sanctuary", () => {
    const world = asleepAt(3);
    world.wilderness.foundSanctuaries = [fern];
    expect(sleepThrough(world, 40)).toEqual([]);
  });

  it("leaves a sleeper alone by day", () => {
    const world = asleepAt(2, DAYLIGHT_TURNS * 2);
    expect(isNight(world)).toBe(false);
    expect(sleepThrough(world, DAYLIGHT_TURNS - 1)).toEqual([]);
  });

  it("brings no beast outside the wilderness, even in the dark", () => {
    const world = asleepAt(2);
    world.actors.vale.place = "pond";
    world.actors.vale.sleeping.place = "pond";
    expect(pathIsLit(world, "pond")).toBe(false);
    expect(sleepThrough(world, 40)).toEqual([]);
  });
});
