import lighting from "../trail-light.json" with { type: "json" };
import { currentActor } from "../human-cast.mjs";
import { isNight } from "../level-tiers.mjs";
import { LAMP_ROOM_LIMIT } from "../lamp-room-fuel.mjs";
import { shipDock } from "../pack-transport.mjs";
import { locationWeather } from "../weather.mjs";
import { packPlaces } from "../pack-registry.mjs";
import { itemPlace, shining } from "./items.mjs";

const litRoads = new Set(lighting?.litRoads);
const litClearings = new Set(lighting?.litClearings);
const exposed = new Set(lighting?.exposed);

export const alwaysDaylit = place => lighting?.daylitPacks.includes(packPlaces[place]?.packId) ?? false;
export function unlitPath(world, place) {
  if (!lighting) return false;
  const pack = packPlaces[place];
  if (alwaysDaylit(place)) return false;
  if (pack?.road) return !litRoads.has(place);
  if (lighting.exposedPacks.includes(pack?.packId)) return !litClearings.has(place);
  const berth = lighting.berthLights[place];
  if (berth) return shipDock(world, berth) !== place;
  const mist = lighting.mistLights[place];
  if (mist) {
    const ship = world.transports?.[mist.ship];
    return !(locationWeather(world, mist.ship)?.condition === "mist" &&
      (ship?.phase === "sea" || ship?.dock === mist.dock));
  }
  return exposed.has(place);
}

export const lampNeeded = (world, place) =>
  place === "attic" || place === "pond" || (isNight(world) && unlitPath(world, place));

export const pathIsLit = (world, place) => !lampNeeded(world, place) ||
  (world.items.lamp.lit && world.items.cloth?.holder !== "lamp" && itemPlace(world, "lamp") === place);

export function nightTrailDarkness(world, actor = currentActor(world)) {
  const here = world.actors[actor]?.place;
  if (here === "attic" || !lampNeeded(world, here)) return 0;
  if (!shining(world) || world.items.cloth?.holder === "lamp" || itemPlace(world, "lamp") !== here) return 1;
  return 1 - world.items.lamp.fuelRooms / (LAMP_ROOM_LIMIT + 1);
}
