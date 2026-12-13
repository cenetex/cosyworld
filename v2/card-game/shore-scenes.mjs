import { frameCamera, mark, shoreCamera, trailRoutes } from "./shore-route.mjs";
import { buildShore, shoreLights } from "./shore-forest.mjs";
import { buildThebes } from "./shore-thebes.mjs";

const pond = "./assets/pond.png";
const station = "./assets/station.png";
const yard = "./assets/shared/places/behind-station.webp";
const ship = "./assets/greek-drama/pond-ship-overlay.png";

export function sceneRegistry(regions) {
  const places = new Map();
  for (const region of regions) {
    const { sites, paths } = region;
    for (const [id, art] of Object.entries(sites)) {
      if (places.has(id) || !art.length)
        throw Error("Invalid terrain site " + id);
      const index = paths.findIndex(
        (edge) => edge.from === id || edge.to === id,
      );
      if (index < 0) throw Error("Missing camera for " + id);
      const leg = index,
        u = Number(paths[index].from !== id);
      places.set(id, { id, region, art, leg, u });
    }
    for (const edge of paths) {
      if (!Object.hasOwn(sites, edge.from) || !Object.hasOwn(sites, edge.to))
        throw Error("Unknown terrain endpoint " + edge.to);
    }
  }
  return places;
}

const forest = {
  id: "reflected-shore",
  pack: "hub",
  sites: { pond: [pond], station: [station], "behind-station": [yard] },
  overlays: { pond: [ship] },
  paths: [
    { from: "pond", to: "station" },
    { from: "station", to: "behind-station" },
  ],
  mark,
  camera(shot, w, h, floor) {
    return frameCamera(shoreCamera(shot.leg + shot.u), w, h, floor, shot);
  },
  build: buildShore,
  describe({ id, overlay }, covered) {
    const stationKnown = id !== "pond" || !covered("station");
    const behind = id === "behind-station" || !covered("behind-station");
    const mirror = !covered("attic");
    return {
      station: stationKnown,
      back: behind,
      mirror,
      ship: !!overlay,
      materials: {
        pond,
        station,
        yard,
        ship,
        reeds: "./assets/staging/pond-reeds.webp",
      },
      lights: shoreLights(stationKnown, behind),
      water: [0.032, 0.081, 0.139, 0.59],
      air: [0.21, 0.284, 0.41, 0.16],
    };
  },
};
const greek = (file, night = false) =>
  "./assets/greek-drama/" + file + (night ? "-night" : "") + ".webp";
const dayNight = (file) => [greek(file), greek(file, true)];
const road = "theban-harbor-road",
  open = "harbor-open-berth",
  moored = "harbor-ship-at-berth";
const quayPaths = [
  {
    from: "greek-harbor",
    to: "greek-road-thebes",
    points: [
      [0, 0.34, 6.8],
      [-2.7, 0.34, 6.8],
      [-3.4, 0.34, 6.64],
      [-5.74, 0.34, 5.55],
      [-6.13, 0.34, 5.22],
      [-6.38, 0.34, 4.65],
      [-7, 0.34, 0.1],
    ],
  },
];
const coast = {
  id: "theban-coast",
  pack: "greek-drama",
  sites: {
    "greek-harbor": [...dayNight(open), ...dayNight(moored)],
    "greek-road-thebes": dayNight(road),
  },
  paths: quayPaths,
  ...trailRoutes(quayPaths),
  build: buildThebes,
  describe({ id, world, painting, night }, covered) {
    const vessel = world.transports?.["greek-ship"];
    const docked =
      id === "greek-harbor"
        ? dayNight(moored).includes(painting)
        : !covered("greek-harbor") &&
          vessel?.phase === "docked" &&
          vessel.dock === "greek-harbor";
    return {
      docked,
      night,
      materials: {
        road: greek(road, night),
        harbor: greek(docked ? moored : open, night),
      },
      lights: night
        ? [
            [8.3, 2.58, -10.2, 0.9],
            [-9.58, 2, -2.9, 0.55],
          ]
        : [],
      water: night ? [0.036, 0.094, 0.184, 0.95] : [0.027, 0.302, 0.52, 1.5],
      air: night ? [0.192, 0.247, 0.42, 0.21] : [0.61, 0.79, 0.98, 0.084],
    };
  },
};

export const scenes = sceneRegistry([forest, coast]);
export function shorePlace({ id, painting, blocked, overlay }) {
  const site = scenes.get(id);
  return Boolean(
    site &&
      !blocked &&
      site.art.includes(painting) &&
      (!overlay || site.region.overlays?.[id]?.includes(overlay)),
  );
}
export function sceneLink(from, to) {
  const a = scenes.get(from),
    b = scenes.get(to);
  if (!a || a.region !== b?.region || from === to) return null;
  const leg = a.region.paths.findIndex(
    (p) => (p.from === from && p.to === to) || (p.to === from && p.from === to),
  );
  if (leg < 0) return null;
  return { leg, reverse: a.region.paths[leg].to === from };
}
