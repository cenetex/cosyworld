import { effects, foliage } from "../shore-materials.mjs";
import { bankHeight as level } from "./surfaces.mjs";
import { tile } from "./relief.mjs";
import { waterLilies } from "./lilies.mjs";
import { pondBasin, woodland } from "./pond.mjs";

const stone = [0.179, 0.741, 0.741, 0.983];
const rubble = [0.207, 0.756, 0.299, 0.845];
const canopy = [0.303, 0.016, 0.64, 0.311];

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
function hills({ quad, cylinder, rock }, state, basin) {
  for (let i = -3; i < 3; i++) {
    const x = 28 * i - 11;
    wall(
      quad,
      "pond",
      x,
      x + 28,
      -31,
      -0.12,
      12.7,
      tile(canopy, i, 0),
      1.34,
      effects.sky,
    );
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
  function pine(x, z, h, wide, root) {
    if (state.back && x < -5.5 && z < -8.4) return;
    const bark = [0.252, 0.097, 0.26, 0.232];
    cylinder(
      "pond",
      [x, root - 0.13, z],
      0.13 + h * 0.7,
      h * 0.031,
      h * 0.01,
      bark,
      0.98,
      6,
    );
    const far = z < -13 || x > 6 || x < -15;
    const tiers = far ? 4 : 6;
    const sides = far ? 6 : 8;
    for (let i = 0; i < tiers; i++) {
      const y = root + h * (0.067 + (0.66 * i) / (tiers - 1)),
        r = h * wide * (1 - (i * 0.695) / (tiers - 1));
      for (let k = 0; k < sides; k++) {
        const pt = (j, l, tip) => {
          const a = ((j + i * 0.47) * Math.PI * 2) / sides;
          const radius = r * l * (0.92 + 0.25 * Math.sin(x * 2 + j * 3 + i));
          return [
            x + Math.cos(a) * radius + (0.05 * h * Math.sin(z) * i) / tiers,
            y + h * tip + 0.11 * Math.sin(7 * j + i),
            z + Math.sin(a) * radius,
          ];
        };
        quad(
          "pond",
          [
            pt(k, 0.09, 0.335),
            pt((k + 1) % sides, 0.09, 0.335),
            pt((k + 1) % sides, 1, 0),
            pt(k, 1, 0),
          ],
          [0.384, 0.075, 0.436, 0.222],
          [1.51, 1.66, 1.24, 1.08].map(
            (v) => v * (0.93 + 0.18 * Math.sin(k + i)),
          ),
          effects.pine,
        );
      }
    }
  }
  for (const [x, z, h] of [
    [-14, -1.6, 7.1],
    [-14.1, -2.93, 4.42],
    [-14.7, -4.39, 6.9],
    [-10.8, -9.54, 5.3],
    [-8.7, -10, 7.3],
    [-1.98, -6, 3.33],
    [-2.14, -7.63, 3.59],
    [-2.25, -8.39, 3.62],
  ])
    pine(x, z, h, 0.198, x > -3 ? 0.08 : 0.3);
  woodland({ quad, cylinder, rock }, basin, pine, (x, y, z, r) =>
    wall(
      quad,
      "reeds",
      x - r,
      x + r,
      z,
      y - 0.04,
      y + r,
      [0, 0, 1, 1],
      0.78,
      effects.reeds,
    ),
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

function bank({ quad, box, grid, rock }, layer, mirrorWalk, berth) {
  const right = (z) =>
    -2.4 +
    3.46 * Math.pow(Math.max(0, Math.min(1, (z - 2.48) / 4.89)), 1.45) +
    0.094 * Math.sin(3.5 * z);
  const lip = (x) =>
    7.45 +
    0.056 * Math.cos(x * 3.9) +
    0.037 * Math.sin(x * 7.6) +
    0.062 * Math.cos(x * 1.45);
  const point = (u, v) => {
    const z = 3.89 + 3.6 * v;
    const x = right(z) - 7.41 * u;
    const t = z + (lip(x) - 7.49) * v ** 5;
    return [x, level(t), t];
  };
  grid(
    "pond",
    32,
    17,
    point,
    (i, j) => {
      const s = (k) => 0.78 - (0.64 * k) / 32,
        t = (k) => 0.731 + (0.256 * k) / 17;
      return [s(i), t(j), s(i + 1), t(j + 1)];
    },
    1.2,
  );
  for (let i = 0; i < 32; i++) {
    const a = point(i / 32, 1),
      b = point((i + 1) / 32, 1);
    quad(
      "pond",
      [a, b, [b[0], -0.03, b[2] + 0.06], [a[0], -0.03, a[2] + 0.06]],
      rubble,
      0.72,
    );
  }
  for (let i = 0; i < 17; i++) {
    const a = point(0, i / 17),
      b = point(0, (i + 1) / 17);
    quad(
      "pond",
      [a, b, [b[0] + 0.15, -0.03, b[2]], [a[0] + 0.15, -0.03, a[2]]],
      rubble,
      0.86,
    );
  }
  for (let i = 0; i < 9; i++) {
    const z = 3.89 - 2.84 * i;
    grid(
      "pond",
      4,
      4,
      (u, v) => {
        const d = z - 2.84 * (1 - v);
        return [right(d) - 7.41 * u, 0.32, d];
      },
      (a, b) => {
        const s = (k) => 0.77 - (0.62 * k) / 4,
          t = (k) => 0.734 + (0.231 * (i % 2 ? 4 - k : k)) / 4;
        return [s(a), t(b), s(a + 1), t(b + 1)];
      },
      1.18,
    );
    box("pond", [-2.54, 0.14, z - 1.42], [0.54, 0.34, 2.84], rubble, 0.84);
  }
  grid(
    "pond",
    4,
    6,
    (u, v) => [-27 + 17.58 * u, 0.3, -10 + 18 * v],
    (i, j) => tile(stone, i, j),
    0.76,
  );
  grid(
    "pond",
    2,
    6,
    (u, v) => [
      -3.04 + 1.3 * u + 0.18 * Math.sin(v * 19),
      0.02 + 0.39 * (1 - u),
      -17 + 12.1 * v,
    ],
    (i, j) => tile(stone, i, j),
    0.86,
  );
  waterLilies(quad, layer("lilies"), right);
  const gravel = layer("gravel");
  for (let i = 0; i < 100; i++) {
    const x = gravel(i, 0) * 5.12 - 3.79,
      z = lip(x) + gravel(i, 1) * 0.18;
    const r = 0.016 + gravel(i, 2) ** 3 * 0.116;
    rock(
      "pond",
      [x, 0.38 * r, z],
      [r * 1.6, r, r * 1.4],
      rubble,
      0.62 + 0.57 * gravel(i, 3),
      gravel(i, 4) * 3,
    );
  }
  const scree = layer("scree");
  for (let i = 0; i < 39; i++) {
    const z = scree(i, 0) * 7.1,
      x = right(z) + 0.08 + scree(i, 1) * 0.25,
      r = 0.052 + 0.29 * scree(i, 2);
    if (berth && z + r > 5.93) continue;
    rock(
      "pond",
      [x, 0.41 * r, z],
      [r * 1.42, r, r],
      rubble,
      0.58 + 0.57 * scree(i, 3),
      scree(i, 4) * 3,
    );
  }
  for (const [x, z, r] of [
    [-3.45, 7.62, 1.33],
    [-3.48, 7.89, 1.19],
    [1.41, 7.92, .64],
    [1.14, 7.83, 0.56],
    [0.84, 7.81, 0.41],
    [-0.41, 5.96, 0.39],
    [-0.75, 5.31, 0.62],
    [-1.1, 5.33, 0.48],
    [-1.53, 4.24, 0.66],
    [-1.89, 3.57, 0.72],
    [-2, 3.26, 0.58],
    [-1.92, 2.85, 0.45],
    [-2.74, 7.48, 0.68],
    [-1.42, 7.58, 0.23],
    [0.61, 7.52, 0.64],
    [1.69, 7.73, 1.49],
    [1.9, 7.91, 1.86],
    [-2.55, 6.11, 0.71],
    [-2.93, 5.78, 0.86],
    [-1.76, 4.3, 0.57],
    [-0.55, 5.98, 0.47],
    [-0.14, 6.21, 0.46],
    [0.41, 6.81, 0.45],
    [-12.78, -6.05, 1.12],
  ]) {
    if ((mirrorWalk && x > 0 && z > 6.6) || (berth && x > -.65 && z > 5.85)) continue;
    wall(
      quad,
      "reeds",
      x - 0.72 * r,
      x + 0.72 * r,
      z,
      0.015,
      0.015 + r,
      x < 0 ? [0, 0, 1, 1] : [1, 0, 0, 1],
      1,
      effects.reeds,
    );
  }
  const rushes = layer("rushes");
  for (let i = 0; i < 28; i++) {
    const x = -3.3 - rushes(i, 0) * 2.4,
      z = -5 - rushes(i, 1) * 11;
    wall(quad, "reeds", x, x + 1.1, z, 0.29, 0.95, [0, 0, 1, 1], 0.84, effects.reeds);
  }
}

function lakeside({ box, quad, beam }, field) {
  const bough = [[-4.44, .27, 6.13], [-4.1, 2.63, 6], [-3.31, 3.83, 5.7], [-2.17, 4.02, 5.82], [-1.19, 3.87, 5.75]];
  for (let i = 1; i < bough.length; i++) {
    beam("#342839", bough[i-1], bough[i], .31 - .06 * i);
    if (i < 2) continue;
    const [x,y,z] = bough[i];
    for (let j = 0; j < 9; j++) {
      const u = x - .12*j, v = y - .19*Math.cos(4*j), w = z + .21*Math.sin(j);
      const bottom = v - .53 - .37 * Math.cos(u*9);
      const tip = [u + .2, bottom, w + .1];
      quad(foliage(j % 2 ? "#508552" : "#7b9e44"),
        [[u, y + .22, w], [u - .09, v - .18, w], tip, [u + .16, v - .13, w + .04]], undefined, [.55, .63, 1.2, .89]);
    }
  }
  const wood = "#562f34", roof = "#352940", light = { color: "#ffbc6a", effect: effects.clock };
  for (const [x, z, size] of [[3.4, -17.4, .8], [6.1, -18.9, 1.1], [9.1, -18, .87], [11.6, -20, .76]]) {
    const y = field.surface(x, z).y;
    const at = (u, v, w) => [x + u * size, y + v * size, z + w * size];
    const block = (color, u, v, w, a, b, c) =>
      box(color, at(u, v, w), [a * size, b * size, c * size]);
    block(wood, 0, .35, 0, 2.32, 2.21, 1.62);
    block(roof, 0, .06, 0, 2.58, .27, 1.96);
    block(wood, .66, 2, -.3, .33, 1.4, .36);
    block(roof, .66, 2.69, -.3, .43, .16, .46);
    for (const d of [-1, 1]) {
      quad(wood, [at(0, 1.44, .8), at(1.18*d, 1.44, .8), at(.04*d, 2.42, .8), at(0, 2.42, .8)]);
      quad(roof, [at(0, 2.46, 1.1), at(1.42*d, 1.26, 1.1), at(1.42*d, 1.26, -1), at(0, 2.46, -1)]);
      beam("#b56645", at(0, 2.46, 1.1), at(1.42*d, 1.26, 1.1), .098);
      block(light, .62*d, .93, .825, .54, .56, .05);
      block(wood, .62*d, .93, .865, .064, .6, .05);
    }
    block(light, 0, 1.76, .83, .36, .34, .06);
  }
}

export function buildBank(kit, state) {
  const basin = pondBasin(state.seed, state.campus, state.berth);
  hills(kit, state, basin);
  if (!state.berth) lakeside(kit, basin.field);
  // The reeds by the bank part where a walk or the ship's gangplank comes through them.
  bank(kit, basin.layer, state.mirrorWalk || state.berth, state.berth);
}
