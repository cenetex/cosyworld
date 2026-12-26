import { arc, board, brass, chance, glow, face, iron, oak, pick, unlit } from "./station-timber.mjs";

const paint = ["#40565a", "#465e5e", "#394d55", "#4a6262"];
const timber = ["#6c4738", "#5e3d35", "#76503d", "#533734"];

function panelling(kit, at, length, depth) {
  const { box } = kit;
  const count = Math.round(length / 0.155), pitch = length / count;
  const size = (along, tall, thick) => depth[0] ? [thick, tall, along] : [along, tall, thick];
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) * pitch;
    face(kit, oak(pick(paint, i, 1)), at(u, 1.085, 0.018 + 0.012 * (i % 2)), pitch - 0.012, 0.955, depth[0]);
    face(kit, oak(pick(timber, i, 2)), at(u, 2.45, 0.015), pitch - 0.01, 1.68, depth[0]);
  }
  const mid = length / 2;
  box("#160f19", at(mid, 1.95, -0.035), size(length, 2.69, 0.012));
  box(oak("#3c2a2e"), at(mid, 0.655, 0.035), size(length, 0.095, 0.045));
  box(oak("#8a5c42"), at(mid, 1.59, 0.045), size(length, 0.07, 0.065));
  box(oak("#3c2a2e"), at(mid, 1.535, 0.035), size(length, 0.045, 0.04));
  box(oak("#8a5c42"), at(mid, 3.21, 0.04), size(length, 0.075, 0.06));
  box(oak("#3c2a2e"), at(mid, 3.29, 0.055), size(length, 0.09, 0.09));
  for (let u = 0.09; u < length; u += 0.19)
    box(oak("#7a503b"), at(u, 3.22 - 0.075, 0.075), size(0.075, 0.07, 0.05));
}

function timetable(kit, x, y, z) {
  const { box } = kit;
  const w = 1.3, h = 1.14, flat = (color, u, v, a, b, lift) => face(kit, color, [x + u, y + v, z + lift + 0.004], a, b);
  box(oak("#3b2529"), [x, y, z], [w + 0.13, h + 0.13, 0.05]);
  flat(oak("#8b5a3b"), 0, 0, w + 0.05, h + 0.05, 0.03);
  flat("#9c8667", 0, 0, w - 0.03, h - 0.03, 0.042);
  const ink = "#342533";
  flat("#553640", 0, h / 2 - 0.1, w - 0.1, 0.012, 0.049);
  for (let i = 0; i < 11; i++)
    flat(ink, -0.35 + 0.07 * i, h / 2 - 0.062, 0.045, 0.04 + 0.02 * chance(i, 30), 0.049);
  const left = -w / 2 + 0.055, columns = [0, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.19];
  for (const u of columns) flat(ink, left + u, -0.095, 0.007, h - 0.27, 0.049);
  for (let row = 0; row <= 12; row++)
    flat("#6d5750", left + 0.595, 0.37 - 0.074 * row, 1.19, 0.005, 0.048);
  for (let row = 0; row < 12; row++) {
    const v = 0.333 - 0.074 * row;
    let u = left + 0.025;
    for (let k = 0; k < 4 && u < left + 0.27; k++) {
      const long = 0.025 + 0.05 * chance(row, k);
      flat(ink, u + long / 2, v, long, 0.022, 0.05);
      u += long + 0.014;
    }
    for (let c = 1; c < 7; c++) {
      if (chance(row + 50, c) < 0.14) continue;
      const long = 0.055 + 0.05 * chance(row, c + 9);
      flat(row === 7 ? "#8c3a32" : ink, left + (columns[c] + columns[c + 1]) / 2, v, long, 0.024, 0.05);
    }
  }
  for (const u of [-w / 2, w / 2])
    for (const v of [-h / 2, h / 2]) box(brass, [x + u, y + v, z + 0.05], [0.04, 0.04, 0.012]);
}

