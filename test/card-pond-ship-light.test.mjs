import { describe, expect, it } from "vitest";
import { nightLightDescription } from "../v2/card-game/daylight.mjs";
import { DAYLIGHT_TURNS, isNight } from "../v2/card-game/level-tiers.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { lampNeeded, nightTrailDarkness, pathIsLit } from "../v2/card-game/world/trail-light.mjs";

const night = DAYLIGHT_TURNS * 3;
const ship = "greek-ship";

function pondWorld({ dock = "pond", phase = "docked", dark = true } = {}) {
  const world = createWorld({ packScopes: { "greek-drama": "full" } });
  if (dark) world.turn = world.revision = night;
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = "pond";
  world.actors.vale.visited.push("pond", "greek-harbor");
  world.items.lamp.holder = "greek-harbor";
  world.items.lamp.lit = false;
  Object.assign(world.transports[ship], { dock, phase, since: world.turn });
  return world;
}

function step(world, pick) {
  const action = legalActions(world, "vale").find(pick);
  expect(action).toBeDefined();
  const result = play(world, action, world.revision, "vale");
  expect(result.ok).toBe(true);
  return result.state;
}

describe("the Charybdis lights Black Pond while it lies there", () => {
  it("lights the pond by night and by day with no Lamp there", () => {
    for (const dark of [true, false]) {
      const world = pondWorld({ dark });
      expect(isNight(world)).toBe(dark);
      expect(lampNeeded(world, "pond")).toBe(false);
      expect(pathIsLit(world, "pond")).toBe(true);
      expect(nightTrailDarkness(world, "vale")).toBe(0);
    }
    expect(nightLightDescription(pondWorld(), "pond")).toBe(
      "Light comes from the Charybdis’s lights at Black Pond.",
    );
  });

  it("leaves the pond dark once the ship is away or at sea", () => {
    for (const away of [{ dock: "greek-harbor" }, { dock: "pond", phase: "sea" }]) {
      for (const dark of [true, false]) {
        const world = pondWorld({ ...away, dark });
        expect(lampNeeded(world, "pond")).toBe(true);
        expect(pathIsLit(world, "pond")).toBe(false);
        expect(nightTrailDarkness(world, "vale")).toBe(1);
      }
    }
  });

  it("lets a traveller without the Lamp walk off the pond at night while the ship is in", () => {
    const docked = pondWorld();
    const ways = legalActions(docked, "vale")
      .filter((a) => a.kind === "move" && !a.item)
      .map((a) => a.target);
    expect(ways).toEqual(expect.arrayContaining(["station", ship]));
    const walked = step(docked, (a) => a.kind === "move" && a.target === "station" && !a.item);
    expect(walked.actors.vale.place).toBe("station");
  });

  it("lights the pond for someone who comes ashore there at night without the Lamp", () => {
    let world = pondWorld({ dock: "greek-harbor" });
    world.actors.vale.place = "greek-harbor";
    world = step(world, (a) => a.kind === "move" && a.target === ship && !a.item);
    world = step(world, (a) => a.kind === "course" && a.target === "pond");
    world = step(world, (a) => a.kind === "wait" && !a.sleep);
    expect(world.transports[ship].dock).toBe("pond");
    world = step(world, (a) => a.kind === "move" && a.target === "pond" && !a.item);
    expect(isNight(world)).toBe(true);
    expect(world.items.lamp.holder).toBe("greek-harbor");
    expect(nightTrailDarkness(world, "vale")).toBe(0);
    expect(
      legalActions(world, "vale").some((a) => a.kind === "move" && a.target === "station"),
    ).toBe(true);
  });
});
