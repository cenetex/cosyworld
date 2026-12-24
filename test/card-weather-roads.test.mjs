import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, exits, sealedWays } from "../v2/card-game/world.mjs";
import { lockWords } from "../v2/card-game/cards.mjs";
import { packDefinitions, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { regionWeather, locationWeather, WEATHER_TURNS } from "../v2/card-game/weather.mjs";
import { isNight } from "../v2/card-game/level-tiers.mjs";

const weatherGate = (route) => {
  const [dry, fed] = route.requires?.find((c) => c.kind === "any")?.conditions ?? [];
  return dry?.condition?.kind === "weather" && fed?.kind === "item_at"
    ? { sky: dry.condition, food: fed } : null;
};
const gated = packDefinitions.flatMap((pack) => (pack.routes || [])
  .filter(weatherGate).map((route) => ({ pack, route, ...weatherGate(route) })));

const dayTurn = (place, condition, wet) => {
  for (let turn = 0; turn < 96 * WEATHER_TURNS; turn += 1) {
    const sky = locationWeather({ turn }, place);
    if (!isNight({ turn }) && (sky.condition === condition) === wet) return turn;
  }
  throw new Error(`No ${condition} day at ${place}.`);
};

function standing({ pack, route, sky }, wet, place = route.from) {
  const world = createWorld({ packScopes: { [pack.id]: "full" } });
  world.actors.vale.place = place;
  world.turn = world.revision = dayTurn(sky.place, sky.condition, wet);
  return world;
}

function lay(world, food) {
  world.items[food.item].holder = food.place;
  world.usedUp = (world.usedUp || []).filter((id) => id !== food.item);
  return world;
}

describe("a road the weather shuts", () => {
  it("has a gate to check", () => {
    expect(gated.length).toBeGreaterThan(0);
  });

  it.each(gated)("$route.from to $route.to opens dry, or with food laid", (gate) => {
    const { route, food, sky } = gate;
    expect(packPlaces[route.from].exits).not.toContain(route.to);
    expect(exits(standing(gate, false), route.from, "vale")).toContain(route.to);

    const wet = standing(gate, true);
    expect(exits(wet, route.from, "vale")).not.toContain(route.to);
    expect(sealedWays(wet, "vale").map((way) => way.to)).toContain(route.to);
    expect(lockWords(wet, route.to, () => true))
      .toMatch(new RegExp(`^${sky.condition} has shut the `, "iu"));
    if (food.place === route.from)
      expect(lockWords(wet, route.to, () => true)).toMatch(/ here\.$/u);

    const fed = decodeSave(JSON.stringify(lay(wet, food)));
    expect(exits(fed, route.from, "vale")).toContain(route.to);
  });

  it.each(gated)("leaves the way back to $route.from open in rain", (gate) => {
    const { route } = gate;
    const wet = standing(gate, true, route.to);
    expect(exits(wet, route.to, "vale")).toContain(route.from);
    expect(regionWeather(wet, locationWeather(wet, gate.sky.place).region).condition)
      .toBe(gate.sky.condition);
  });
});
