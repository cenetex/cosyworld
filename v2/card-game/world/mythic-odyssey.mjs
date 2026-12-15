import forest from "../forest.json" with { type: "json" };
import { factions, membersOf } from "../faction.mjs";
import { guardAuthority } from "../guard-shields.mjs";
import { packPeople, packPlaces, packThings } from "../pack-registry.mjs";
import { rootHolder } from "./items.mjs";

export const MAX_SEA_GRUDGES = 32;
const ensure = (s) => ((s.mythic ??= {}).odyssey ??= {});
const isObj = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
const whole = (n, max) => Number.isSafeInteger(n) && n >= 0 && (max === undefined || n <= max);
const knownPlace = (id) => Object.hasOwn(forest.places, id) || Object.hasOwn(packPlaces, id);
const sameLane = (g, a, b) => (g.from === a && g.to === b) || (g.from === b && g.to === a);
const fallbackLabel = (id) =>
  packPlaces[id]?.name || forest.places[id]?.name || packPeople[id]?.name ||
  forest.people[id]?.name || packThings[id]?.name || forest.things[id]?.name || id;
const isUncrowned = (s, id) => {
  const f = factions().find((x) => membersOf(s, x).includes(id));
  return Boolean(f && !guardAuthority(s, f.guard));
};
const holdSatisfied = (s, hold, action = null) =>
  Boolean(
    (hold.untilTurn !== undefined && (s.turn ?? 0) >= hold.untilTurn) ||
    (hold.host && (s.actors?.[hold.host]?.trust?.[hold.guest] ?? 0) >= 2) ||
    (hold.releaseItem &&
      ((s.items?.[hold.releaseItem] && rootHolder(s, hold.releaseItem) === hold.guest) ||
        (action?.kind === "give" && action.accepted !== false &&
          action.actor === hold.guest && action.item === hold.releaseItem))),
  );

export function setHomeAnchor(s, actorId, placeId) {
  return ((ensure(s).anchors ??= {})[actorId] = { place: placeId, since: s.turn ?? 0 });
}
export const homeAnchorOf = (s, actorId) => s?.mythic?.odyssey?.anchors?.[actorId] ?? null;

export function setRetentiveHold(s, placeId, { host, guest, releaseItem, untilTurn } = {}) {
  const entry = { guest };
  if (host !== undefined) entry.host = host;
  if (releaseItem !== undefined) entry.releaseItem = releaseItem;
  if (untilTurn !== undefined) entry.untilTurn = untilTurn;
  return ((ensure(s).holds ??= {})[placeId] = entry);
}
export function releaseHold(s, placeId) {
  const holds = s?.mythic?.odyssey?.holds;
  if (!holds || !Object.hasOwn(holds, placeId)) return false;
  delete holds[placeId];
  if (!Object.keys(holds).length) delete s.mythic.odyssey.holds;
  return true;
}
export function isHeldAtPlace(s, placeId, actorId) {
  const hold = s?.mythic?.odyssey?.holds?.[placeId];
  return Boolean(hold && actorId && hold.guest === actorId && !holdSatisfied(s, hold));
}

export function addSeaGrudge(s, actorId, from, to, patron) {
  const list = ((ensure(s).grudges ??= {})[actorId] ??= []);
  const existing = list.find((g) => sameLane(g, from, to));
  if (existing) return existing;
  const entry = { from, to, patron, since: s.turn ?? 0 };
  list.push(entry);
  if (list.length > MAX_SEA_GRUDGES) list.splice(0, list.length - MAX_SEA_GRUDGES);
  return entry;
}
export const seaLaneBlockedByGrudge = (s, actorId, from, to) =>
  Boolean(actorId && s?.mythic?.odyssey?.grudges?.[actorId]?.some((g) => sameLane(g, from, to)));

export function filterOdysseyCandidates(s, actorId, candidates) {
  const anchors = s?.mythic?.odyssey?.anchors;
  if (!anchors || !Array.isArray(candidates) || !candidates.length || !isUncrowned(s, actorId)) return candidates;
  const undefended = new Set();
  for (const [owner, a] of Object.entries(anchors))
    if (owner !== actorId && s.actors?.[owner]?.place !== a.place) undefended.add(a.place);
  if (!undefended.size) return candidates;
  const matched = candidates.filter((c) => c.kind === "place" && undefended.has(c.target));
  return matched.length ? matched : candidates;
}

