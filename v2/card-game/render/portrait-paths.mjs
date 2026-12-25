import { fiberPaths } from "./fiber-paths.mjs";
import { gripPaths } from "./lamp-paths.mjs";

export function characterPaths(mesh, recipe) {
  return [
    ...portraitPaths(mesh),
    ...gripPaths(mesh),
    ...(mesh.fibers ? fiberPaths(mesh, recipe) : []),
  ];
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
  paint(
    "lip.seam",
    [
      2491, 2493, 2492, 2494, 2496, 2498, 2500, 2502, 2504, 2506, 2508, 2510,
      2512, 2514, 2515, 2517, 2518,
    ],
    1.5,
    "#401a2a",
    0.91,
    [
      0.18, 0.86, 1, 0.97, 0.91, 0.75, 0.66, 0.44, 0.34, 0.26, 0.37, 0.64, 0.77,
      0.96, 1, 0.72, 0.1,
    ],
  );
  paint(
    "lip.glint",
    [2735, 2748, 2750, 2760, 2759, 2767, 2781],
    1.1,
    "#ffdeae",
    0.89,
  );
  return out;
}
