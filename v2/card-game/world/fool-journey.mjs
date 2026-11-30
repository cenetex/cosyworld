import { nameOf, theName, places } from "./catalog.mjs";
import { carried } from "./items.mjs";

export const FOOL_INVITATION = "Enter a place new to you with empty hands.";
export const FOOL_PATHS = {
  "arcanum-1": "The Magician · Open a locked box",
  "arcanum-2": "The High Priestess · Hear three residents’ wants",
};

export function emptyCrossing(before, after, traveler, entry) {
  if (!entry || entry.generated || entry.kind !== "action" || entry.actorId !== traveler) return false;
  const to = entry.verb === "move" ? entry.targetId :
    entry.verb === "accompany" && entry.accepted ? entry.destinationId : null;
  const from = before?.actors?.[traveler];
  return Boolean(to && from && from.place !== to && entry.fromLocationId === from.place &&
    after.actors[traveler].place === to && !from.visited.includes(to) &&
    !carried(before, traveler).length && !carried(after, traveler).length);
}

export function foolInscription(actor, place) {
  return place ? `${nameOf(actor)} entered ${nameOf(place)} empty-handed.` : FOOL_INVITATION;
}

export function rememberFavor(before, after, traveler, entries) {
  const record = after.actors[traveler].arcana;
  if (!record?.callers?.length || record.firstFavor || record.level > 0) return;
  const previous = before.actors[traveler]?.arcana?.callers || [];
  const resident = record.callers.find((id) => !previous.includes(id));
  if (!resident) return;
  const gift = entries.find((e) => e.kind === "action" && !e.generated &&
    e.verb === "give" && e.accepted && e.actorId === traveler && e.targetId === resident);
  record.firstFavor = gift ? { resident, item: gift.itemId } : { resident };
}

export function readingMemory(record, traveler) {
  const resident = record.firstFavor?.resident ?? record.callers?.[0];
  if (!resident) return "";
  return record.firstFavor?.item
    ? `The Listener remembers when ${nameOf(traveler)} gave ${theName(record.firstFavor.item)} to ${nameOf(resident)}.`
    : `The Listener remembers how ${nameOf(traveler)} helped ${nameOf(resident)}.`;
}

export function validJourney(world, record) {
  const favor = record.firstFavor;
  if (favor !== undefined && (!favor || !Object.hasOwn(world.actors, favor.resident) ||
    Object.keys(favor).some((key) => !["resident", "item"].includes(key)) ||
    (favor.item !== undefined && !Object.hasOwn(world.items, favor.item)))) return false;
  return (record.foolAt === undefined || record.foolAt === null || Object.hasOwn(places, record.foolAt)) &&
    (record.foolPath === undefined || (Boolean(record.foolAt) && Object.hasOwn(FOOL_PATHS, record.foolPath)));
}