export function settleMythicOdyssey(s, action = null) {
  const o = s?.mythic?.odyssey;
  if (!o) return;
  for (const [placeId, hold] of Object.entries(o.holds ?? {}))
    if (holdSatisfied(s, hold, action)) releaseHold(s, placeId);
  if (o.anchors && (action?.kind === "move" || action?.kind === "accompany")) {
    const moved = [action.actor, ...(action.kind === "accompany" && action.target ? [action.target] : [])];
    for (const id of moved) {
      const a = o.anchors[id];
      if (a && s.actors?.[id]?.place === a.place) delete o.anchors[id];
    }
    if (!Object.keys(o.anchors).length) delete o.anchors;
  }
}

export function odysseyNarrativeFacts(s, entityId, label = fallbackLabel) {
  const o = s?.mythic?.odyssey;
  if (!o) return [];
  const facts = [];
  const a = o.anchors?.[entityId];
  if (a && s.actors?.[entityId]?.place !== a.place)
    facts.push(`Longs without rest to return home to ${label(a.place)}.`);
  for (const [placeId, h] of Object.entries(o.holds ?? {})) {
    if (holdSatisfied(s, h)) continue;
    if (h.guest === entityId)
      facts.push(`Held at ${label(placeId)}${h.host ? ` by ${label(h.host)}` : ""} until released${h.releaseItem ? ` with ${label(h.releaseItem)}` : ""}.`);
    else if (placeId === entityId)
      facts.push(`Holds ${label(h.guest)} here${h.host ? ` under ${label(h.host)}'s keep` : ""}.`);
    else if (h.host === entityId)
      facts.push(`Keeps ${label(h.guest)} at ${label(placeId)} until released.`);
  }
  for (const g of o.grudges?.[entityId] ?? []) {
    const patron = Object.hasOwn(s.actors, g.patron) ? label(g.patron) : g.patron;
    facts.push(`Sea lane between ${label(g.from)} and ${label(g.to)} is barred by ${patron}'s grudge.`);
  }
  return facts;
}

export function validMythicOdyssey(s) {
  const o = s?.mythic?.odyssey;
  if (o === undefined) return true;
  if (!isObj(o) || Object.keys(o).some((k) => !["anchors", "holds", "grudges"].includes(k))) return false;
  const turn = s.turn ?? 0;
  if (o.anchors !== undefined && (!isObj(o.anchors) || Object.entries(o.anchors).some(([id, a]) =>
    !Object.hasOwn(s.actors, id) || !isObj(a) || Object.keys(a).some((k) => k !== "place" && k !== "since") ||
    !knownPlace(a.place) || !whole(a.since, turn)))) return false;
  if (o.holds !== undefined && (!isObj(o.holds) || Object.entries(o.holds).some(([pid, h]) =>
    !knownPlace(pid) || !isObj(h) || Object.keys(h).some((k) => !["host", "guest", "releaseItem", "untilTurn"].includes(k)) ||
    !Object.hasOwn(s.actors, h.guest) || (h.host !== undefined && (!Object.hasOwn(s.actors, h.host) || h.host === h.guest)) ||
    (h.releaseItem !== undefined && !Object.hasOwn(s.items, h.releaseItem)) || (h.untilTurn !== undefined && !whole(h.untilTurn)))))
    return false;
  if (o.grudges !== undefined && (!isObj(o.grudges) || Object.entries(o.grudges).some(([id, list]) =>
    !Object.hasOwn(s.actors, id) || !Array.isArray(list) || list.length > MAX_SEA_GRUDGES || list.some((g) =>
      !isObj(g) || Object.keys(g).some((k) => !["from", "to", "patron", "since"].includes(k)) ||
      !knownPlace(g.from) || !knownPlace(g.to) || g.from === g.to ||
      typeof g.patron !== "string" || !g.patron.length || g.patron.length > 80 || !whole(g.since, turn)))))
    return false;
  return true;
}
