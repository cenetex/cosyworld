import config from "../polynices.json" with { type: "json" };
// Each traveler meets the shade at their own stop while the grave keeps its surface address.
import { shuffleJourney } from "./journey-rooms.mjs";
import { entityActive } from "../pack-registry.mjs";
import { humanRoomAvailable } from "../human-cast.mjs";
import { AJAX, ajaxCrossing } from "./ajax-grave.mjs";
import { nameOf } from "./catalog.mjs";
import { rootHolder } from "./items.mjs";
import { runHash } from "../pack-rules.mjs";

export const { landing: LANDING, farBank: FAR_BANK, door: AETHER_DOOR, fare: FARE, fields = [] } = config?.river ?? {};
export const ASPHODEL = "greek-aether-asphodel";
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

export function riverVoyages(s, here, actor) {
  const routes = (riverRoutes[here] || []).filter(({ target }) =>
    entityActive(s, target) && humanRoomAvailable(s, actor, target));
  if (here !== LANDING) return routes;
  if (reservedFerry(s, actor))
    return routes.map(route => ({ ...route, phase: "reserved-ferry", label: "Take the seat reserved at Ajax’s grave" }));
  return s.items[FARE] && rootHolder(s, FARE) === actor && entityActive(s, FARE) ? routes : [];
}

export function ajaxReunion(s, shade) {
  const gifts = shade === AJAX && ajaxCrossing(s);
  if (!gifts?.fareBy) return null;
  const loaf = gifts.breadBy ? `Ajax breaks the loaf ${nameOf(gifts.breadBy)} left at his grave and sets half aside.` : "";
  if (!gifts.waterBy)
    return [loaf, "Ajax touches his dry lips and cups his hand for water."].filter(Boolean).join(" ");
  const water = `The water ${nameOf(gifts.waterBy)} poured at his grave has given Ajax his voice.`;
  return loaf ? `${loaf} ${water} “Did the boy get his breakfast?”`
    : `${water} He asks after his son.`;
}

const deceased = (s, id) => id === config?.shade
  ? Boolean(s.packs?.[config.pack]?.flags?.[config.buried])
  : s.actors[id]?.fate?.state === "grave";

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
