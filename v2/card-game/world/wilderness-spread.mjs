import { bringBack, gone, usedUp } from "../item-use.mjs";
import { packThings } from "../pack-registry.mjs";
import { runHash } from "../pack-rules.mjs";
import { rootHolder } from "./items.mjs";

export const woodlandDoor = "forest-trail-wilderness-crossroads";

export const reservedWoodlandPrize = (s,id) => Object.values(s?.wilderness?.active ?? {})
  .some((journey) => journey.spread?.prize === id && !journey.spread.unlocked);

const belongs = (s, id) => Object.values(s.wilderness?.active ?? {})
  .some((journey) => journey.spread && [journey.spread.key, journey.spread.prize].includes(id));
const unused = (s, id) => usedUp(s, id) && !gone(s, id) && !belongs(s, id) &&
  !s.wilderness?.listenerItems?.includes(id);

export function dealWoodland(s, actor, journey, door, monsters) {
  if (door?.id !== woodlandDoor || journey.stops.length < 3) return null;
  const [first, other] = journey.stops;
  const draw = (cards, salt) => cards.length
    ? cards[runHash(s, `woodland:${actor}:${first.room}:${other.room}:${salt}`) % cards.length] : null;
  const items = Object.keys(packThings).filter((id) => id.startsWith("wilderness-") && unused(s, id)).sort();
  const prize = draw(items.filter((id) => packThings[id].tags?.includes("treasure")), "prize");
  if (!prize) return null;
  const busy = Object.values(s.wilderness?.active ?? {}).flatMap((trip) => trip.stops.map((stop) => stop.monster));
  const foes = monsters.filter((id) => s.actors?.[id] && id !== first.monster && !busy.includes(id) &&
    !s.standoffs?.some((fight) => Object.hasOwn(fight.resolve, id)));
  const monster = draw([false, true], "lock") ? draw(foes, "monster") : null;
  const owned = monster && Object.keys(s.items).sort().find((id) => s.items[id].holder === monster &&
    !usedUp(s,id) && !gone(s,id) && !belongs(s,id) && id.startsWith("wilderness-"));
  const key = owned || draw(items.filter((id) => packThings[id].gem), "key");
  return key ? { key, prize, monster, unlocked: false, claimed: false, deepest: 1 } : null;
}

export function startWoodland(s, journey, spread) {
  if (!spread) return;
  journey.spread = spread;
  const second = journey.stops[1];
  if (spread.monster) {
    second.kind = "monster";
    second.monster = spread.monster;
  }
  if (usedUp(s, spread.key)) bringBack(s, spread.key, spread.monster ?? second.room);
}

export function describeWoodland(s, journey, atDoor = false) {
  if (!journey?.spread) return null;
  const { key, prize, monster, unlocked, claimed } = journey.spread;
  return { room: journey.stops[0].room, otherRoom: journey.stops[1].room,
    lock: woodlandDoor, key, monster, prize, unlocked, claimed, atDoor };
}

export function woodlandPlays(s, actor, journey, offer, nameOf, canVisit) {
  const spread = journey.spread;
  if (!spread) return [];
  const here = s.actors[actor].place, out = [];
  if (journey.depth > 1) {
    const previous = journey.stops[journey.depth - 2].room;
    if (canVisit(s, actor, previous)) {
      const label = `Return to ${nameOf(previous)}`;
      out.push({ ...offer("expedition",actor,null,previous,label,[previous]), phase:"backtrack",label });
    }
  }
  if (journey.depth === 1 && !spread.unlocked && rootHolder(s, spread.key) === actor && !usedUp(s,spread.key)) {
    const label = `Open the Earth Door carving with ${nameOf(spread.key)}`;
    out.push({ ...offer("expedition",actor,spread.key,here,label,[spread.key,here]), phase:"unlock-carving",label });
  }
  return out;
}

export function openWoodland(s, journey) {
  const { key, prize } = journey.spread;
  const room = journey.stops[0].room;
  journey.spread.unlocked = true;
  if (usedUp(s, prize) && !gone(s, prize)) bringBack(s, prize, room);
  // Keys remain in their actual bearer's custody.
  return { key, prize };
}

export function validWoodland(s, journey, door) {
  if (journey.spread === undefined) return true;
  const v = journey.spread;
  return door?.id === woodlandDoor && journey.stops.length >= 3 && v && typeof v === "object" &&
    typeof v.unlocked === "boolean" && typeof v.claimed === "boolean" && (!v.claimed || v.unlocked) &&
    Number.isSafeInteger(v.deepest) && v.deepest >= journey.depth && v.deepest <= journey.stops.length &&
    Object.hasOwn(s.items, v.prize) && packThings[v.prize]?.tags?.includes("treasure") &&
    Object.hasOwn(s.items, v.key) && v.key !== v.prize &&
    (v.monster === null ? Boolean(packThings[v.key]?.gem) : v.monster === journey.stops[1].monster && Object.hasOwn(s.actors,v.monster));
}
