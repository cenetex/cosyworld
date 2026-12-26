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

export function skyFor(build, night, id = "") {
  if (!build) return 0;
  if (build === voidWorld) return 3;
  if (build === riverWorld) return 2;
  if (build === greekWorld) return night ? 2 : 1;
  return night ? 5 : id.startsWith("willows-") ? 6 : 4;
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

const focalPoints = {
  "forest-cottage": [1.2, -1.6, 1.7], attic: [.2, -1.7, 1.8], clearing: [-.6, -1.9, 2.1],
  "greek-athens": [-.1, -1.8, 2.1], "ruby-high-library": [.5, -1.4, 2], "solar-sun-gate": [-.6, -.5, 1.9],
  "willows-camp": [1, -.9, 1.7], "elysium-observatory": [0, -1.2, 2],
};
const roomWindows = {
  attic: [[-1.64, 2.89, -2.68, 1.07, .92]],
  "ruby-high-library": [[0, 2.68, -3, 1.27, 1.33]],
  "ruby-high-cafeteria": [[-3.8, 3.19, -3, 1.05, 1.46], [3.8, 3.19, -3, 1.05, 1.46]],
  "ruby-high-greenhouse": [[0, 2.49, -4.3, 5, 1.7]],
  "boardyai-parlour": [[.46, 3.12, -2.95, 1.82, 1.34]],
};
const indoors = /^(attic|forest-cottage|theatre$|ruby-high-(?!courtyard)|ratiradio-|boardyai-)/;

export const shoreFocals = [
  [0, .65, 6.8], [-7, .65, -2], [-45, 5.62, -17.85], [-33, 4.34, -14.92], [-21, 2.46, -13.21],
  [-8, 1.36, -11.46], [0, 1.36, -11.46], [10, .51, -10.54], [21, 2.38, -14.39], [33, 4.94, -18.1],
  [44, 3.14, -15.47], [54, 3.81, -12.33], [65, 5.18, -15.76],
];

const lit = new Map();
export function stageLighting(id) {
  let mood = lit.get(id);
  if (!mood) {
    const [x, z, r] = focalPoints[id] ?? [0, -1.2, 2.3];
    const panes = new Float32Array(8), paneSize = new Float32Array(4);
    const windows = roomWindows[id] ?? [];
    windows.slice(0, 2).forEach(([wx, wy, wz, hw, hh], i) => {
      panes.set([wx, wy, wz, 1], 4 * i);
      paneSize.set([hw, hh], 2 * i);
    });
    lit.set(id, mood = { focal: new Float32Array([x, z, r, 1]), inside: indoors.test(id) ? 1 : 0, panes, paneSize });
  }
  return mood;
}
