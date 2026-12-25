import { spiral } from "./spiral.mjs";
import { packDefinition } from "../rules.mjs";

const wild = packDefinition("wilderness");
const forest = packDefinition("lonely-forest");
const positions = {
  "wilderness-mossy-crossroads": [0, 11],
  "wilderness-ferns-hollow": [-13, 11],
  "wilderness-sunken-archway": [-13, 1.5],
  "wilderness-willowbrook-bridge": [12, 11],
  "wilderness-blossom-meadow": [4, 6],
  "wilderness-whispering-glade": [0, 1.5],
  "wilderness-mirror-tarn": [16, 1.5],
  "wilderness-heather-rise": [-13, -14],
  "wilderness-cairn-pass": [16, -14],
  "wilderness-highland-monolith": [-13, -25],
  "wilderness-snow-brook": [0, -25],
  "wilderness-frostpine-ridge": [16, -25],
  "forest-trail": [0, 24],
  "forest-oak": [-8.4, 25],
  "forest-garden": [-17.3, 27.55],
  "forest-cottage": [-22, 25],
};

export const valleySites = Object.entries(positions).map(([id, [x, z]]) => {
  const entry = wild.places[id] ?? forest.places[id];
  return {
    id,
    x,
    z,
    biome: entry.biome ?? "woodland",
    art: "./" + entry.backdrop,
  };
});

export const greatTree = { x: -9.1, z: 19.4, spread: 10, girth: 2.6 };
const vistas = [{ x: positions["forest-oak"][0], z: positions["forest-oak"][1], back: 3.6, up: 1.3 }];
const crossroads = "wilderness-mossy-crossroads",
  bridge = "wilderness-willowbrook-bridge";
function curl([x, z], [a, b], bend) {
  return Array.from({ length: 7 }, (_, i) => {
    const [u, v] = spiral((i + 1) / 16);
    const t = .62 * (1 - u) / 1.5 + .38 * (i + 1) / 8;
    return [x + (a - x) * t - (b - z) * v * bend, z + (b - z) * t + (a - x) * v * bend];
  });
}
const arc = (from, to, bend) => [from, to, curl(positions[from], positions[to], bend)];
const bends = [
  [
    crossroads,
    "wilderness-ferns-hollow",
    [
      [-5, 10],
      [-9, 10.5],
    ],
  ],
  [
    bridge,
    "wilderness-blossom-meadow",
    [
      [8.25, 11], [6.28, 10.85], [5.58, 10.17], [5.46, 9.46],
      [5.72, 8.05], [5.51, 6.97], [4.93, 6.31],
    ],
  ],
  arc("wilderness-whispering-glade", "wilderness-blossom-meadow", .55),
  ["wilderness-whispering-glade", "wilderness-mirror-tarn",
    [...curl([0, 1.5], [7.5, 1.5], -.16), [7.5, 1.5]]],
  [bridge, "wilderness-mirror-tarn", [[16, 11], ...curl([16, 11], [16, 1.5], .44)]],
  [crossroads, "forest-trail", [[0.92, 14], [1.42, 17], [0.55, 20]]],
  arc("forest-trail", "forest-oak", .3),
  arc("forest-oak", "forest-garden", -.5),
  arc("forest-trail", "forest-garden", -.25),
  ["wilderness-ferns-hollow", "wilderness-sunken-archway", [[-14, 7.5], [-13.9, 5.5]]],
  ["wilderness-heather-rise", "wilderness-highland-monolith", [[-16, -17], [-16.5, -19], [-13.3, -22]]],
  ["wilderness-mirror-tarn", "wilderness-cairn-pass", [[17.6, -3], [18, -6.5], [16.1, -11]]],
  ["wilderness-cairn-pass", "wilderness-frostpine-ridge", [[16.3, -17], [14.4, -20], [15, -22]]],
  ["wilderness-heather-rise", "wilderness-cairn-pass", [[-9, -15], [-5, -14], [5, -14], [10, -12.5]]],
  ["wilderness-snow-brook", "wilderness-frostpine-ridge", [[5, -25], [10, -23.5], [13, -23.5]]],
];
const contours = [
  [-25, 4.78], [-23, 4.78], [-19, 3.4], [-16, 2.28], [-12.5, 2.28],
  [-10, 1.35], [-4, 0.38], [3, 0.38], [6, 0.94], [9.5, 0.38],
  [12.5, 0.38], [17, 1.16], [19, 1.16], [23, 0.38],
];
export function grade(z) {
  for (let i = 1; i < contours.length; i++) {
    const [b, top] = contours[i];
    if (z > b) continue;
    const [a, bottom] = contours[i - 1];
    return bottom + (top - bottom) * Math.max(0, (z - a) / (b - a));
  }
  return 0.38;
}

function trails() {
  const paths = [];
  function connect(from, to) {
    if (
      !positions[from] ||
      !positions[to] ||
      paths.some((p) => p.from === to && p.to === from)
    )
      return;
    const bend = bends.find(
      ([a, b]) => (a === from && b === to) || (a === to && b === from),
    );
    const curve = !bend
      ? []
      : bend[0] === from
        ? bend[2]
        : [...bend[2]].reverse();
    const nodes = [positions[from], ...curve, positions[to]];
    const points = [];
    for (const [i, [x, z]] of nodes.entries()) {
      if (i) {
        const [px, pz] = nodes[i - 1];
        const cuts = contours.filter(([d]) => (d - z) * (d - pz) < 0);
        for (const [d, y] of z < pz ? cuts.reverse() : cuts)
          points.push([px + ((x - px) * (d - pz)) / (z - pz), y, d]);
      }
      points.push([x, grade(z), z]);
    }
    paths.push({ from, to, points, follow: true, eye: [0.3, 1.75, 4.25], vistas });
  }
  for (const { id } of valleySites)
    for (const exit of (wild.places[id] ?? forest.places[id]).exits)
      connect(id, exit);
  for (const { from, to } of wild.crossings) connect(from, to);
  return paths;
}
export const valleyPaths = trails();

const segments = valleyPaths.flatMap(({ points }) =>
  points.slice(1).map(([x, , z], i) => {
    const [a, , b] = points[i],
      dx = x - a,
      dz = z - b;
    return { a, b, dx, dz, scale: 1 / (dx * dx + dz * dz) };
  }),
);

export function trailDistance(x, z) {
  const [cottageX, cottageZ] = positions["forest-cottage"];
  let best = Math.max(0, x - cottageX) ** 2 + (z - cottageZ) ** 2;
  for (const { a, b, dx, dz, scale } of segments) {
    const u = x - a,
      v = z - b,
      t = Math.max(0, Math.min(1, (u * dx + v * dz) * scale));
    best = Math.min(best, (u - t * dx) ** 2 + (v - t * dz) ** 2);
  }
  return Math.sqrt(best);
}

export function clearance(x, z) {
  return Math.min(
    trailDistance(x, z),
    trailDistance(x, z - 1.8),
    trailDistance(x, z - 3.6),
    trailDistance(x, z - 5.4),
  );
}

export const spans = [
  { x: 0, z: -25, length: 7, style: "snow" },
  { x: 0, z: -14, length: 7, style: "arch" },
  { x: 11, z: 1.5, length: 7, style: "slate" },
  { x: 12, z: 11, length: 7 },
  { x: -13, z: -7, length: 6, north: true },
];
