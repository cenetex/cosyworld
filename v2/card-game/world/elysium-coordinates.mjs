import models from "../elysium-coordinate-models.json" with { type: "json" };
import { packDefinition } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import {
  MAX_FRONTIER_ROOM, OBSERVATORY, canOpenProduct, companionPrime,
  frontierEntityRoom, previousFrontierProduct, sightingProduct,
  sightingStones as stones, validElysiumFrontier, voidNumber as numberOf,
  voidRoom, voidRoomOpen,
} from "./elysium-frontier.mjs";

export { OBSERVATORY };
const progression = { limit: MAX_FRONTIER_ROOM, previous: previousFrontierProduct };
const coordinateRoom = (resident) =>
  typeof resident === "string" && resident.startsWith("elysium-coordinate-")
    ? resident.replace("coordinate", "void")
    : null;
export const isCoordinateResident = (id) =>
  numberOf(coordinateRoom(id)) > 7;
const inElysium = (id) => typeof id === "string" && id.startsWith("elysium-");
function coordinateEntityRoom(id) {
  if (!inElysium(id)) return null;
  return frontierEntityRoom(id) ?? (numberOf(id) ? id : packDefinition("elysium").avatars[id]?.home);
}

// Authored residents keep the same ordered identity as their earliest saves.
let routes;
function coordinates() {
  routes ??= (packDefinition("elysium")?.routes || [])
    .filter(({ requires }) =>
      stones.every((item) =>
        requires?.some(
          (condition) =>
            condition.kind === "item_at" && condition.item === item,
        ),
      ),
    )
    .map(({ from, to, requires }) => ({
      from,
      room: to,
      address: stones.map((item) =>
        numberOf(
          requires?.find(
            (condition) =>
              condition.kind === "item_at" && condition.item === item,
          )?.place,
        ),
      ),
    }));
  return routes;
}

const positions = (world) =>
  stones.map((id) => numberOf(world.items?.[id]?.holder));

export function observatoryCoordinates(world, actor) {
  const place = world.actors?.[actor]?.place;
  if (
    !coordinates().some((route) => route.from === place) ||
    !stones.every((id) => world.items?.[id])
  )
    return null;
  const address = positions(world);
  return {
    outer: address[0],
    middle: address[1],
    inner: address[2],
    aligned: canOpenProduct(world, address, progression),
  };
}

export function coordinateEntityActive(world, id) {
  if (!inElysium(id)) return true;
  const number = numberOf(coordinateEntityRoom(id));
  return number === null || voidRoomOpen(world, number);
}

export function coordinateRouteState(world, from, to) {
  if (!to.startsWith("elysium-void-") ||
      !coordinates().some((route) => route.from === from && route.room === to)) return null;
  return Boolean(world.elysiumCoordinates?.[to]);
}

const surroundings = [
  "Thin lines of frost follow the edges of the stone.",
  "Drifts of gold dust hang in place above the floor.",
  "A few shadows fall toward the terrace lamps.",
  "The light catches narrow seams of smoky glass.",
];
const temperaments = [
  "Notices where travelers hesitate and asks them what they expected to find.",
  "Keeps a private record of small changes in the room and collects contradictory accounts.",
  "Is impatient with ceremony and generous to a traveler who admits uncertainty.",
  "Speaks with quiet delight at unlikely coincidences and rarely offers advice unasked.",
];
const draw = (world, address) => {
  const key = `elysium-coordinate-v1:${address.join(".")}`;
  return {
    model:
      models.models[
        runHash(world, `elysium-coordinate:${address.join(",")}`) %
          models.models.length
      ],
    scenery: runHash(world, `${key}:scenery`) % surroundings.length,
    temperament: runHash(world, `${key}:resident`) % temperaments.length,
  };
};

export function discoverCoordinate(world, event) {
  if (event.verb !== "drop" || !stones.includes(event.itemId)) return;
  const address = positions(world);
  if (!canOpenProduct(world, address, progression)) return;
  const product = sightingProduct(address);
  const places = packDefinition("elysium").places;
  if (!places[voidRoom(product)] || voidRoomOpen(world, product)) return;
  const opened = [];
  for (const number of [product, companionPrime(product, MAX_FRONTIER_ROOM)]) {
    if (number === null || voidRoomOpen(world, number)) continue;
    const room = voidRoom(number);
    if (!places[room]) continue;
    (world.elysiumFrontier ??= {})[room] = { address, openedAt: event.seq };
    const route = coordinates().find((entry) => entry.room === room);
    if (route)
      (world.elysiumCoordinates ??= {})[room] = {
        ...draw(world, route.address),
        openedAt: event.seq,
      };
    opened.push(places[room].name);
  }
  event.text += ` A gold filament opens to ${opened.join(" and ")}.`;
}

export function validElysiumCoordinates(world) {
  const places = packDefinition("elysium").places;
  const rooms = new Set(coordinates().map(({ room }) => room));
  if (!validElysiumFrontier(world, progression, places, rooms)) return false;
  const records = world.elysiumCoordinates;
  if (records === undefined) return true;
  if (!records || typeof records !== "object" || Array.isArray(records))
    return false;
  return Object.entries(records).every(([room, record]) => {
    const route = coordinates().find((entry) => entry.room === room);
    if (
      !route ||
      !coordinateEntityActive(world, route.from) ||
      !record ||
      Object.keys(record).sort().join() !== "model,openedAt,scenery,temperament"
    )
      return false;
    const { address } = route;
    const { model, scenery, temperament, openedAt } = record;
    const seeded = draw(world, address);
    const event = world.log.find((entry) => entry.seq === openedAt);
    const parentOpened = records[route.from]?.openedAt ?? 0;
    return (
      model === seeded.model &&
      scenery === seeded.scenery &&
      temperament === seeded.temperament &&
      Number.isSafeInteger(openedAt) &&
      openedAt > 1 &&
      openedAt > parentOpened &&
      openedAt <= world.eventSeq &&
      (world.elysiumFrontier?.[room]?.openedAt === openedAt || (event
        ? event.kind === "action" &&
          event.verb === "drop" &&
          address[stones.indexOf(event.itemId)] === numberOf(event.locationId)
        : openedAt < world.log[0]?.seq))
    );
  });
}

export const coordinateScenery = (world, room) =>
  surroundings[world.elysiumCoordinates?.[room]?.scenery];

export const coordinateTemperament = (world, id) =>
  temperaments[world.elysiumCoordinates?.[coordinateRoom(id)]?.temperament];

export function coordinateNarrative(world, room) {
  const record = world.elysiumCoordinates?.[room];
  if (!record) return null;
  const { address } = coordinates().find((entry) => entry.room === room);
  return {
    address,
    room,
    resident: room.replace("void", "coordinate"),
    model: record.model,
    scope: String(world.run?.seed ?? 0),
  };
}
