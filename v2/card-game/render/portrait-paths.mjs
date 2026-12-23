import { fiberPaths } from "./fiber-paths.mjs";
import { gripPaths } from "./lamp-paths.mjs";

export function characterPaths(mesh, recipe) {
  return [
    ...portraitPaths(mesh),
    ...gripPaths(mesh),
    ...(mesh.fibers ? fiberPaths(mesh, recipe) : []),
  ];
}

const run = (start, step, count) => Array.from({ length: count }, (_, i) => start + step * i);
const eyes = [["R", 0], ["L", 603]].map(([side, shift]) => ({
  side,
  lash: [...run(3164 + shift, 6, 8), 3211 + shift],
  water: run(3212 + shift, 2, 9),
  crease: run(3231 + shift, 2, 9),
}));

function portraitDepth(positions, i) {
  const k = i * 3;
  return (
    0.51376706 * positions[k] +
    0.13947167 * positions[k + 1] +
    0.84651702 * positions[k + 2]
  );
}

export function portraitPaths(mesh) {
  const { positions } = mesh;
  if (!positions || positions.length < 4491 * 3) return [];
  const out = [];
  function paint(id, points, width, color, opacity, pressure) {
    const line = {
      id: "face." + id,
      kind: "face",
      points: [...points],
      width,
      color,
      opacity,
    };
    if (pressure) line.pressure = pressure;
    out.push(line);
  }
  const cyclops =
    portraitDepth(positions, 3181) - portraitDepth(positions, 3784) > 0.03;
  for (const eye of eyes) {
    if (cyclops && eye.side === "L") continue;
    const id = eye.side + ".";
    paint(id + "lash", eye.lash, 1.7, "#1b0e1c", 0.9, [0.1, 0.4, 0.6, 0.8, 0.95, 1, 0.9, 0.7, 0.05]);
    paint(id + "water", eye.water, 1.4, "#4a1e28", 0.7, [0.04, 0.3, 0.6, 0.12, 0.7, 0.95, 0.2, 0.9, 0.05]);
    paint(id + "crease", eye.crease, 1.4, "#7a3a3c", 0.7, [0.05, 0.5, 0.8, 1, 1, 0.9, 0.7, 0.4, 0.04]);
  }
  paint(
    "lip.seam",
    [
      2491, 2493, 2492, 2494, 2496, 2498, 2500, 2502, 2504, 2506, 2508, 2510,
      2512, 2514, 2515, 2517, 2518,
    ],
    2.45,
    "#401a2a",
    0.91,
    [
      0.18, 0.86, 1, 0.97, 0.91, 0.75, 0.66, 0.44, 0.34, 0.26, 0.37, 0.64, 0.77,
      0.96, 1, 0.72, 0.1,
    ],
  );
  paint("lip.corner.R", [2669, 2671, 2670, 2673, 2676], 1.5, "#562331", 0.76);
  paint("lip.corner.L", [2686, 2688, 2687, 2689], 1.5, "#562331", 0.76);
  paint(
    "lip.glint",
    [2735, 2748, 2750, 2760, 2759, 2767, 2781],
    1.55,
    "#ffdeae",
    0.89,
  );
  return out;
}
