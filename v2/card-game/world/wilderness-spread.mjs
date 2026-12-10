import { bringBack, gone, usedUp } from "../item-use.mjs";
import { packThings } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { nameOf, theName } from "./catalog.mjs";
import { rootHolder } from "./items.mjs";
import { humanRoomAvailable } from "../human-cast.mjs";

export const woodlandDoor = (door) => Boolean(door?.journey && door.scenery?.carving?.shut && door.scenery?.carving?.open);

const journeys = (s) => Object.values(s.wilderness?.active ?? {});

export function reservedWoodlandPrize(s, id) {
  return journeys(s).some(({ spread }) => spread?.prize === id && !spread.unlocked);
}

function reservedItem(s, id) {
  return journeys(s).some(({ spread }) => spread && (spread.key === id || spread.prize === id));
}

function carrierAtWork(s, journey) {
  const spread = journey.spread;
  return spread?.monster && s.items[spread.key]?.holder === spread.monster && !usedUp(s, spread.key);
}

export function isWoodlandCarrier(s, actor) {
  return journeys(s).some((journey) => journey.spread?.monster === actor && carrierAtWork(s, journey));
}

export function dealWoodland(s, actor, journey, door, monsters) {
  if (!woodlandDoor(door) || journey.stops.length < 3) return null;
  const [first, other] = journey.stops;
  const draw = (cards, salt) => {
    const roll = runHash(s, `woodland:${actor}:${first.room}:${other.room}:${salt}`);
    return cards.length ? cards[roll % cards.length] : null;
  };
  const available = Object.keys(packThings).filter((id) =>
    packThings[id]?.packId === door.packId && usedUp(s, id) && !gone(s, id) &&
    !reservedItem(s, id) && !s.wilderness?.listenerItems?.includes(id)
  ).sort();
  const treasures = available.filter((id) => packThings[id].tags?.includes("treasure"));
  const prize = draw(treasures, "prize");
  if (!prize) return null;

  // A patrol has its own creature. Never remove another expedition's guard,
  // an invited companion, or a participant in an existing battle.
  const busy = new Set([...journeys(s), journey].flatMap((trip) =>
    [trip.spread?.monster, ...trip.stops.map((stop) => stop.monster)]
  ));
  const foes = [...monsters].filter((id) =>
    s.actors?.[id] && !busy.has(id) && !s.invitedPlaces?.[id]?.length &&
    !s.standoffs?.some((fight) => Object.hasOwn(fight.resolve, id))
  );
  const monster = draw([false, true], "lock") ? draw(foes, "monster") : null;
  let key;
  if (monster) {
    const carried = Object.keys(s.items).sort().filter((id) =>
      packThings[id]?.packId === door.packId && s.items[id].holder === monster &&
      !gone(s, id) && !usedUp(s, id) && !reservedItem(s, id)
    );
    key = draw(carried, "carried") ?? draw(treasures.filter((id) => id !== prize), "trophy");
  }
  if (!key) {
    key = draw(available.filter((id) => packThings[id].gem), "key");
    if (!key) return null;
    return { key, prize, monster: null, unlocked: false, claimed: false, deepest: 1 };
  }
  return { key, prize, monster, unlocked: false, claimed: false, deepest: 1 };
}

export function startWoodland(s, journey, spread, move) {
  if (!spread) return;
  journey.spread = spread;
  const second = journey.stops[1].room;
  if (spread.monster) move(s, spread.monster, second);
  if (usedUp(s, spread.key)) bringBack(s, spread.key, spread.monster ?? second);
}

export function settleWoodland(s, journey, move) {
  const spread = journey.spread;
  if (!spread) return;
  const room = journey.stops[0].room;
  if (spread.unlocked && s.items[spread.prize]?.holder !== room) spread.claimed = true;
  if (spread.deepest < 2 || !carrierAtWork(s, journey)) return;

  // The same watch always chooses the same clearing. Re-projecting a room or
  // settling several systems in one turn cannot move the creature again.
  const from = s.actors[spread.monster].place;
  const to = journey.stops[Math.floor(s.turn / 4) % 2].room;
  if (from === to || s.standoffs?.some((fight) =>
    fight.location === from || fight.location === to || Object.hasOwn(fight.resolve, spread.monster)
  )) return;
  move(s, spread.monster, to);
}

export function describeWoodland(journey, door, atDoor = false) {
  if (!journey?.spread || !woodlandDoor(door)) return null;
  const { key, prize, monster, unlocked, claimed } = journey.spread;
  return {
    room: journey.stops[0].room, otherRoom: journey.stops[1].room,
    lock: door.id, key, monster, prize, unlocked, claimed, atDoor,
  };
}

export function woodlandPlays(s, actor, journey, door, offer) {
  const spread = journey.spread;
  if (!spread) return [];
  const here = s.actors[actor].place;
  const out = [];
  if (journey.depth > 1) {
    const previous = journey.stops[journey.depth - 2].room;
    if (humanRoomAvailable(s, actor, previous)) {
      const label = `Return to ${nameOf(previous)}`;
      out.push({ ...offer("expedition", actor, null, previous, label, [previous]), phase: "backtrack", label });
    }
  }
  if (carrierAtWork(s, journey) && s.actors[spread.monster].place === here) {
    const label = `Fight ${nameOf(spread.monster)} for ${theName(spread.key)}`;
    out.push({ ...offer("expedition", actor, null, spread.monster, label, [spread.monster]), phase: "engage-carrier", label });
  }
  if (journey.depth === 1 && !spread.unlocked && !usedUp(s, spread.key) &&
      rootHolder(s, spread.key) === actor) {
    const label = `Open the ${door.scenery.cardName} carving with ${theName(spread.key)}`;
    out.push({ ...offer("expedition", actor, spread.key, here, label, [spread.key, here]), phase: "unlock-carving", label });
  }
  return out;
}

export function dropWoodlandKey(s, loser, room, transfer) {
  const journey = journeys(s).find((trip) => trip.spread?.monster === loser && carrierAtWork(s, trip));
  if (!journey || s.actors[loser].place !== room) return null;
  const { key } = journey.spread;
  if (transfer) transfer(s, key, room, `${nameOf(loser)} drops ${theName(key)}.`, true);
  else s.items[key].holder = room;
  return key;
}

export function openWoodland(s, journey) {
  const { prize } = journey.spread;
  journey.spread.unlocked = true;
  if (usedUp(s, prize) && !gone(s, prize)) bringBack(s, prize, journey.stops[0].room);
}

export function validWoodland(s, journey, door, monsters) {
  const v = journey.spread;
  if (v === undefined) return true;
  if (!v || typeof v !== "object" || !woodlandDoor(door) || journey.stops.length < 3) return false;
  return typeof v.unlocked === "boolean" && typeof v.claimed === "boolean" && (!v.claimed || v.unlocked) &&
    Number.isSafeInteger(v.deepest) && v.deepest >= journey.depth && v.deepest <= journey.stops.length &&
    Object.hasOwn(s.items, v.prize) && packThings[v.prize]?.tags?.includes("treasure") &&
    Object.hasOwn(s.items, v.key) && v.key !== v.prize && packThings[v.key]?.packId === door.packId &&
    (v.monster === null ? Boolean(packThings[v.key]?.gem) : monsters.has(v.monster) && Object.hasOwn(s.actors, v.monster));
}