function bench({ box, beam }, left, right, z) {
  const floor = 0.608, mid = (left + right) / 2, long = right - left;
  for (let i = 0; i < 4; i++)
    box(oak(pick(paint, i, 7)), [mid, floor + 0.425, z + 0.11 * i], [long, 0.038, 0.096], undefined, 1.16);
  for (let i = 0; i < 4; i++)
    box(oak(pick(paint, i, 8)), [mid, floor + 0.55 + 0.108 * i, z - 0.08 - 0.022 * i], [long, 0.084, 0.032], undefined, 1.08);
  for (const x of [left + 0.09, mid, right - 0.09]) {
    beam(oak("#2f3440"), [x, floor, z + 0.36], [x, floor + 0.41, z + 0.31], 0.055);
    beam(oak("#2f3440"), [x, floor, z - 0.04], [x, floor + 0.41, z + 0.02], 0.055);
    beam(oak("#2f3440"), [x, floor + 0.3, z + 0.02], [x, floor + 0.93, z - 0.19], 0.055);
    box(oak("#2f3440"), [x, floor + 0.388, z + 0.16], [0.052, 0.04, 0.39]);
  }
  for (const x of [left + 0.02, right - 0.02]) {
    box(oak("#587074"), [x, floor + 0.6, z + 0.14], [0.055, 0.035, 0.45]);
    beam(oak("#2f3440"), [x, floor + 0.43, z + 0.31], [x, floor + 0.6, z + 0.33], 0.04);
  }
}

function suitcase({ box, quad }, [x, y, z], [w, h, d], color, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u, v, t) => [x + u * c + t * s, y + v, z - u * s + t * c];
  box(oak(color), at(0, h / 2, 0), [w, h, d], undefined, 1, yaw);
  box("#2a1c22", at(0, h * 0.72, 0), [w + 0.008, 0.012, d + 0.008], undefined, 1, yaw);
  for (const u of [-w * 0.29, w * 0.29]) box("#a26b3c", at(u, h / 2, 0), [0.04, h + 0.012, d + 0.012], undefined, 1, yaw);
  for (const u of [-w * 0.48, w * 0.48])
    for (const v of [0.025, h - 0.025]) {
      const t = d / 2 + 0.006;
      quad(brass, [at(u - 0.024, v + 0.024, t), at(u + 0.024, v + 0.024, t), at(u + 0.024, v - 0.024, t), at(u - 0.024, v - 0.024, t)]);
    }
  box(iron, at(0, h + 0.035, 0), [w * 0.24, 0.025, 0.035], undefined, 1, yaw);
  box("#c5ab84", at(w * 0.08, h * 0.45, d / 2 + 0.008), [0.085, 0.06, 0.006], undefined, 1, yaw);
}

function luggage(kit) {
  const floor = 0.608;
  suitcase(kit, [-8.02, floor, -3.12], [0.34, 0.42, 0.56], "#5a3b3a", 0.05);
  suitcase(kit, [-8.03, floor + 0.43, -3.16], [0.3, 0.25, 0.46], "#7b4a32", -0.1);
  suitcase(kit, [-8.05, floor + 0.69, -3.14], [0.25, 0.16, 0.33], "#3f5254", 0.18);
  suitcase(kit, [-8.04, floor, -1.55], [0.3, 0.34, 0.66], "#4c4a52", -0.04);
  suitcase(kit, [-8.04, floor + 0.35, -1.62], [0.27, 0.19, 0.42], "#8a5836", 0.14);
  suitcase(kit, [-8.02, floor, -2.13], [0.24, 0.5, 0.2], "#6a3c3a", -0.2);
  suitcase(kit, [-8.0, floor, -3.62], [0.3, 0.55, 0.17], "#8a5836", 0.3);
  suitcase(kit, [-2.9, floor, -3.96], [0.62, 0.4, 0.34], "#46565c", -0.22);
  suitcase(kit, [-2.93, floor + 0.41, -3.97], [0.46, 0.21, 0.28], "#7b4a32", 0.12);
  const { cylinder } = kit;
  cylinder(oak("#8b5c49"), [-3.42, floor, -4.04], 0.22, 0.17, 0.17, undefined, 1, 14);
  cylinder("#3b2a37", [-3.42, floor + 0.22, -4.04], 0.05, 0.182, 0.182, undefined, 1, 14);
  cylinder("#a26b3c", [-3.42, floor + 0.09, -4.04], 0.04, 0.173, 0.173, undefined, 1, 14);
}

