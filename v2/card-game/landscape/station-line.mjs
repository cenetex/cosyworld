import { arc, board, chance, glow, face, iron, oak, pick, turnedPost, fret, unlit } from "./station-timber.mjs";

const rails = [-4.71, -3.51];
const far = -17.8;

function track({ quad, box }) {
  const columns = 7, rows = 44, left = -5.02, right = -3.16, near = -4.32;
  const point = (i, j) => [
    left + (right - left) * i / columns + 0.07 * (chance(i, j) - 0.5),
    i === 0 || i === columns ? 0.322 : 0.334 + 0.034 * chance(j, i + 3),
    near + (far - 0.2 - near) * j / rows,
  ];
  const tone = (i, j) => Array(3).fill(0.68 + 0.64 * chance(i + 11, j));
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      quad("#453b4c", corners.map(([a, b]) => point(a, b)), undefined, 1, 0,
        corners.map(([a, b]) => tone(a, b)));
    }
  for (let i = 0; i < 90; i++) {
    const x = left + 0.05 + (right - left - 0.1) * chance(i, 1), z = near - 13 * chance(i, 2) ** 1.5;
    const r = 0.025 + 0.035 * chance(i, 3), color = pick(["#6d5f70", "#3c3346", "#77625e", "#584e62"], i, 4);
    const top = [x, 0.36 + r, z];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.09 + i, b = a + 2.09;
      quad(color, [top, top, [x + r * Math.cos(a), 0.352, z + r * Math.sin(a)],
        [x + r * Math.cos(b), 0.352, z + r * Math.sin(b)]], undefined, 0.8 + 0.2 * k);
    }
  }
  for (let i = 0; i < 31; i++) {
    const z = near - 0.14 - 0.435 * i, skew = 0.025 * (chance(i, 5) - 0.5);
    const color = pick(["#6e422f", "#5c352a", "#7d4f36", "#4d2f2c"], i, 6);
    box(oak(color), [-4.11 + skew, 0.374, z], [1.84, 0.052, 0.19], undefined, 1, skew);
    for (const x of rails)
      for (const side of [-0.085, 0.085])
        quad("#8a5f50", [[x + side - 0.017, 0.404, z - 0.03], [x + side + 0.017, 0.404, z - 0.03],
          [x + side + 0.017, 0.404, z + 0.03], [x + side - 0.017, 0.404, z + 0.03]]);
  }
  for (const x of rails)
    for (let i = 0; i < 7; i++) {
      const z = near - 0.97 - 1.93 * i, long = 1.92;
      box("#4f3846", [x, 0.414, z], [0.125, 0.028, long]);
      box("#43303f", [x, 0.447, z], [0.04, 0.044, long]);
      box("#8f7f94", [x, 0.484, z], [0.088, 0.036, long]);
      quad(glow("#ffd9ae"), [[x - 0.033, 0.504, z - long / 2], [x + 0.033, 0.504, z - long / 2],
        [x + 0.033, 0.504, z + long / 2], [x - 0.033, 0.504, z + long / 2]], unlit);
    }
  for (const x of rails) box(oak("#4a302e"), [x, 0.6, far + 0.1], [0.16, 0.5, 0.2]);
  box(oak("#8d4638"), [-4.11, 0.74, far + 0.18], [1.62, 0.17, 0.12]);
  box(glow("#ff6b4a"), [-4.11, 0.91, far + 0.2], [0.11, 0.13, 0.1], unlit);
  box(iron, [-4.11, 0.99, far + 0.2], [0.16, 0.035, 0.15]);
}

function tufts({ quad }) {
  for (let i = 0; i < 120; i++) {
    const side = i % 3;
    const x = side === 0 ? -5.02 + 0.1 * chance(i, 1) : side === 1 ? -3.3 + 0.55 * chance(i, 1)
      : -4.36 + 0.5 * chance(i, 1);
    const z = -4.5 - 13 * chance(i, 2), tall = (side === 2 ? 0.09 : 0.17) + 0.19 * chance(i, 3) ** 2;
    const color = pick(["#596247", "#7a7048", "#4a5648", "#8b7a4e"], i, 4);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + i, dx = 0.11 * Math.cos(a), dz = 0.08 * Math.sin(a);
      const tip = [x + dx, 0.34 + tall * (0.65 + 0.35 * chance(i, k + 5)), z + dz];
      quad(color, [[x - 0.015, 0.33, z], [x + 0.015, 0.33, z], tip, tip], undefined, [0.7, 0.7, 1.25, 1.25]);
    }
  }
}

