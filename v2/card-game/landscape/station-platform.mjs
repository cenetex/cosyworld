import { station } from "./surfaces.mjs";
import { tile } from "./relief.mjs";
import { effects } from "../shore-materials.mjs";
import { railway } from "./station-line.mjs";
import { waitingRoom } from "./station-house.mjs";
import { arc, board, brass, chance, fret, glow, iron, oak, pick, turnedPost, unlit } from "./station-timber.mjs";

const planks = ["#80492f", "#6f3f2d", "#8a5534", "#63382b", "#784530", "#5a352e"];

export function foundation(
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

function boards({ quad }, left, right, back, front, y, row) {
  const count = Math.round((front - back) / 0.172), depth = (front - back) / count;
  quad("#1a121c", [[left, y - 0.006, back], [right, y - 0.006, back], [right, y - 0.006, front], [left, y - 0.006, front]]);
  for (let j = 0; j < count; j++) {
    const a = back + depth * j, b = a + depth - 0.009;
    let x = left, i = 0;
    while (x < right - 0.01) {
      let end = x + (i ? 1.25 : 0.4) + 1.4 * chance(j + row, i);
      if (end > right - 0.35) end = right;
      const wear = 0.84 + 0.3 * chance(j + row, i + 20);
      quad(board(pick(planks, j + row, i + 40)),
        [[x, y, a], [x, y, b], [end - 0.007, y, b], [end - 0.007, y, a]],
        [[0, 0], [1, 0], [1, 1], [0, 1]], wear);
      x = end;
      i++;
    }
  }
}

function deck(kit) {
  const { box } = kit;
  const { left, right, back, front, floor, step, stepLeft, stepRight, toe } = station;
  boards(kit, left, right, back, front, floor, 0);
  boards(kit, stepLeft, stepRight, front, toe, step, 60);
  const nose = oak("#9a6a48");
  box(nose, [(left + right) / 2, floor - 0.036, front - 0.026], [right - left, 0.069, 0.05]);
  box(nose, [(stepLeft + stepRight) / 2, step - 0.034, toe - 0.026], [stepRight - stepLeft, 0.065, 0.05]);
  box("#171019", [(left + right) / 2, 0.42, front - 0.13], [right - left, 0.27, 0.04]);
  box("#171019", [right - 0.13, 0.42, (front + back) / 2], [0.04, 0.27, front - back]);
  for (let x = left + 0.1, i = 0; x < right - 0.04; x += 0.19, i++)
    if (x < stepLeft - 0.08 || x > stepRight + 0.08)
      box(oak(pick(planks, i, 3)), [x, 0.425 + 0.01 * chance(i, 4), front - 0.075], [0.165, 0.23, 0.032]);
  for (let x = stepLeft + 0.1, i = 0; x < stepRight - 0.04; x += 0.19, i++)
    box(oak(pick(planks, i, 5)), [x, 0.362, toe - 0.075], [0.165, 0.075, 0.032]);
  for (let z = back + 0.1, i = 0; z < front - 0.04; z += 0.19, i++)
    box(oak(pick(planks, i, 6)), [right - 0.045, 0.425, z], [0.032, 0.23, 0.165]);
  for (const x of [left + 0.12, -7.3, stepLeft, stepRight, -3.57, right - 0.12])
    box("#6f6271", [x, 0.37, (x === stepLeft || x === stepRight ? toe : front) - 0.045], [0.2, 0.11, 0.075]);
  box(oak("#3f2a2c"), [(left + right) / 2, 0.46, back + 0.04], [right - left, 0.28, 0.07]);
}

function stationClock({ quad, box, beam }) {
  const x = -5.29, y = 2.86, z = -3.84, deep = 0.075;
  const at = (i, r, d) => [x + r * Math.sin(i * Math.PI / 12), y + r * Math.cos(i * Math.PI / 12), z + d];
  const ring = (material, inner, outer, a, b, k = 1) => {
    for (let i = 0; i < 24; i++)
      quad(material, [at(i, outer, a), at(i + 1, outer, a), at(i + 1, inner, b), at(i, inner, b)], undefined,
        k * (1 + 0.24 * Math.cos((i - 20) * Math.PI / 12)));
  };
  ring(iron, 0.375, 0.375, deep, -deep);
  for (const side of [1, -1]) {
    ring("#4a3a48", 0.34, 0.375, side * deep, side * (deep + 0.022));
    ring(brass, 0.305, 0.34, side * (deep + 0.022), side * deep, 1.1);
    const uv = (i) => [0.5 + side * 0.5 * Math.sin(i * Math.PI / 12), 0.5 - 0.5 * Math.cos(i * Math.PI / 12)];
    for (let i = 0; i < 24; i++) {
      const face = [at(i, 0.308, side * deep), at(i + 1, 0.308, side * deep), at(0, 0, side * deep), at(0, 0, side * deep)];
      quad(glow("#ecc685"), face, [uv(i), uv(i + 1), [0.5, 0.5], [0.5, 0.5]]);
    }
    const lift = side * (deep + 0.006);
    for (let i = 0; i < 12; i++) {
      const long = i % 3 ? 0.245 : 0.215, wide = i % 3 ? 0.05 : 0.09;
      quad(iron, [at(2 * i - wide, 0.288, lift), at(2 * i + wide, 0.288, lift), at(2 * i + wide, long, lift), at(2 * i - wide, long, lift)]);
    }
    beam(iron, [x, y, z + lift * 1.04], [x + side * 0.12, y + 0.17, z + lift * 1.04], 0.016);
    box(brass, [x, y, z + lift * 1.1], [0.045, 0.045, 0.016]);
  }
  box(brass, [x, y + 0.392, z], [0.14, 0.035, 0.13]);
  box(iron, [x, y + 0.455, z], [0.05, 0.1, 0.05]);
  box(brass, [x, y - 0.4, z], [0.05, 0.06, 0.05]);
  box(iron, [x, 3.365, -3.95], [0.055, 0.045, 0.34]);
  box(iron, [x, 3.14, -4.09], [0.15, 0.62, 0.03]);
  arc(beam, iron, [x, 2.88, -4.07], [x, 3.26, -4.07], [x, 3.35, -3.87], 0.032, 8);
  arc(beam, iron, [x, 3.33, -3.84], [x, 3.22, -3.67], [x, 3.33, -3.7], 0.022, 6);
  arc(beam, iron, [x, 3.02, -4.07], [x, 3.0, -3.9], [x, 3.12, -3.97], 0.02, 6);
  for (const s of [-1, 1]) box(brass, [x + s * 0.05, 3.38, -4.085], [0.022, 0.022, 0.012]);
}

const ridge = [-5.48, 4.71];
const eaves = [[-9.1, 3.43], [-1.77, 3.43]];
const front = 0.16, rear = -4.83;

function shingles({ quad }, x, y, side) {
  const at = (t, z, lift) => [x + (ridge[0] - x) * t, y + (ridge[1] - y) * t + lift, z];
  for (let row = 0; row < 11; row++) {
    const low = row / 11, high = Math.min(1, (row + 1.15) / 11);
    let z = front + (row % 2) * 0.14, i = 0;
    while (z > rear) {
      const a = Math.min(front, z), b = Math.max(rear, z - 0.29);
      const color = oak(pick(["#4b3750", "#3f3049", "#573f52", "#44364f"], row + side * 20, i));
      const tail = 0.02 * chance(row, i + side * 30);
      if (a - b > 0.02)
        quad(color, [at(low - tail, a, 0.085), at(low - tail, b + 0.014, 0.085), at(high, b + 0.014, 0.04), at(high, a, 0.04)]);
      z -= 0.29;
      i++;
    }
  }
}

function canopy(kit) {
  const { box, beam, quad } = kit;
  eaves.forEach(([x, y], side) => {
    const sign = side ? 1 : -1;
    const at = (t, z, lift = 0) => [x + (ridge[0] - x) * t, y + (ridge[1] - y) * t + lift, z];
    shingles(kit, x, y, side);
    quad(oak("#3b2630"), [at(0, front, 0.035), at(0, rear, 0.035), at(1, rear, 0.035), at(1, front, 0.035)]);
    for (let j = 0; j < 8; j++)
      beam(oak("#8a5a3c"), at(0, 0.06 - 0.688 * j, -0.035), at(1, 0.06 - 0.688 * j, -0.035), 0.085);
    for (const t of [0.14, 0.38, 0.62, 0.86])
      beam(oak("#684336"), at(t, front, 0.01), at(t, rear, 0.01), 0.06);
    box(oak("#8a5a3c"), [x, 3.39, (front + rear) / 2], [0.11, 0.13, front - rear]);
    fret(kit, oak("#95603c"), [x + sign * 0.05, front], [x + sign * 0.05, rear], 3.34, 0.22);
    for (const z of [front + 0.03, rear - 0.03]) {
      beam(oak("#a66d45"), at(0, z, 0.06), at(1, z, 0.06), 0.13);
      beam(oak("#5c3a30"), at(0, z, -0.045), at(1, z, -0.045), 0.055);
      for (let i = 0; i < 24; i++) {
        const a = at((i + 0.1) / 24, z, -0.06), b = at((i + 0.9) / 24, z, -0.06), m = at((i + 0.5) / 24, z, -0.2);
        quad(oak("#95603c"), [a, b, m, m]);
      }
    }
  });
  beam(oak("#70452f"), [ridge[0], ridge[1] - 0.06, front], [ridge[0], ridge[1] - 0.06, rear], 0.13);
  beam("#6c5a6c", [ridge[0], ridge[1] + 0.11, front], [ridge[0], ridge[1] + 0.11, rear], 0.085);
  for (const z of [front + 0.03, rear - 0.03]) {
    box(oak("#a66d45"), [ridge[0], ridge[1] + 0.05, z], [0.09, 0.42, 0.09]);
    box(brass, [ridge[0], ridge[1] + 0.3, z], [0.07, 0.07, 0.07], undefined, 1, 0.7);
  }
}

function trusses(kit) {
  const { box, beam } = kit;
  const wood = oak("#70452f"), light = oak("#8a5638");
  for (const z of [-0.71, -4.21]) {
    box(wood, [-5.43, 3.48, z], [6.54, 0.2, 0.19]);
    box(light, [-5.43, 3.595, z], [6.62, 0.045, 0.23]);
    box(wood, [ridge[0], 4.08, z], [0.14, 1.02, 0.12]);
    for (const s of [-1, 1]) {
      beam(wood, [ridge[0], 3.66, z], [ridge[0] + s * 1.55, 4.06, z], 0.095);
      beam(wood, [ridge[0] + s * 1.55, 3.6, z], [ridge[0] + s * 1.55, 4.1, z], 0.085);
      arc(beam, light, [ridge[0] + s * 0.08, 3.98, z], [ridge[0] + s * 0.62, 3.94, z], [ridge[0] + s * 0.66, 3.62, z], 0.055);
    }
  }
  fret(kit, oak("#95603c"), [-7.9, -0.71], [-2.66, -0.71], 3.38, 0.19);
}

function transom({ box }) {
  const z = -4.16, frame = oak("#6e4434"), slim = oak("#54352f");
  for (const y of [3.64, 4.04]) box(frame, [-5.42, y, z], [5.72 - (y > 4 ? 1.1 : 0), 0.065, 0.07]);
  for (let x = -7.72; x <= -3.1; x += 0.23) box(slim, [x, 3.84, z], [0.03, 0.42, 0.04]);
  for (const x of [-7.99, -6.3, -4.6, -2.9]) box(frame, [x, 3.83, z], [0.085, 0.48, 0.08]);
  box(slim, [-5.42, 3.845, z], [5.1, 0.025, 0.035]);
}

function supports(kit) {
  const { beam, box } = kit;
  const wood = oak("#80503a");
  for (const x of [-7.99, -2.57]) {
    const inward = x < -5 ? 1 : -1;
    for (const z of [-0.71, -4.21]) {
      turnedPost(kit, x, z, station.floor, 3.39);
      for (const [dx, dz] of [[inward, 0], [0, z < -2 ? 1 : -1]]) {
        const at = (u, y) => [x + dx * u, y, z + dz * u];
        arc(beam, wood, at(0.07, 2.66), at(0.12, 3.3), at(0.82, 3.37), 0.085, 8);
        beam(wood, at(0.06, 3.33), at(0.36, 3.06), 0.045);
        box(brass, at(0.36, 3.07), [0.075, 0.075, 0.075], undefined, 0.85);
      }
    }
    box(oak("#70452f"), [x, 3.5, -2.46], [0.17, 0.16, 3.5]);
  }
}

function lampBrackets({ box, beam }) {
  arc(beam, iron, [-8.24, 3.2, -3.41], [-7.3, 3.34, -3.41], [-7.23, 3.08, -3.41], 0.032, 8);
  arc(beam, iron, [-8.24, 2.75, -3.41], [-8.18, 3.18, -3.41], [-7.7, 3.23, -3.41], 0.026, 6);
  box(iron, [-8.22, 3.0, -3.41], [0.03, 0.55, 0.1]);
  arc(beam, iron, [-2.62, 3.22, -4.12], [-2.66, 3.3, -3.92], [-2.69, 3.1, -3.88], 0.03, 6);
  box(iron, [-5.69, 2.83, -5], [0.014, 0.68, 0.014]);
}

export function platform(kit) {
  deck(kit);
  waitingRoom(kit);
  supports(kit);
  trusses(kit);
  transom(kit);
  canopy(kit);
  lampBrackets(kit);
  stationClock(kit);
  railway(kit, lampPost);
}

export function lampPost(kit, [x, y, z]) {
  const { box, beam, quad, cylinder } = kit;
  if (z > 1) {
    cylinder(iron, [x, 0.02, z], 0.2, 0.09, 0.06, undefined, 1, 8);
    cylinder(oak("#4c3134"), [x, 0.22, z], y - 0.4, 0.052, 0.034, undefined, 1, 8);
  }
  const low = y - 0.13, high = y + 0.12;
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const at = (u, h, r) => [x + dz * u + dx * r, h, z - dx * u + dz * r];
    const tone = dz > 0 ? 1.08 : 0.9;
    quad(glow("#ffc474"), [at(-0.085, high, 0.085), at(0.085, high, 0.085), at(0.058, low, 0.058), at(-0.058, low, 0.058)],
      unlit, [tone, tone, tone * 1.2, tone * 1.2], effects.clock);
    beam(iron, at(0.087, high, 0.087), at(0.06, low, 0.06), 0.018);
    beam(iron, at(0, high, 0.092), at(0, low, 0.065), 0.009);
    quad("#3d3048", [at(-0.125, high + 0.005, 0.125), at(0.125, high + 0.005, 0.125), at(0.028, high + 0.11, 0.028), at(-0.028, high + 0.11, 0.028)],
      undefined, tone);
  }
  box(iron, [x, high + 0.005, z], [0.245, 0.022, 0.245]);
  box(iron, [x, low - 0.012, z], [0.15, 0.028, 0.15]);
  box(brass, [x, low - 0.05, z], [0.045, 0.05, 0.045]);
  box(brass, [x, high + 0.13, z], [0.04, 0.05, 0.04]);
}
