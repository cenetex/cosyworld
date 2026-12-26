import { effects } from "../shore-materials.mjs";
import { tile } from "./relief.mjs";
import { waterLilies } from "./lilies.mjs";
import { pondBasin, woodland } from "./pond.mjs";
import { edge, shore } from "./pond-shore.mjs";
import { cottages, depths, distance, pine as grow, willow } from "./pond-wood.mjs";

const stars = [0.47, 0.004, 0.66, 0.135];

export function wall(
  quad,
  material,
  x,
  X,
  z,
  bottom,
  top,
  uv,
  light = 1,
  effect = effects.base,
) {
  quad(
    material,
    [
      [x, top, z],
      [X, top, z],
      [X, bottom, z],
      [x, bottom, z],
    ],
    uv,
    light,
    effect,
  );
}
function hills(kit, state, basin) {
  const { quad } = kit;
  for (let i = -3; i < 3; i++) {
    const x = 28 * i - 11;
    wall(quad, "pond", x, x + 28, -31, -0.12, 12.7, tile(stars, i, 0), 1.05, effects.sky);
  }
  if (state.station)
    wall(
      quad,
      "station",
      0.2,
      5.12,
      -27.8,
      4.66,
      9.58,
      [0.554, 0.086, 0.702, 0.347],
      1.24,
      effects.moon,
    );
  distance(kit, basin.layer, state.berth);
  let n = 0;
  function pine(x, z, h, wide, root) {
    if (state.back && x < -5.5 && z < -8.4) return;
    grow(kit, [x, root, z], h, wide, z > -9 && x > -15 && x < 6, n++);
  }
  for (const [x, z, h] of [
    [-16.1, -1.6, 7.1],
    [-15.8, -3.4, 4.42],
    [-16.6, -5.4, 6.9],
    [-10.8, -9.54, 5.3],
    [-8.7, -10, 7.3],
    [-1.6, -6, 3.33],
    [-1.2, -7.63, 3.59],
    [-1.35, -8.99, 3.92],
  ])
    pine(x, z, h, 0.21, x > -3 ? 0.08 : 0.3);
  woodland(kit, basin, pine, (x, y, z, r) =>
    wall(quad, "reeds", x - r, x + r, z, y - 0.04, y + r, [0, 0, 1, 1], 0.6, effects.reeds),
  );
  wall(
    quad,
    "#16233f",
    -95,
    73,
    -31,
    12.7,
    47,
    undefined,
    [0.45, 0.45, 1, 1],
    effects.sky,
  );
}

export function buildBank(kit, state) {
  const basin = pondBasin(state.seed, state.campus, state.berth);
  hills(kit, state, basin);
  if (!state.berth) {
    cottages(kit, basin.field);
    willow(kit, basin.layer("willow"));
  }
  // The reeds by the bank part where a walk or the ship's gangplank comes through them.
  shore(kit, basin.layer, state);
  waterLilies(kit.quad, basin.layer("lilies"), edge);
  if (state.mirror) depths(kit, basin.layer("depths"));
  const rushes = basin.layer("rushes");
  for (let i = 0; i < 22; i++) {
    const x = -2.3 + rushes(i, 0) * 0.9,
      z = -5 - rushes(i, 1) * 11;
    wall(kit.quad, "reeds", x, x + 0.9, z, 0, 0.66, [0, 0, 1, 1], 0.7, effects.reeds);
  }
}
