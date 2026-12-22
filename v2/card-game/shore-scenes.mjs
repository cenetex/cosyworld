import { fogAt } from "./black-fog.mjs";
import { streetLamps } from "./landscape/cadmean-wall.mjs";
import { grade, valleySites, valleyPaths } from "./landscape/valley.mjs";
import { currentActor, exits } from "./rules.mjs";
import { quayHeight } from "./landscape/surfaces.mjs";
import { frameCamera, groupClose, mark, projectFoot, shoreCamera, trailRoutes } from "./shore-route.mjs";
import { paths as inland, sites, roadHeight } from "./shore-escort.mjs";
import { backdrop } from "./scene.mjs";

export function stationDoors(world, closed) {
  const routes = world?.actors && world.items && world.packs
    ? exits(world, "behind-station", currentActor(world)) : [];
  return {
    parlour: routes.includes("boardyai-parlour") && !closed?.("boardyai-parlour"),
    kitchen: routes.includes("ratiradio-staff-kitchen") && !closed?.("ratiradio-staff-kitchen"),
  };
}

function shoreLights(station, back, doors) {
  if (!station) return [];
  const lights = [
    [-4.85, 1.89, 4.46, 0.87],
    [-6.67, 1.44, 2.84, 0.87],
    [-5.69, 2.25, -5, 0.77],
    [-7.23, 2.81, -3.41, 0.96],
    [-2.69, 2.84, -3.88, 0.83],
  ];
  if (back) {
    lights.push([-9.46, 2.78, -7.08, doors.kitchen ? 1.55 : 1], [-12.65, 2.19, -6.14, .89]);
    if (doors.parlour) lights.push([-10.94, 1.38, -7.58, 1.14]);
  }
  return lights;
}

