import { riverWorld } from "./river-world.mjs";
import { greekWorld } from "./greek-world.mjs";
import { voidWorld } from "./void-world.mjs";
import { roomsWorld } from "./rooms-world.mjs";
import { archiveWorld } from "./archive-world.mjs";
import { woodlandWorld } from "./woodland-world.mjs";
import { homeWorld } from "./home-world.mjs";

export function sceneBuilder(id) {
  if (id === "pond") return null;
  if (id === "greek-underworld" || id === "greek-aether" || id === "greek-aether-bank" ||
      id === "greek-aether-asphodel" || id === "greek-aether-reeds") return riverWorld;
  if (id.startsWith("greek-")) return greekWorld;
  if (id.startsWith("elysium-")) return voidWorld;
  if (/^(hoppycat-|solar-|clearing$)/.test(id)) return archiveWorld;
  if (/^(wilderness-|forest-(?!cottage)|willows-|hill$)/.test(id)) return woodlandWorld;
  if (/^(ruby-high-|ratiradio-|boardyai-|theatre$|train$|pavilion$|loft$)/.test(id)) return roomsWorld;
  if (["attic", "forest-cottage", "station", "behind-station", "glasshouse", "belfry"].includes(id))
    return homeWorld;
  throw Error("Missing stage for " + id);
}

export function skyFor(build, night) {
  if (!build) return 0;
  if (build === voidWorld) return 3;
  if (build === riverWorld) return 2;
  if (build === greekWorld) return night ? 2 : 1;
  return night ? 5 : 4;
}

const openCourts = new Set([
  "clearing", "ruby-high-courtyard",
  "hoppycat-signal-jetty", "hoppycat-concordance-tidelands", "hoppycat-halfway-tea-garden",
  "solar-sun-gate", "solar-practice-court", "solar-cloud-landing", "solar-bell-court",
]);

export function distanceHaze(id, { exposure, weather }) {
  const build = sceneBuilder(id);
  if (id === "greek-aether-asphodel") return .78;
  if (exposure === "shelter" || exposure === "underground") return 0;
  if (build === greekWorld) {
    if (!["coast", "open", "grove", "court"].includes(exposure)) return 0;
    if (/palace|rooms|corinth|pherae|crag/.test(id)) return 0;
  } else if (build !== woodlandWorld && !openCourts.has(id)) return 0;
  if (/snow|frost/.test(id)) return 0.32;
  if (weather === "mist") return 1.22;
  if (weather === "rain") return 1.02;
  return weather === "cloud" ? 0.89 : 0.78;
}