function ticketWindow({ box, quad, beam }, z) {
  const x = -8.26, half = 0.4, low = 1.64, spring = 2.3, rise = 0.17;
  const frame = oak("#8a5a3e"), dark = oak("#3b262a"), warm = glow("#8a4c34");
  box("#1d121c", [x, 2.04, z], [0.045, 1.04, half * 2 + 0.08]);
  const top = (u) => spring + rise * Math.sqrt(Math.max(0, 1 - u * u));
  const pane = (material, a, b, y0, y1, k0, k1, lift = 0.028, y2 = y0, y3 = y1) =>
    quad(material, [[x + lift, y1, z + a * half], [x + lift, y3, z + b * half], [x + lift, y2, z + b * half],
      [x + lift, y0, z + a * half]], unlit, [k1, k1, k0, k0]);
  for (let i = -6; i < 6; i++) {
    const a = i / 6, b = (i + 1) / 6, mid = 1.98;
    const shade = (u) => 1.5 - 0.8 * Math.abs(u - 0.3);
    pane(warm, a, b, low, mid, shade(a) * 0.9, shade(a) * 1.12);
    pane(warm, a, b, mid, top(a), shade(a) * 1.12, shade(a) * 0.62, 0.028, mid, top(b));
    const h = top(a), k = top(b), h2 = h - 0.13 - 0.04 * ((i + 6) % 2), k2 = k - 0.13 - 0.04 * ((i + 6) % 2);
    quad("#5d2c38", [[x + 0.045, h, z + a * half], [x + 0.045, k, z + b * half],
      [x + 0.045, k2, z + b * half], [x + 0.045, h2, z + a * half]]);
    beam(frame, [x + 0.075, top(a) + 0.04, z + a * half], [x + 0.075, top(b) + 0.04, z + b * half], 0.085);
  }
  for (const s of [-1, 1])
    quad("#5d2c38", [[x + 0.047, 2.32, z + s * half], [x + 0.047, 2.32, z + s * half * 0.62],
      [x + 0.047, low, z + s * half * 0.86], [x + 0.047, low, z + s * half]]);
  for (const y of [2.04, 2.27]) box(dark, [x + 0.05, y, z], [0.012, 0.022, half * 2]);
  for (let i = 0; i < 6; i++)
    box("#4a2b32", [x + 0.042, 2.07 + 0.045 * (i % 2), z - 0.24 + i * 0.075], [0.008, 0.05 + 0.09 * (i % 2), 0.045]);
  box("#3a2130", [x + 0.038, low + 0.17, z - 0.17], [0.008, 0.3, 0.19]);
  box("#3a2130", [x + 0.038, low + 0.37, z - 0.17], [0.008, 0.13, 0.1]);
  box("#3a2130", [x + 0.038, low + 0.44, z - 0.17], [0.008, 0.02, 0.17]);
  box("#4a2b32", [x + 0.04, low + 0.1, z + 0.2], [0.008, 0.035, 0.13]);
  box(glow("#ffe2a0"), [x + 0.044, low + 0.19, z + 0.2], [0.008, 0.14, 0.075], unlit);
  box("#4a2b32", [x + 0.046, low + 0.28, z + 0.2], [0.008, 0.035, 0.11]);
  for (let i = -2; i <= 2; i++)
    box(dark, [x + 0.07, 2.0 + (i ? 0 : 0.06), z + i * 0.133], [0.022, i ? 0.74 : 0.86, 0.022]);
  box(brass, [x + 0.082, 2.06, z], [0.016, 0.022, half * 2]);
  for (const s of [-1, 1]) {
    box(frame, [x + 0.07, 1.97, z + s * (half + 0.045)], [0.1, 0.72, 0.09]);
    box(dark, [x + 0.115, 1.97, z + s * (half + 0.045)], [0.03, 0.62, 0.028]);
    arc(beam, frame, [x + 0.02, 1.28, z + s * 0.36], [x + 0.03, 1.53, z + s * 0.36], [x + 0.22, 1.55, z + s * 0.36], 0.045, 4);
    arc(beam, frame, [x + 0.02, 2.5, z + s * 0.52], [x + 0.26, 2.55, z + s * 0.52], [x + 0.32, 2.68, z + s * 0.52], 0.045, 4);
  }
  box(oak("#a97348"), [x + 0.14, 1.59, z], [0.27, 0.065, half * 2 + 0.24]);
  box(dark, [x + 0.09, 1.52, z], [0.1, 0.08, half * 2 + 0.1]);
  quad(oak("#54374a"), [[x + 0.02, 2.84, z - 0.6], [x + 0.02, 2.84, z + 0.6], [x + 0.38, 2.68, z + 0.6], [x + 0.38, 2.68, z - 0.6]]);
  for (let i = 0; i < 9; i++) {
    const a = z - 0.6 + i * 1.2 / 9, b = a + 1.2 / 9 - 0.008, m = (a + b) / 2;
    const wood = oak(i % 2 ? "#8a5a3e" : "#70452f");
    quad(wood, [[x + 0.38, 2.685, a], [x + 0.38, 2.685, b], [x + 0.38, 2.61, b], [x + 0.38, 2.61, a]]);
    quad(wood, [[x + 0.38, 2.61, a], [x + 0.38, 2.61, b], [x + 0.38, 2.56, m], [x + 0.38, 2.56, m]]);
  }
  box(dark, [x + 0.06, 2.99, z], [0.05, 0.2, 0.86]);
  for (let i = 0; i < 9; i++) box("#c39b69", [x + 0.092, 2.99, z - 0.32 + i * 0.08], [0.008, 0.07 + 0.045 * chance(i, 12), 0.045]);
  box("#160f19", [x + 0.04, 1.34, z], [0.02, 0.04, 0.5]);
}

