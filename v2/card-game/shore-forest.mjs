import { bankHeight as level, station, yard } from "./landscape/surfaces.mjs";

const plank = [0.146, 0.664, 0.89, 0.966];
const oak = [0.091, 0.238, 0.112, 0.509];
const cedar = [0.712, 0.171, 0.753, 0.533];
const slate = [0.13, 0.749, 0.86, 0.973];
const rubble = [0.207, 0.756, 0.299, 0.845];
const stone = [0.179, 0.741, 0.741, 0.983];
const canopy = [0.303, 0.016, 0.64, 0.311];

function wall(quad, material, x, X, z, bottom, top, uv, light = 1, effect = 0) {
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
function tile(rect, i, j) {
  const [a, b, c, d] = rect;
  return [i % 2 ? c : a, j % 2 ? d : b, i % 2 ? a : c, j % 2 ? b : d];
}
function hills({ quad, cylinder }, state) {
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
      5,
    );
    wall(
      quad,
      "pond",
      x,
      x + 28,
      -31,
      12.7,
      47,
      tile([0.303, 0, 0.64, 0.016], i, 0),
      1.19,
      5,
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
      6,
    );
  const pine = (x, z, h, wide) => {
    const bark = [0.252, 0.097, 0.26, 0.232];
    cylinder("pond", [x, 0, z], h * 0.7, h * 0.031, h * 0.01, bark, 0.98, 6);
    for (let i = 0; i < 6; i++) {
      const y = h * (0.067 + 0.132 * i),
        r = h * wide * (1 - i * 0.139);
      for (let k = 0; k < 8; k++) {
        const pt = (j, l, tip) => {
          const a = ((j + i * 0.47) * Math.PI) / 4;
          const radius = r * l * (0.92 + 0.18 * Math.sin(x * 2 + j * 3 + i));
          return [
            x + Math.cos(a) * radius,
            y + h * tip + 0.11 * Math.sin(7 * j + i),
            z + Math.sin(a) * radius,
          ];
        };
        quad(
          "pond",
          [
            pt(k, 0.09, 0.335),
            pt((k + 1) % 8, 0.09, 0.335),
            pt((k + 1) % 8, 1, 0),
            pt(k, 1, 0),
          ],
          [0.384, 0.075, 0.436, 0.222],
          [1.51, 1.66, 1.24, 1.08].map(
            (v) => v * (0.93 + 0.18 * Math.sin(k + i)),
          ),
          7,
        );
      }
    }
  };
  for (let i = 0; i < 48; i++) {
    const x = -28 + i * 1.19,
      z = -18.6 + 1.91 * Math.sin(i * 7.3);
    const gap = Math.min(1, Math.abs(x + 0.5) / 11.6);
    const height = 1.31 + (5.17 + 1.68 * Math.sin(i * 5.11)) * gap;
    pine(x, z, height, 0.285 + 0.075 * Math.sin(i * 3.3));
  }
  for (const [x, z, h] of [
    [-14, -1.6, 7.1],
    [-14.1, -2.93, 4.42],
    [-14.7, -4.39, 6.9],
    [-10.8, -10.7, 5.3],
    [-8.7, -10, 7.3],
    [-1.98, -6, 3.33],
    [-1.38, -7.63, 3.59],
    [-2.25, -8.39, 3.62],
    [9.22, -2.14, 6.45],
    [8.28, -2.36, 4.53],
    [10.21, -1.31, 5.11],
    [7.49, -4.04, 3.57],
    [8.63, -4.2, 4.35],
    [6.45, -6.91, 2.7],
    [6.97, -7.8, 3.45],
    [10.11, -6.94, 5.22],
    [12.1, -1, 8.19],
  ])
    pine(x, z, h, 0.198);
}
function bank({ quad, box, grid, rock }, state) {
  let seed = 143;
  const roll = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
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
    14,
    4,
    (u, v) => [
      -32 + 65 * u,
      0.09 + 1.83 * (1 - v) ** 2,
      -26 + 10.9 * v + 0.86 * Math.sin(12 * u),
    ],
    (i, j) => tile(stone, i, j),
    0.89,
  );
  grid(
    "pond",
    5,
    6,
    (u, v) => [
      6.62 + 9.11 * u + 2.1 * v - 0.48 * Math.cos(v * 11),
      0.07 + 1.32 * u,
      -16.7 + 16.84 * v,
    ],
    (i, j) => tile(stone, i, j),
    0.86,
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
  for (let i = 0; i < 100; i++) {
    const x = roll() * 5.12 - 3.79,
      z = lip(x) + roll() * 0.18;
    const r = 0.016 + roll() ** 3 * 0.116;
    rock(
      "pond",
      [x, 0.025 + 0.34 * r, z],
      [r * 1.6, r, r * 1.4],
      rubble,
      0.62 + 0.57 * roll(),
      roll() * 3,
    );
  }
  for (let i = 0; i < 39; i++) {
    const z = roll() * 7.1,
      x = right(z) + 0.08 + roll() * 0.25,
      r = 0.052 + 0.29 * roll();
    rock(
      "pond",
      [x, 0.11, z],
      [r * 1.42, r, r],
      rubble,
      0.58 + 0.57 * roll(),
      roll() * 3,
    );
  }
  for (const [x, z, r] of [
    [-3.45, 7.62, 1.33],
    [-3.48, 7.89, 1.19],
    [1.41, 7.92, 1.06],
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
      1,
    );
  }
  for (let i = 0; i < 28; i++) {
    const x = -3.3 - roll() * 2.4,
      z = -5 - roll() * 11;
    wall(quad, "reeds", x, x + 1.1, z, 0.29, 0.95, [0, 0, 1, 1], 0.84, 1);
  }
  for (let i = 0; i < 70; i++) {
    const u = i / 70;
    const x = -11.3 + u * 27.6,
      z = -13.9 - 3 * roll();
    const s = 0.6 + roll() * 0.94;
    wall(
      quad,
      "reeds",
      x - s,
      x + s,
      z,
      0.015,
      0.015 + s,
      [0, 0, 1, 1],
      0.67,
      1,
    );
  }
  if (state.ship)
    wall(
      quad,
      "ship",
      -0.55,
      3.81,
      1.4,
      0.014,
      3.24,
      [0.409, 0.0, 0.695, 0.386],
      1.27,
      2,
    );
}
function lookingGlass({ quad, rock }) {
  const x = 4.04,
    y = 1.97,
    z = 0.18;
  const slice = (i, r, d = 0) => {
    const a = (i * Math.PI) / 36;
    return [
      [x + 0.873 * r * Math.sin(a), y + 1.82 * r * Math.cos(a), z + d],
      [0.722 + 0.0368 * r * Math.sin(a), 0.182 - 0.134 * r * Math.cos(a)],
    ];
  };
  for (let i = 0; i < 72; i++) {
    const [p, uv] = slice(i, 1),
      [q, v] = slice(i + 1, 1);
    const [r, w] = slice(i, 1.105),
      [s, t] = slice(i + 1, 1.105);
    const [a, u] = slice(i, 1.105, -0.129),
      [b, j] = slice(i + 1, 1.105, -0.129);
    quad(
      "pond",
      [p, q, [x, y, z], [x, y, z]],
      [uv, v, [0.722, 0.182], [0.722, 0.182]],
      1.05,
      3,
    );
    quad("pond", [r, s, q, p], [w, t, v, uv], 1.69);
    quad("pond", [a, b, s, r], [u, j, t, w], 0.86);
  }
  for (let i = 0; i < 31; i++) {
    const d = Math.sin(i * 4.587) * 1.56,
      r = 0.13 + 0.2 * (1 + Math.cos(i * 8.71));
    rock(
      "pond",
      [x + d, 0.04, z + 0.51 * Math.sin(2 * i)],
      [r, 0.73 * r, r],
      rubble,
      0.63 + 0.44 * Math.sin(i) ** 2,
      i * 2,
    );
  }
}
function foundation(
  grid,
  material,
  { left, right, back, front, floor },
  uv,
  light,
) {
  grid(
    material,
    1,
    2,
    (u, v) => [left + (right - left) * u, floor, back + (front - back) * v],
    (_, j) => tile(uv, 0, j),
    light,
  );
}
function platform({ quad, box, beam, grid }) {
  const timber = (p, size, k = 1) => box("station", p, size, oak, k);
  const post = (x, z) => timber([x, 2.04, z], [0.18, 3.39, 0.19]);
  foundation(grid, "station", station, plank, 1.05);
  timber(
    [
      (station.left + station.right) / 2,
      station.floor - 0.152,
      station.front - 0.055,
    ],
    [station.right - station.left, 0.304, 0.11],
    0.86,
  );
  timber(
    [-5.435, station.step - 0.085, (station.front + station.toe) / 2],
    [3.49, 0.17, station.toe - station.front],
    1.33,
  );
  for (const x of [-7.99, -2.57]) {
    for (const z of [-0.71, -4.21]) {
      post(x, z);
      timber([x, 0.744, z], [0.264, 0.302, 0.256], 0.82);
      beam(
        "station",
        [x, 2.58, z],
        [x + (x < -5 ? -0.88 : 0.88), 3.5, z],
        0.141,
        oak,
      );
    }
    timber([x, 3.56, -2.4], [0.195, 0.28, 4.92]);
  }
  for (const z of [-0.69, -4.21]) {
    timber([-5.43, 3.48, z], [6.54, 0.22, 0.208]);
    beam("station", [-5.48, 4.68, z], [-8.98, 3.39, z], 0.155, oak, 0.84);
    beam("station", [-5.48, 4.68, z], [-1.91, 3.39, z], 0.155, oak, 0.84);
  }
  for (const x of [-9.1, -1.77]) {
    quad(
      "yard",
      [
        [-5.48, 4.71, -4.83],
        [x, 3.43, -4.83],
        [x, 3.43, 0.16],
        [-5.48, 4.71, 0.16],
      ],
      [0.4, 0.192, 0.615, 0.271],
      0.93,
    );
    timber([x, 3.39, -2.335], [0.18, 0.155, 5.05]);
  }
  wall(
    quad,
    "station",
    -8.73,
    -2.08,
    -4.16,
    3.43,
    4.04,
    [0.333, 0, 0.725, 0.104],
    0.95,
  );
  wall(
    quad,
    "station",
    -8.38,
    -6.36,
    -4.19,
    0.605,
    3.56,
    [0.181, 0.064, 0.365, 0.555],
    1.12,
  );
  quad(
    "station",
    [
      [-8.28, 3.45, 0.05],
      [-8.28, 3.45, -4.22],
      [-8.28, 0.32, -4.22],
      [-8.28, 0.32, 0.05],
    ],
    [0.006, 0.094, 0.19, 0.677],
    1.1,
  );
  quad(
    "yard",
    [
      [-8.47, 3.45, -4.22],
      [-8.47, 3.45, 0.05],
      [-8.47, 0.32, 0.05],
      [-8.47, 0.32, -4.22],
    ],
    [0.696, 0.438, 0.84, 0.674],
    0.78,
  );
  for (const z of [-0.03, -2.44, -4.2])
    timber([-8.37, 1.933, z], [0.27, 3.23, 0.151]);
  timber([-7.4, 1.074, -3.6], [1.66, 0.085, 0.47], 1.43);
  timber([-7.4, 1.29, -3.8], [1.66, 0.332, 0.09], 1.21);
  for (const x of [-8.04, -6.76])
    timber([x, 0.835, -3.58], [0.084, 0.466, 0.33], 0.81);
  for (let i = 0; i < 6; i++) {
    const z = -4.32 - 2.21 * i;
    timber([-6.11, 0.487, z - 1.105], [2.2, 0.241, 2.21]);
    post(-5.31, z - 0.57);
    timber([-6.34, 3.23, z - 1.105], [2.77, 0.167, 2.21]);
  }
  for (const x of [-4.71, -3.51])
    box(
      "station",
      [x, 0.384, -11.44],
      [0.062, 0.114, 14.73],
      [0.591, 0.432, 0.605, 0.504],
      1.65,
    );
  for (let i = 0; i < 26; i++)
    timber([-4.11, 0.352, -4.37 - 0.53 * i], [1.78, 0.068, 0.133], 0.75);
}
function courtyard({ quad, box, beam, grid }) {
  foundation(grid, "yard", yard, [0.16, 0.713, 0.843, 0.992], 0.86);
  wall(
    quad,
    "yard",
    -13.34,
    -8.16,
    -7.67,
    0.341,
    4.13,
    [0.222, 0.173, 0.662, 0.69],
    1.02,
  );
  wall(
    quad,
    "yard",
    -16.63,
    -13.29,
    -7.76,
    0.34,
    5.56,
    [0.002, 0, 0.231, 0.69],
  );
  wall(
    quad,
    "yard",
    -8.18,
    -5.52,
    -7.92,
    0.32,
    3.06,
    [0.66, 0.315, 0.87, 0.692],
    0.84,
  );
  beam(
    "station",
    [-16.69, 4.37, -7.69],
    [-15.06, 5.76, -7.69],
    0.19,
    oak,
    1.07,
  );
  beam("station", [-15.06, 5.76, -7.69], [-12.7, 4.13, -7.69], 0.19, oak, 1.07);
  box("yard", [-10.41, 0.386, -7.285], [3.95, 0.132, 0.757], slate, 0.76);
  for (const x of [-13.22, -11.86, -10.29, -8.26])
    box("station", [x, 1.832, -7.579], [0.119, 2.92, 0.143], oak, 1.02);
  box("station", [-10.78, 3.31, -7.48], [5.43, 0.132, 0.339], oak, 1.44);
  quad(
    "yard",
    [
      [-13.61, 4.26, -7.9],
      [-8.13, 4.26, -7.9],
      [-8.13, 3.368, -7.19],
      [-13.61, 3.368, -7.19],
    ],
    [0.297, 0.191, 0.599, 0.284],
  );
  box(
    "yard",
    [-11.46, 4.32, -8.03],
    [0.36, 1.09, 0.47],
    [0.397, 0.006, 0.43, 0.15],
  );
  beam("station", [-9.45, 3.29, -7.124], [-9.45, 2.86, -7.124], 0.026, oak);
  box(
    "yard",
    [-8.16, 0.67, -6.42],
    [0.84, 0.7, 0.61],
    [0.846, 0.556, 0.919, 0.669],
  );
}
function lampPost({ box, beam }, [x, y, z]) {
  if (z > 1)
    box("station", [x, (y + 0.165) / 2, z], [0.079, y - 0.343, 0.079], cedar);
  box("#ffc776", [x, y, z], [0.125, 0.222, 0.125], undefined, 1.13);
  for (const side of [-1, 1]) {
    box("station", [x, y + 0.135 * side, z], [0.2, 0.044, 0.2], oak);
    beam(
      "station",
      [x + 0.09 * side, y + 0.16, z],
      [x, y + 0.232, z],
      0.04,
      oak,
    );
    box(
      "station",
      [x + 0.074 * side, y, z + 0.073],
      [0.017, 0.229, 0.017],
      oak,
    );
  }
}
export function buildShore(kit, state) {
  hills(kit, state);
  bank(kit, state);
  if (state.mirror) lookingGlass(kit);
  if (state.station) platform(kit);
  if (state.back) courtyard(kit);
  for (const light of state.lights) lampPost(kit, light);
}