const pond = "./assets/pond.png";
const station = "./assets/station.png";
const yard = "./assets/shared/places/behind-station.webp";
const staff = "./assets/ratiradio/behind-station-staff-open.webp";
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
  sites: { pond: [pond], station: [station], "behind-station": [yard, staff] },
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
  describe({ id, overlay, world }, covered, closed = covered) {
    const stationKnown = id !== "pond" || !covered("station");
    const behind = id === "behind-station" || !covered("behind-station");
    const mirror = !covered("attic");
    const doors = stationDoors(behind ? world : null, closed);
    return {
      seed: world?.run?.seed ?? 143,
      station: stationKnown,
      back: behind,
      doors,
      mirror,
      ship: !!overlay,
      materials: {
        pond,
        station,
        yard,
        parlour: "./assets/boardyai/parlour.png",
        kitchen: "./assets/ratiradio/staff-kitchen.webp",
        ship,
        reeds: "./assets/staging/pond-reeds.webp",
      },
      lights: shoreLights(stationKnown, behind, doors),
      water: [0.032, 0.081, 0.139, 0.59],
      air: [0.21, 0.284, 0.41, 0.16],
    };
  },
};
function quayPoint(x, z) {
  return [x, quayHeight(z), z];
}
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
    follow: true,
    points: [
      quayPoint(0, 6.8),
      quayPoint(-2.7, 6.8),
      quayPoint(-3.4, 6.64),
      quayPoint(-5.74, 5.55),
      quayPoint(-6.13, 5.22),
      quayPoint(-6.38, 4.65),
      quayPoint(-7, 0.1),
    ],
  },
  {
    from: "greek-road-thebes",
    to: "greek-courtyard",
    arrivalX: 0.31,
    points: [
      quayPoint(-7, 0.1),
      quayPoint(-7.18, -2),
      quayPoint(-7.66, -6),
      quayPoint(-7.98, -9.6),
      quayPoint(-8, -11.46),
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
  camera(shot, w, h, floor) {
    const camera = trail.camera(shot, w, h, floor);
    const point = trail.mark("vale", shot.leg, shot.u);
    const foot = projectFoot(point, camera, w, h, floor);
    const span = 1.29 - .43 * groupClose(w, h, floor);
    const depth = camera[2] - point.z;
    const wide = Math.max(depth, depth * foot.pixels * span / (w * .207));
    camera[2] = point.z + wide;
    const pixel = foot.pixels * depth / wide;
    camera[0] = Math.max(camera[0], point.x + 3 * span - .347 * w / pixel);
    if (shot.leg === 0) camera[0] = Math.min(camera[0], point.x + 1.96);
    return camera;
  },
  mark(id, leg, u, close) {
    const point = trail.mark(id, leg, u, close);
    if (leg >= quayPaths.length) point.y = roadHeight(point.x);
    return point;
  },
  load: async () => (await import("./shore-thebes.mjs")).buildThebes,
  describe({ id, world, painting, night, traveler }, covered, closed = covered) {
    const room = "greek-jocasta-rooms";
    const jocasta = id === "greek-oedipus-court" && world.actors && world.items && world.packs && !closed(room) &&
      exits(world, id, traveler ?? currentActor(world)).includes(room) && backdrop(room, world, covered);
    const vessel = world.transports?.["greek-ship"];
    const docked =
      id === "greek-harbor"
        ? dayNight(moored).includes(painting)
        : !covered("greek-harbor") &&
          vessel?.phase === "docked" &&
          vessel.dock === "greek-harbor";
    const here = sites.find(site => site.id === id)?.x ?? 0;
    const street = streetLamps.map(([x, y, z, power]) => [x + sites[9].x, y + sites[9].y, z + sites[9].z, power]);
    const gate = (name) => {
      const art = id === name ? painting : world.packs && !covered(name) && backdrop(name, world);
      return this.sites[name].slice(2).includes(art);
    };
    return {
      docked,
      doors: { jocasta },
      quayLamp: [0.685, 0.815, 6.26],
      cityOpen: gate("greek-gate"),
      seventhOpen: gate("greek-seven-gates"),
      night,
      materials: { skyline: greek(open, night) },
      lights: night
        ? [
            [20.8, 2.58, -5.74, 0.9],
            [-9.58, 2, -2.9, 0.55],
            [-10.12, 3.82, -15.42, 0.94],
            ...sites.filter(site => ["greek-sanctuary", "greek-palace", "greek-gate", "greek-seven-gates", "greek-oedipus-court"].includes(site.id))
              .map(({ x, y, z }) => [x + 1, y + 2.22, z - 2.36, .94]),
            ...street,
          ].sort((a, b) => Math.abs(a[0] - here) - Math.abs(b[0] - here))
        : [],
      dusk: street,
      seed: world.run?.seed ?? 143,
    };
  },
};

export function sceneLights(style, camera, time, hour = 12) {
  const { lights, quayLamp, dusk } = style;
  const lit = !style.night && dusk ? fogAt(hour) : 0;
  if (lit) return dusk.map(([x, y, z, power]) => [x, y, z, power * 2.2 * lit]);
  if (!quayLamp || !style.night || camera[2] < -5) return lights;
  const flame = 1.16 + 0.045 * Math.sin(3.1 * time) + 0.03 * Math.sin(7.3 * time);
  return [...lights.slice(0, 7), [...quayLamp, flame]];
}

const valley = {
  id: "wilderness-valley",
  pack: "wilderness",
  sites: Object.fromEntries(valleySites.map(({ id, art }) => [id, [art]])),
  paths: valleyPaths,
  ...trailRoutes(valleyPaths),
  load: async () => (await import("./shore-valley.mjs")).buildValley,
  describe({ id, world, night }, covered) {
    const seen = valleySites
      .map((s) => s.id)
      .filter((k) => k === id || !covered(k));
    return {
      seed: world?.run?.seed ?? 143,
      night,
      seen,
      materials: {
        ridge: "./assets/wilderness/frostpine-ridge.webp",
        earth: "./assets/wilderness/mirror-tarn.webp",
      },
      lights: [
        ["wilderness-mossy-crossroads", -1.79, 2.17, 8.94],
        ["wilderness-whispering-glade", -1.8, 2.1, -0.39],
        ["wilderness-cairn-pass", 18.53, grade(-15.8) + 1.81, -15.8],
        ["wilderness-frostpine-ridge", 13.8, grade(-26.7) + 1.72, -26.7],
        ["forest-cottage", -19.14, 2.18, 22.49],
      ]
        .filter(([key]) => seen.includes(key))
        .map(([, x, y, z]) => [x, y, z, night ? 1.3 : 0.21]),
    };
  },
};
export const scenes = sceneRegistry([forest, coast, valley]);
export function shorePlace(input) {
  const { id, painting, blocked, overlay } = input;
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

export function valleyJourney(from, to) {
  if (scenes.get(from)?.region !== valley || scenes.get(to)?.region !== valley || from === to) return null;
  const direct = sceneLink(from, to);
  if (direct) return direct;
  const [start, end] = [from, to].sort();
  const pending = new Map([[start, { length: 0, points: [] }]]);
  const settled = new Set();
  while (pending.size) {
    const [id, leg] = [...pending].reduce((a, b) => a[1].length <= b[1].length ? a : b);
    if (id === end) {
      const journey = { from: start, to: end, points: leg.points, eye: valley.paths[0].eye, follow: true };
      const paths = [...valley.paths, journey];
      return {
        leg: paths.length - 1,
        reverse: start !== from,
        trail: { ...valley, paths, ...trailRoutes(paths) },
      };
    }
    pending.delete(id);
    settled.add(id);
    for (const [index, edge] of valley.paths.entries()) {
      const reverse = edge.to === id;
      if (!reverse && edge.from !== id) continue;
      const next = reverse ? edge.from : edge.to;
      if (settled.has(next)) continue;
      const length = leg.length + valley.mark("vale", index, 0).length;
      if (pending.has(next) && pending.get(next).length <= length) continue;
      const segment = reverse ? [...edge.points].reverse() : edge.points;
      const points = [...leg.points, ...segment.slice(leg.points.length ? 1 : 0)];
      pending.set(next, { length, points });
    }
  }
  return null;
}
