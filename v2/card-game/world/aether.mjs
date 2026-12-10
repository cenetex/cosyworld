// A buried person keeps their surface address. Each traveler meets their own
// projection of the shade at a saved stop on a Wilderness journey.
import { shuffleJourney } from "./journey-rooms.mjs";
import { entityActive } from "../pack-registry.mjs";
import { humanRoomAvailable } from "../human-cast.mjs";
import { rootHolder } from "./items.mjs";
import { runHash } from "../pack-rules.mjs";

export const LANDING = "greek-underworld";
export const FAR_BANK = "greek-aether-bank";
export const AETHER_DOOR = "greek-aether";
export const FARE = "greek-jurors-pay";
const POLYNICES = "greek-polynices-shade";
const fields = ["greek-aether-asphodel", "greek-aether-reeds"];
export const aetherRoom = (id) => id === AETHER_DOOR || fields.includes(id);
const riverRoutes = {
  [LANDING]: [{ target: FAR_BANK, phase: "pay-ferry", label: "Cross by boat with the Obols" }],
  [FAR_BANK]: [
    { target: LANDING, phase: "return-ferry", label: "Take the return boat" },
    { target: AETHER_DOOR, phase: "enter-aether", label: "Enter Aether" },
  ],
};
export const riverPassage = (from, to) => riverRoutes[from]?.some(({ target }) => target === to) ?? false;
export const riverVoyages = (s, here, actor) => (riverRoutes[here] || []).filter(({ target }) =>
  entityActive(s, target) && humanRoomAvailable(s, actor, target) &&
  (here !== LANDING || (s.items[FARE] && rootHolder(s, FARE) === actor && entityActive(s, FARE))));

const deceased = (s, id) => id === POLYNICES
  ? Boolean(s.packs?.["greek-drama"]?.flags?.["greek-burial-performed"])
  : s.actors[id]?.fate?.state === "grave";

export function aetherShade(s, traveler) {
  const journey = s?.wilderness?.active?.[traveler];
  if (journey?.from !== FAR_BANK) return null;
  const stop = journey.stops[journey.depth - 1];
  return stop?.shade && s.actors[traveler]?.place === stop.room && deceased(s, stop.shade)
    ? stop.shade : null;
}

export function aetherJourney(s, traveler) {
  const deal = (ids, deck) => shuffleJourney([...ids],
    (key) => runHash(s, `aether:${traveler}:${s.turn}:${deck}:${key}`));
  const rooms = [AETHER_DOOR, ...deal(fields, "rooms")];
  const shades = Object.keys(s.actors).filter((id) => id !== traveler && deceased(s, id)).sort();
  while (shades.length < rooms.length) shades.push(null);
  const encounters = deal(shades, "encounters");
  return {
    from: FAR_BANK, depth: 1,
    stops: rooms.map((room, i) => ({
      depth: i + 1, room, kind: "shade", monsterCleared: true,
      ...(encounters[i] ? { shade: encounters[i] } : {}),
    })),
  };
}