function poles({ box, beam, cylinder }) {
  const places = [-6.4, -9.9, -13.4, -16.9];
  const x = -2.93;
  places.forEach((z, i) => {
    cylinder(oak("#4a333a"), [x, 0.2, z], 3.35, 0.065, 0.042, undefined, 1, 6);
    for (const [y, w] of [[3.34, 0.68], [3.08, 0.52]]) {
      box(oak("#4a333a"), [x, y, z], [w, 0.05, 0.055]);
      for (const s of [-1, -0.55, 0.55, 1])
        box("#79a8a6", [x + s * (w / 2 - 0.03), y + 0.055, z], [0.035, 0.065, 0.035]);
    }
    const next = places[i + 1];
    if (next === undefined) return;
    for (const dx of [-0.31, 0.31]) {
      const mid = [x + dx, 3.24, (z + next) / 2];
      beam("#171526", [x + dx, 3.4, z], mid, 0.009);
      beam("#171526", mid, [x + dx, 3.4, next], 0.009);
    }
  });
}

function walkFloor({ quad, box }) {
  for (let i = 0; i < 49; i++) {
    const z = -4.33 - 0.272 * i, a = z - 0.262;
    const cut = -6.7 + 1.1 * chance(i, 8);
    for (const [l, r, k] of [[-7.22, cut - 0.008, 0], [cut + 0.008, -5.04, 1]])
      quad(board(pick(["#714b3d", "#634135", "#7c5443", "#5a3b36"], i, k)),
        [[l, 0.607, z], [l, 0.607, a], [r, 0.607, a], [r, 0.607, z]],
        [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  quad("#1b1420", [[-7.22, 0.596, -4.32], [-5.04, 0.596, -4.32], [-5.04, 0.596, -17.66], [-7.22, 0.596, -17.66]]);
  for (let i = 0; i < 9; i++) {
    const z = -5.07 - 1.48 * i;
    box("#8c7880", [-5.02, 0.578, z], [0.15, 0.064, 1.46], undefined, 1 + 0.14 * (chance(i, 9) - 0.5));
    box(oak("#3f2a2c"), [-5.09, 0.43, z + 0.68], [0.13, 0.24, 0.13]);
  }
  box("#17101b", [-5.3, 0.43, -10.99], [0.04, 0.26, 13.34]);
  box("#4c3d48", [-5.05, 0.35, -10.99], [0.1, 0.08, 13.34]);
}

function walkRoof(kit) {
  const { quad, box, beam } = kit;
  const ridge = [-6.15, 3.66], eaves = [[-7.32, 3.17], [-4.98, 3.17]];
  const near = -4.82, end = -17.4;
  for (const [x, y] of eaves)
    for (let row = 0; row < 4; row++) {
      const at = (t, z, lift) => [x + (ridge[0] - x) * t, y + (ridge[1] - y) * t + lift, z];
      for (let i = 0; i < 16; i++) {
        const a = near - (near - end) * i / 16, b = near - (near - end) * (i + 0.97) / 16;
        quad(oak(pick(["#47354a", "#3c2f42", "#523a4a"], i, row)),
          [at(row / 4, a, 0.05), at(row / 4, b, 0.05), at((row + 1.08) / 4, b, 0.015), at((row + 1.08) / 4, a, 0.015)]);
      }
    }
  for (let z = near - 0.03; z >= end; z -= 0.79) {
    for (const [x, y] of eaves) beam(oak("#70452f"), [x, y, z], [ridge[0], ridge[1], z], 0.065);
    beam(oak("#70452f"), [-7.12, 3.18, z], [-5.18, 3.18, z], 0.055);
  }
  beam(oak("#5c3a30"), [ridge[0], ridge[1] - 0.03, near], [ridge[0], ridge[1] - 0.03, end], 0.1);
  for (const [x] of eaves) box(oak("#80503a"), [x, 3.17, (near + end) / 2], [0.085, 0.09, near - end]);
  for (const [x, y] of eaves) {
    beam(oak("#9a6240"), [x, y + 0.04, near + 0.06], [ridge[0], ridge[1] + 0.04, near + 0.06], 0.085);
    fret(kit, oak("#8a5638"), [x, near + 0.05], [x, end], y - 0.02, 0.17, 0.17);
  }
  box(oak("#9a6240"), [ridge[0], ridge[1] + 0.17, near + 0.05], [0.06, 0.3, 0.06]);
}

function walk(kit) {
  const { box, beam, quad } = kit;
  walkFloor(kit);
  walkRoof(kit);
  for (let i = 0; i < 6; i++) {
    const z = -4.9 - 2.45 * i;
    turnedPost(kit, -5.33, z, 0.607, 3.14, 0.82, undefined, 6);
    box(oak("#60402f"), [-7.08, 1.87, z], [0.13, 2.53, 0.13]);
    for (const s of [-1, 1])
      arc(beam, oak("#80503a"), [-5.33, 2.55, z], [-5.33, 3.06, z], [-5.33, 3.1, z + s * 0.56], 0.055, 5);
    arc(beam, oak("#80503a"), [-5.33, 2.55, z], [-5.33, 3.06, z], [-5.82, 3.14, z], 0.055, 5);
  }
  for (let z = -4.95; z > -17.4; z -= 0.31)
    face(kit, oak(pick(["#5b4048", "#4e3742", "#65474a"], Math.round(-z * 9), 2)),
      [-7.155, 1.02 + 0.025 * chance(Math.round(-z * 9), 3), z], 0.17, 0.83, true);
  for (const y of [0.83, 1.35]) box(oak("#6e4638"), [-7.14, y, -11.15], [0.04, 0.07, 12.4]);
  quad("#211a2b", [[-7.22, 0.31, -4.33], [-7.22, 0.31, -17.66], [-7.22, 0.6, -17.66], [-7.22, 0.6, -4.33]]);
}

function halt(kit) {
  const { box, quad, beam } = kit;
  const x = -6.55, z = -15.7;
  box(oak("#5c4248"), [x, 1.62, z - 0.5], [1.16, 2.02, 1]);
  for (let i = 0; i < 7; i++)
    box(oak("#705056"), [x - 0.51 + 0.17 * i, 1.62, z + 0.012], [0.03, 2.02, 0.02]);
  for (const s of [-1, 1]) {
    box(iron, [x + s * 0.27, 1.79, z + 0.03], [0.4, 0.64, 0.03]);
    box(glow("#ffbb68"), [x + s * 0.27, 1.79, z + 0.05], [0.32, 0.56, 0.015], unlit);
    box(oak("#3f2a2c"), [x + s * 0.27, 1.79, z + 0.065], [0.025, 0.56, 0.012]);
    box(oak("#3f2a2c"), [x + s * 0.27, 1.8, z + 0.065], [0.32, 0.025, 0.012]);
    quad(oak("#453244"), [[x, 3.01, z + 0.18], [x + s * 0.75, 2.58, z + 0.18], [x + s * 0.75, 2.58, z - 1.1], [x, 3.01, z - 1.1]]);
    beam(oak("#9a6240"), [x, 3.02, z + 0.19], [x + s * 0.76, 2.58, z + 0.19], 0.07);
  }
  quad(oak("#5c4248"), [[x, 2.98, z], [x, 2.98, z], [x + 0.62, 2.61, z], [x - 0.62, 2.61, z]]);
}

export function railway(kit, lamp) {
  track(kit);
  tufts(kit);
  poles(kit);
  walk(kit);
  halt(kit);
  for (const z of [-9.8, -14.7]) {
    kit.box(iron, [-5.69, 2.84, z], [0.014, 0.72, 0.014]);
    kit.box(oak("#70452f"), [-5.69, 3.2, z], [1, 0.06, 0.06]);
    lamp(kit, [-5.69, 2.25, z]);
  }
}