function poster({ box }, z, y, w, h, color) {
  box(oak("#38242a"), [-8.265, y, z], [0.035, h + 0.07, w + 0.07]);
  box("#a58d6c", [-8.24, y, z], [0.008, h, w]);
  box(color, [-8.234, y + h * 0.1, z], [0.006, h * 0.56, w * 0.76]);
  for (let i = 0; i < 3; i++)
    box("#3b2a37", [-8.232, y - h * (0.26 + 0.075 * i), z], [0.006, 0.016, w * (0.7 - 0.14 * i)]);
}

export function waitingRoom(kit) {
  const { box } = kit;
  panelling(kit, (u, y, lift) => [-8.38 + u, y, -4.2 + lift], 2.02, [0, 1]);
  panelling(kit, (u, y, lift) => [-8.31 + lift, y, 0.05 - u], 4.27, [1, 0]);
  for (let i = 0; i < 27; i++)
    face(kit, oak(pick(["#4a353c", "#3f2e38", "#554043"], i, 14)), [-8.38, 1.89, -0.158 * i], 0.15, 3.12, true);
  box(oak("#5e3d35"), [-8.34, 3.4, -2.09], [0.1, 0.11, 4.3]);
  for (const z of [-0.03, -2.44, -4.17]) {
    box(oak("#754834"), [-8.28, 1.97, z], [0.16, 2.73, 0.16]);
    box(oak("#3c2a2e"), [-8.26, 0.72, z], [0.21, 0.23, 0.21]);
    box(oak("#8a5c42"), [-8.26, 3.34, z], [0.22, 0.09, 0.22]);
  }
  box(oak("#754834"), [-6.33, 2.02, -4.2], [0.16, 2.82, 0.18]);
  box(oak("#3c2a2e"), [-6.33, 0.73, -4.2], [0.21, 0.25, 0.23]);
  timetable(kit, -7.37, 2.34, -4.135);
  bench(kit, -8.0, -6.58, -3.95);
  ticketWindow(kit, -1.72);
  poster(kit, -0.66, 2.25, 0.42, 0.62, "#47677a");
  poster(kit, -2.95, 2.3, 0.4, 0.56, "#8c4a3c");
  poster(kit, -3.62, 2.42, 0.52, 0.4, "#566048");
  luggage(kit);
  for (let i = 0; i < 4; i++)
    box(board(pick(timber, i, 19)), [-7.0 + 0.004 * i, 1.063 + 0.029 * i, -3.86], [0.22 - 0.015 * i, 0.027, 0.16], undefined, 1.3, 0.12 * i);
}
