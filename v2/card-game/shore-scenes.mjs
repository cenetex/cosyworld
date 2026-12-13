import { frameCamera, mark, shoreCamera, trailRoutes } from "./shore-route.mjs";
import { paths as inland, sites, roadHeight } from "./shore-escort.mjs";
import { backdrop } from "./scene.mjs";

function shoreLights(station, back) {
  if (!station) return [];
  const lights = [
    [-4.85, 1.89, 4.46, 0.87],
    [-6.67, 1.44, 2.84, 0.87],
    [-5.69, 2.25, -5, 0.77],
    [-7.23, 2.81, -3.41, 0.96],
    [-2.69, 2.84, -3.88, 0.83],
  ];
  if (back) lights.push([-9.46, 2.78, -7.08, 1], [-12.65, 2.19, -6.14, 0.89]);
  return lights;
}

const pond = "./assets/pond.png";
const station = "./assets/station.png";
const yard = "./assets/shared/places/behind-station.webp";
const ship = "./assets/greek-drama/pond-ship-overlay.png";

export function sceneRegistry(regions) {
  const places = new Map(),
    ids = new Set();
  for (const region of regions) {
    if (!region.id || ids.has(region.id))
      throw Error("Duplicate or missing region id");
    ids.add(region.id);
    const { sites, paths } = region;
    const links = new Set();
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
      const key = JSON.stringify([edge.from, edge.to].sort());
      if (links.has(key) || edge.from === edge.to)
        throw Error("Invalid terrain path " + key);
      links.add(key);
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
  load: async () => (await import("./shore-forest.mjs")).buildShore,
  signal: (id, closed) => id === "pond" && !closed("attic"),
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
    departureX: 0.24,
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
  {
    from: "greek-road-thebes",
    to: "greek-courtyard",
    arrivalX: 0.31,
    points: [
      [-7, 0.34, 0.1],
      [-7.18, 0.34, -2],
      [-7.66, 0.876, -6],
      [-7.98, 1.3584, -9.6],
      [-8, 1.3584, -11.46],
    ],
  },
];
const thebanPaths = [...quayPaths, ...inland];
const trail = trailRoutes(thebanPaths);
const coast = {
  id: "theban-coast",
  pack: "greek-drama",
  sites: {
    "greek-harbor": [...dayNight(open), ...dayNight(moored)],
    "greek-road-thebes": dayNight(road),
    ...Object.fromEntries(sites.map(site => [site.id, site.art])),
  },
  paths: thebanPaths,
  camera: trail.camera,
  mark(id, leg, u, close) {
    const point = trail.mark(id, leg, u, close);
    if (leg >= quayPaths.length) point.y = roadHeight(point.x);
    return point;
  },
  load: async () => (await import("./shore-thebes.mjs")).buildThebes,
  describe({ id, world, painting, night }, covered) {
    const vessel = world.transports?.["greek-ship"];
    const docked =
      id === "greek-harbor"
        ? dayNight(moored).includes(painting)
        : !covered("greek-harbor") &&
          vessel?.phase === "docked" &&
          vessel.dock === "greek-harbor";
    const gate = (name) => {
      const art = id === name ? painting : world.packs && !covered(name) && backdrop(name, world);
      return this.sites[name].slice(2).includes(art);
    };
    return {
      docked,
      cityOpen: gate("greek-gate"),
      seventhOpen: gate("greek-seven-gates"),
      night,
      materials: {
        road: greek(road, night),
        court: this.sites["greek-courtyard"][Number(!!night)],
        stone: this.sites["greek-palace"][Number(!!night)],
        grove: this.sites["greek-cithaeron"][Number(!!night)],
        field: this.sites["greek-battlefield"][Number(!!night)],
        manor: this.sites["greek-oedipus-court"][0],
        street: this.sites["greek-cadmea-street"][0],
        harbor: greek(docked ? moored : open, night),
      },
      lights: night
        ? [
            [8.3, 2.58, -5.74, 0.9],
            [-9.58, 2, -2.9, 0.55],
            [-10.12, 3.82, -15.42, 0.94],
            [-31, 4, -14, 0.9], [-22, 3.8, -13, 0.85],
            [1, 3.9, -13, 0.82], [32, 4.4, -16, 0.92], [49, 4.7, -15, 1],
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
