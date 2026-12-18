import config from "../polynices.json" with { type: "json" };
// Each traveler meets the shade at their own stop while the grave keeps its surface address.
import { shuffleJourney } from "./journey-rooms.mjs";
import { entityActive } from "../pack-registry.mjs";
import { humanRoomAvailable } from "../human-cast.mjs";
import { AJAX, ajaxCrossing } from "./ajax-grave.mjs";
import { rootHolder } from "./items.mjs";
import { runHash } from "../pack-rules.mjs";
import { GRAVE_LEVELS, graveLevel } from "./spirit-offerings.mjs";

export const { landing: LANDING, farBank: FAR_BANK, door: AETHER_DOOR, fare: FARE, fields = [] } = config?.river ?? {};
export const ASPHODEL = config?.ajax?.meadow;
export const aetherRoom = (id) => Boolean(id) && (id === AETHER_DOOR || fields.includes(id));
const riverRoutes = config ? {
  [LANDING]: [{ target: FAR_BANK, phase: "pay-ferry", label: "Cross by boat with the Obols" }],
  [FAR_BANK]: [
    { target: LANDING, phase: "return-ferry", label: "Take the return boat" },
    { target: AETHER_DOOR, phase: "enter-aether", label: "Enter Aether" },
  ],
} : {};
export const riverPassage = (from, to) => riverRoutes[from]?.some(({ target }) => target === to) ?? false;
export function reservedFerry(s, actor) {
  const crossing = ajaxCrossing(s);
  return Boolean(actor && crossing?.fareBy === actor && !crossing.boarded);
}

// The buried cross once: they give the Obols to Charon and never take the
// boat back.
const dead = (s, actor) => s.actors?.[actor]?.fate?.state === "grave";
export function riverVoyages(s, here, actor) {
  const routes = (riverRoutes[here] || []).filter(({ target, phase }) =>
    entityActive(s, target) && humanRoomAvailable(s, actor, target) &&
    !(phase === "return-ferry" && dead(s, actor)))
    .map((route) => route.phase === "pay-ferry" && dead(s, actor)
      ? { ...route, label: "Give the Obols to Charon" } : route);
  if (here !== LANDING) return routes;
  if (reservedFerry(s, actor))
    return routes.map(route => ({ ...route, phase: "reserved-ferry", label: "Take the seat reserved at Ajax’s grave" }));
  return s.items[FARE] && rootHolder(s, FARE) === actor && entityActive(s, FARE) ? routes : [];
}

const deceased = (s, id) => id === config?.shade
  ? Boolean(s.packs?.[config.pack]?.flags?.[config.buried])
  : s.actors[id]?.fate?.state === "grave" && !s.actors[id].fate.oblivion;

// Where a whole grave's portal to oblivion opens: one field of the Aether,
// fixed for that shade, once the grave reaches level 21.
export function oblivionRoom(s, id) {
  const fate = s.actors?.[id]?.fate;
  if (!fields.length || fate?.state !== "grave" || fate.oblivion || graveLevel(s, id) < GRAVE_LEVELS) return null;
  return fields[runHash(s, `oblivion:${id}`) % fields.length];
}

export function aetherShade(s, traveler) {
  const journey = s?.wilderness?.active?.[traveler];
  if (journey?.from !== FAR_BANK) return null;
  const stop = journey.stops[journey.depth - 1];
  const crossing = stop?.shade === AJAX && ajaxCrossing(s);
  if (crossing && (!crossing.fareBy || stop.room !== ASPHODEL)) return null;
  return stop?.shade && s.actors[traveler]?.place === stop.room && deceased(s, stop.shade)
    ? stop.shade : null;
}

export function aetherJourney(s, traveler) {
  const deal = (ids, deck) => shuffleJourney([...ids],
    (key) => runHash(s, `aether:${traveler}:${s.turn}:${deck}:${key}`));
  const crossing = ajaxCrossing(s);
  const meetAjax = Boolean(crossing?.fareBy && deceased(s, AJAX) && traveler !== AJAX);
  const route = meetAjax ? [ASPHODEL, ...fields.filter(room => room !== ASPHODEL)] : deal(fields, "rooms");
  const rooms = [AETHER_DOOR, ...route];
  const shades = Object.keys(s.actors).filter(id =>
    id !== traveler && !(crossing && id === AJAX) && deceased(s, id)).sort();
  while (shades.length < rooms.length - Number(meetAjax)) shades.push(null);
  const encounters = deal(shades, "encounters");
  if (meetAjax) encounters.splice(rooms.indexOf(ASPHODEL), 0, AJAX);
  return {
    from: FAR_BANK, depth: 1,
    stops: rooms.map((room, i) => ({
      depth: i + 1, room, kind: "shade", monsterCleared: true,
      ...(encounters[i] ? { shade: encounters[i] } : {}),
    })),
  };
}
