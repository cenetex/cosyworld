import lighting from "../trail-light.json" with { type: "json" };
import { currentActor } from "../human-cast.mjs";
import { isNight } from "../level-tiers.mjs";
import { LAMP_ROOM_LIMIT } from "../lamp-room-fuel.mjs";
import { shipDock } from "../pack-transport.mjs";
import { locationWeather } from "../weather.mjs";
import { packPlaces } from "../pack-registry.mjs";
import { visibleExits } from "./geography.mjs";
import { itemPlace, shining } from "./items.mjs";
import { sanctuaryFound } from "./wild-sanctuaries.mjs";

// Older shared worlds can resolve a turn against their original lighting catalog.
const legacyLit = new Set([...(lighting?.litRoads ?? []), ...(lighting?.litClearings ?? [])]);
const exposed = new Set(lighting?.exposed);
export const alwaysDaylit = place => lighting?.daylitPacks.includes(packPlaces[place]?.packId) ?? false;

export function mistLightVisible(world, place, fallback) {
  const mist = lighting?.sources?.[place]?.mist ?? lighting?.mistLights?.[place] ?? fallback;
  const ship = world?.transports?.[mist?.ship];
  return Boolean(ship && locationWeather(world, mist.ship)?.condition === "mist" &&
    (ship.phase === "sea" || ship.dock === mist.dock));
}

function sourceBurns(world, place, source) {
  if (source?.found) return sanctuaryFound(world, place);
  const berth = source?.berth ?? lighting?.berthLights?.[place];
  if (berth) return shipDock(world, berth) === place;
  if (source?.mist || lighting?.mistLights?.[place]) return mistLightVisible(world, place);
  return true;
}

const doorways = new Map();
for (const [outside, inside] of [
  ["behind-station", "boardyai-parlour"],
  ["behind-station", "ratiradio-staff-kitchen"],
  ["greek-oedipus-court", "greek-jocasta-rooms"],
]) {
  doorways.set(outside, [...(doorways.get(outside) ?? []), inside]);
  doorways.set(inside, [outside]);
}

export function openDoorways(world, place, viewer = currentActor(world), covered) {
  const rooms = doorways.get(place);
  const actor = world.actors?.[viewer];
  if (!rooms || !actor || covered?.(place)) return [];
  const open = visibleExits(world, place, viewer);
  return rooms.filter(room => !covered?.(room) &&
    (!actor.visited || actor.visited.includes(room)) &&
    open.includes(room) && visibleExits(world, room, viewer).includes(place));
}

function localSource(world, place) {
  const source = lighting?.sources?.[place];
  return source && sourceBurns(world, place, source) ? source : null;
}

function spill(world, place, viewer, covered) {
  for (const room of openDoorways(world, place, viewer, covered)) {
    if (!isNight(world) || alwaysDaylit(room)) return { bearing: "daylight" };
    const source = localSource(world, room);
    if (source) return { bearing: source.bearing };
    if (shining(world) && world.items.cloth?.holder !== "lamp" && itemPlace(world, "lamp") === room)
      return { bearing: "the lamp" };
  }
  return null;
}

export const doorwayLight = (world, place, viewer, covered) =>
  Boolean(spill(world, place, viewer, covered));

export function placeLightSource(world, place, viewer, covered) {
  return localSource(world, place) ??
    (doorways.has(place) && isNight(world) ? spill(world, place, viewer, covered) : null);
}
placeLightSource.openDoorways = openDoorways;
placeLightSource.isDoorway = (from, to) => doorways.get(from)?.includes(to) ?? false;

export function unlitPath(world, place) {
  if (!lighting || alwaysDaylit(place)) return false;
  const source = lighting.sources?.[place];
  if (source || lighting.berthLights?.[place] || lighting.mistLights?.[place])
    return !sourceBurns(world, place, source);
  const pack = packPlaces[place];
  if (pack?.road || lighting.exposedPacks.includes(pack?.packId)) return !legacyLit.has(place);
  return exposed.has(place);
}

export const lampNeeded = (world, place) => place === "attic" ||
  (place === "pond" ? !placeLightSource(world, place) : isNight(world) && unlitPath(world, place));
export const lampBurns = (world, place) => place === "pond" || lampNeeded(world, place);

export const pathIsLit = (world, place) => !lampNeeded(world, place) ||
  (world.items.lamp.lit && world.items.cloth?.holder !== "lamp" && itemPlace(world, "lamp") === place);

export function nightTrailDarkness(world, actor = currentActor(world)) {
  const here = world.actors[actor]?.place;
  if (here === "attic" || !lampNeeded(world, here)) return 0;
  if (!shining(world) || world.items.cloth?.holder === "lamp" || itemPlace(world, "lamp") !== here) return 1;
  return 1 - world.items.lamp.fuelRooms / (LAMP_ROOM_LIMIT + 1);
}
