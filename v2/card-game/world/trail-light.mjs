import { currentActor } from "../human-cast.mjs";
import { isNight } from "../level-tiers.mjs";
import { LAMP_ROOM_LIMIT } from "../lamp-room-fuel.mjs";
import { packPlaces } from "../pack-registry.mjs";
import { itemPlace, shining } from "./items.mjs";

const litRoads = new Set(["greek-road-thebes", "greek-road-athens-eleusis"]);
const litClearings = new Set([
  "wilderness-mossy-crossroads", "wilderness-whispering-glade", "wilderness-mirror-tarn",
  "wilderness-cairn-pass", "wilderness-highland-monolith", "wilderness-frostpine-ridge",
]);
const exposed = new Set([
  "greek-battlefield", "greek-polynices-hollow", "greek-ajax-grave", "greek-argos-tomb",
  "greek-cithaeron-shrine", "greek-colonus", "greek-argolid-road", "greek-bird-wilderness",
  "greek-troy-beach", "greek-thrace", "greek-lemnos", "greek-scythian-crag",
  "greek-thetis", "greek-argos-sanctuary", "greek-egypt-tomb", "greek-troy",
  "willows-thicket", "willows-bank",
]);
export function unlitPath(world, place) {
  if (packPlaces[place]?.road) return !litRoads.has(place);
  if (packPlaces[place]?.packId === "wilderness") return !litClearings.has(place);
  if (place === "willows-landing" || place === "greek-ajax-landing") {
    const ship = world.transports?.["greek-ship"];
    return ship?.phase !== "docked" || ship.dock !== place;
  }
  return exposed.has(place);
}

export const lampNeeded = (world, place) =>
  ["attic", "pond", "station"].includes(place) || (isNight(world) && unlitPath(world, place));

export function nightTrailDarkness(world, actor = currentActor(world)) {
  const here = world.actors[actor]?.place;
  if (!isNight(world) || !unlitPath(world, here)) return 0;
  if (!shining(world) || world.items.cloth?.holder === "lamp" || itemPlace(world, "lamp") !== here) return 1;
  return 1 - world.items.lamp.fuelRooms / (LAMP_ROOM_LIMIT + 1);
}
