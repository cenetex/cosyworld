import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const tau = 2 * Math.PI;
const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const ink = "#17182c", basalt = "#434566", jade = "#478391", mint = "#96f9dd";
const gold = "#dfaf61", bone = "#e8dbbb", plum = "#573952";
const sides = [-1, 1];

function crossing({ block, quad, turn, stroke }, far) {
  const sign = far ? -1 : 1;
  const offset = far ? 1.85 : 0.42;
  const hull = (t, s, h) => {
    const u = 2 * t - 1;
    return [
      sign * (offset + u * (2.37 + 0.26 * h)),
      0.24 + 0.54 * h + (0.37 + 0.41 * h) * u ** 6,
      -4.38 + 0.63 * u + s * (0.42 + 0.27 * h) * Math.sin(Math.PI * t),
    ];
  };
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const p = (j, h) => hull((i + j) / 24, s, h);
      quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), i % 2 ? "#683e44" : "#724645");
      quad(p(0, 0), p(1, 0), hull((i + 1) / 24, 0, 0), hull(i / 24, 0, 0), ink);
      if (i % 3 === 0) stroke([p(0, 0), p(0, 1)], ink, 2);
    }
    for (const h of [0.27, 0.87, 1])
      stroke(line(34, (t) => hull(t, s, h + 0.017)), h === 1 ? gold : ink, 2.6);
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    block(...hull(t, 0, 0.84), 0.19, 0.07, Math.sin(Math.PI * t) * 1.19, ink, "#a67953");
  }
  const post = [sign * 2.28, 1.07, -2.04];
  turn(post[0], 0.48, post[2], [[0, 0.13], [0.76, 0.1], [0.79, 0]], [ink, plum, basalt], 8);
  stroke([hull(1, 0, 1), [sign * (offset + 2.14), 0.99, -2.51], post], gold, 3.2);
  for (let j = 0; j < 3; j++)
    stroke(line(12, (t) => [post[0] + 0.119 * Math.cos(t * tau), 1 + 0.045 * j, post[2] + 0.12 * Math.sin(t * tau)]), gold, 1.8);
  stroke([hull(0.36, -1, 1), hull(0.53, 1, 1), [sign * (offset + 0.64), 0.32, -2.41]], "#bc8a55", 6);
}

function beacon({ turn, triangle, stroke, roll }, x, z, h) {
  const r = 0.28;
  turn(
    x,
    0.23,
    z,
    [
      [0, 0.32],
      [0.47, 0.31],
      [0.56, 0.18],
      [h - 0.24, 0.13],
      [h - 0.02, 0.37],
      [h + 0.07, 0.38, gold],
      [h + 0.2, 0.38],
      [h + 0.2, 0, ink],
    ],
    [basalt, ink, "#786175", jade],
    10,
  );
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, u = x + r * Math.cos(a), v = z + r * Math.sin(a);
    const tip = [x + 0.19 * Math.sin(a), h + 0.66 + roll() * 0.54, z];
    triangle([u, h + 0.43, v], [u - 0.21, h + 0.43, v + 0.04], tip, i % 2 ? mint : "#43bdbc", 4);
    stroke([tip, [tip[0] + 0.03, tip[1] + 0.1, z]], mint, 1.25);
  }
}

function threshold({ block, triangle, frieze, column, stroke }, x, z, scale) {
  const p = (u, v, d = 0) => [x + u * scale, 0.24 + v * scale, z + d * scale];
  for (let j = 0; j < 4; j++)
    block(...p(0, 0.18 * j), (5 - j * 0.35) * scale, 0.18 * scale, (3 - j * 0.42) * scale, basalt, bone, ink);
  for (const s of sides) {
    column(...p(1.29 * s, 0.72), 3.04 * scale, 0.23 * scale);
    block(...p(1.33 * s, 0.72, -0.37), 0.66 * scale, 3.04 * scale, 0.38 * scale, basalt);
    for (let j = 0; j < 3; j++)
      block(...p(s * (0.92 - 0.14 * j), 0.72, -0.65 - 0.36 * j), 0.16 * scale, 3 * scale, 0.35 * scale, jade);
  }
  frieze(...p(0, 3.76), 3.89 * scale, scale);
  for (let i = 0; i < 18; i++) {
    const a = i / 9 - 1, b = (i + 1) / 9 - 1;
    const ray = (t) => p(t, 3.76, -1.12);
    triangle(p(0, 0.65, -1.12), ray(a), ray(b), ["#679cb1", "#6496ae", "#6aa6af"][i % 3], 4);
    for (const s of sides)
      triangle(
        p(0, 0.65, -1.12),
        p(s, 0.61 + 1.575 * (a + 1), -1.12),
        p(s, 0.61 + 1.575 * (b + 1), -1.12),
        i % 3 ? "#91c7cb" : "#87bfc7",
        4,
      );
  }
  const roof = [p(-2.14, 4.13, 0.35), p(0, 4.99, 0.35), p(2.14, 4.13, 0.35)];
  triangle(...roof, plum);
  stroke(roof, gold, 3);
  for (let i = -6; i <= 6; i++) {
    const u = i * 0.21;
    stroke([p(u - 0.07, 4.19, 0.38), p(u, 4.69 - Math.abs(u) * 0.31, 0.38), p(u + 0.07, 4.19, 0.38)], gold, 1.89);
  }
  stroke([p(-1.67, 4.21, 0.39), p(0, 4.84, 0.39), p(1.67, 4.21, 0.39)], bone, 1.8);
}

function reedFringe({ triangle, stroke, roll }, marsh, meadow, clear) {
  for (let i = 0; i < (marsh ? 112 : 52); i++) {
    const sign = i % 2 ? 1 : -1;
    const x = sign * (clear + roll() * 5.9), z = -2.42 - roll() * (marsh ? 5 : 2.4);
    const height = (marsh ? 1.72 : meadow ? 0.58 : 0.85) * (0.46 + roll());
    for (let j = 0; j < 6; j++) {
      const dx = (roll() - 0.5) * 0.93;
      const base = [x + dx * 0.39, 0.26, z + j * 0.06];
      const tip = [x + dx + height * 0.22, 0.4 + height * (0.44 + roll() * 0.61), base[2] + 0.13];
      const mid = [base[0] + dx * 0.36, 0.21 + tip[1] * 0.54, base[2] + 0.17];
      const edge = [mid[0] + 0.078, mid[1], mid[2]];
      triangle(base, mid, edge, "#225050", 2);
      triangle(mid, edge, tip, j % 2 ? "#8cba7e" : "#377d71", 2);
      stroke([base, mid, tip], j % 2 ? "#345768" : "#82ba9b", 1.17);
      if (j !== 1) continue;
      const [u, v, w] = tip;
      if (meadow) {
        for (let k = 0; k < 6; k++) {
          const petal = (a) => [u + 0.091 * Math.cos(a), v + 0.094 * Math.sin(a), w + 0.055];
          triangle(tip, petal((k * tau) / 6), petal(((k + 0.72) * tau) / 6), k % 2 ? bone : "#ffeccd", 4);
        }
      } else {
        stroke([mid, tip, [u + 0.052, v + 0.18, w], [u + 0.084, v + 0.24, w]], "#95856b", 3.6);
      }
    }
  }
}

function meadowSteps({ block, tree, turn, stroke, roll, triangle }) {
  for (let j = 0; j < 4; j++)
    block(-1.8, 0.28 + 0.22 * j, -4.7, 4.7 - 0.55 * j, 0.22, 4.94 - j * 0.68, basalt, "#cbbda1", ink);
  tree(-1.97, 1.16, -4.7, 1.22);
  for (let i = 0; i < 126; i++) {
    const x = -1.6 + (roll() - 0.5) * 6.8, y = 1.2 + roll() * 3.34, z = -3.8 + roll() * 1.3;
    triangle([x, y, z], [x + 0.021, y + 0.032, z + 0.014], [x + 0.036, y, z], i % 3 ? bone : mint, 4);
  }
  for (let j = 0; j < 24; j++) {
    const x = -0.23 + j * 0.187, z = -2.54 - roll() * 0.38;
    const end = [x + 0.04, 0.72 + roll() * 0.47, z];
    stroke([[x, 0.31, z], [x - 0.04, 0.61, z], end], "#6f9e66", 2.14);
    for (let k = 0; k < 5; k++) {
      const petal = (t) => [end[0] + 0.126 * Math.cos(t), end[1] + 0.122 * Math.sin(t), z + 0.043];
      triangle(end, petal((tau * k) / 5), petal((tau * (k + 0.63)) / 5), k % 2 ? bone : "#fbe2c4", 4);
    }
  }
  turn(
    -1.11,
    0.72,
    -2.99,
    [
      [0, 0.135],
      [0.05, 0.126],
      [0.09, 0.058],
      [0.12, 0.062],
      [0.21, 0.19],
      [0.25, 0.205, gold],
      [0.25, 0.178],
      [0.15, 0, ink],
    ],
    [bone, "#e49155", "#ce7150"],
  );
}

function tracks({ triangle, stroke, roll }, reeds) {
  for (let j = 0; j < 10; j++) {
    const x = 0.42 + Math.sin(0.45 * j) * 0.46 + (j % 2 ? 0.09 : -0.09);
    const z = 1.57 - j * 0.38;
    const stain = (a, w, l) => [x + w * 0.059 * Math.sin(a), 0.6508, z + l + 0.11 * Math.cos(a)];
    const heel = (sign) => [x + sign * 0.042, 0.6508, z + 0.136];
    triangle(stain(0, 1, 0), heel(-1), heel(1), ink);
    for (let k = 0; k < 8; k++) triangle([x, 0.6508, z], stain((k * tau) / 8, 1, 0), stain(((k + 1) * tau) / 8, 1, 0), ink);
    stroke([stain(2, 0.7, 0.052), stain(1.4, 0.7, 0), stain(0.6, 0.75, 0.022)], reeds ? jade : gold, 1.35);
  }
  if (!reeds) return;
  for (let i = 0; i < 54; i++) {
    const x = (roll() - 0.5) * 9, y = 0.72 + roll() * 2.1, z = -3.11 - roll() * 3.4, r = 0.016 + roll() * 0.045;
    const c = i % 3 ? mint : "#fff9a7";
    triangle([x - r, y, z], [x, y + r, z], [x + r, y, z], c, 4);
    triangle([x - r, y, z], [x, y - r, z], [x + r, y, z], c, 4);
    if (i % 4 === 0)
      stroke([[x, y - 2 * r, z], [x, y, z], [x, y + 2 * r, z]], c, 1.31);
  }
}

export function riverWorld(g, { id, seed }) {
  const art = atelier(g, samples(seed, id)("crossing"));
  const { block, stone, stroke, triangle, roll } = art;
  const far = id === "greek-aether-bank";
  const landing = id === "greek-underworld", reeds = id === "greek-aether-reeds";
  const gate = id === "greek-aether", meadow = id === "greek-aether-asphodel";
  block(0, 0, -13, 54, 0.28, 26, ink, "#235369");
  const rocks = ["#393854", "#484a6c", "#678499", "#242844"];
  for (let i = 0; i < 52; i++) {
    const x = (i % 2 ? -1 : 1) * (4.1 + roll() * 19), z = -12 - roll() * 11;
    stone(x, 0, z, 2.3, 1.3 + roll() * 3 + Math.min(7, (Math.abs(x) - 2) * 0.76), 2.1, rocks, 0, true);
  }
  for (let i = 0; i < 22; i++) {
    const x = (i % 2 ? -1 : 1) * (4.2 + roll() * 12), z = -8.6 - roll() * 3.6;
    const h = 0.46 + roll() * 1.06;
    stone(x, 0, z, 1.81, h, 1.75, rocks, 0, true);
    for (let j = 0; j < 3; j++) {
      const y = h + 0.49 + roll() * 2;
      const root = [x + j * 0.4, h * 0.42, z];
      triangle(root, [x + j * 0.4 + 0.36, h * 0.42, z + 0.08], [x + j * 0.4, y, z], "#245258", 2);
      stroke([root, [x + j * 0.4 + 0.16, y * 0.62, z + 0.06], [x + j * 0.4, y, z]], "#3d6670", 1.35);
    }
  }
  for (let i = 0; i < 440; i++) {
    const x = roll() * 20 - 10, z = -2.37 - roll() * 14, w = 0.18 + roll() * 0.84;
    const c = Math.abs(x - 0.95) < roll() * 1.7 ? mint : i % 4 ? jade : basalt;
    triangle([x, 0.286, z], [x + w, 0.286, z + 0.053], [x - 0.11, 0.286, z + 0.07], c, 6);
    if (i % 2)
      stroke([[x, 0.29, z], [x + w, 0.29, z + 0.053]], c, 1.31);
  }
  for (let i = 0; i < 120; i++) {
    const z = -2.46 - roll() * 8.5, x = (far ? 2.31 : 0.7) + (roll() - 0.5) * 2.22;
    const c = i % 4 ? "#4b9eb0" : "#91d8ce";
    stroke([[x, 0.296, z], [x + 0.12, 0.295, z + 0.026], [x + 0.12 + roll() * 0.61, 0.296, z + 0.03]], c, 1.67);
  }
  const tones = far ? ["#b7bec6", "#c4c5bf", "#9faec2"] : ["#586083", "#4e5272", "#676585"];
  for (let j = 0; j < 9; j++)
    for (let i = -8; i <= 8; i++) {
      const x = (i + 0.5 * (j % 2)) * 1.36, z = -1.9 + 0.74 * j;
      block(x, 0.08, z, 1.36, 0.57, 0.74, basalt, tones[Math.floor(roll() * 3)], ink);
      stroke([[x - 0.67, 0.652, z - 0.36], [x + 0.14, 0.653, z - 0.35], [x + 0.67, 0.652, z - 0.36]], jade, 1.06);
    }
  for (let i = 0; i < 265; i++) {
    const x = roll() * 11 - 5.5, z = roll() * 4.6 - 2.18;
    const w = 0.035 + roll() * 0.32;
    const c = i % 4 ? (far ? "#899eac" : "#34364f") : jade;
    triangle([x, 0.6505, z], [x + w * 0.31, 0.6505, z - 0.054], [x + w, 0.6505, z + 0.031], c);
    if (i % 5 === 0)
      stroke([[x, 0.6505, z], [x + w * 0.22, 0.6508, z + 0.015], [x + w, 0.6505, z + 0.032]], jade, 1.29);
  }
  if (landing || far) {
    crossing(art, far);
    const x = far ? 1.95 : 0.25;
    for (let i = 0; i < 7; i++) {
      const z = -2.21 + i * 0.74;
      for (const s of sides) {
        const edge = (t, w) => [x + s * (0.87 + w) - (i + t) * x * 0.141, 0.6509, z + 0.74 * t];
        art.quad(edge(0.02, 0), edge(0.98, 0), edge(0.98, 0.07), edge(0.02, 0.07), "#737b87", 6);
        stroke([edge(0.04, 0.015), edge(0.5, 0.014), edge(0.96, 0.015)], i % 2 ? jade : "#99bdbc", 1.22);
        for (let j = 0; j < 4; j++) {
          const t = j * 0.25 + 0.12;
          stroke([edge(t - 0.105, 0.11), edge(t, 0.21), edge(t + 0.105, 0.11)], "#849aaa", 1.32);
        }
      }
    }
  }
  if (landing) {
    for (const s of sides) beacon(art, 2.43 * s, -6.34, 2.63);
    threshold(art, 1.18, -14, 0.82);
  }
  if (far || gate) {
    const x = far ? 2.25 : 0.81;
    threshold(art, x, far ? -7.2 : -4.57, far ? 1.02 : 0.97);
    if (far)
      for (let j = 0; j < 6; j++) block(1.97 + j * 0.05, 0.26, -2.48 - j * 0.61, 1.55, 0.39, 0.59, basalt, "#b8bdb9", ink);
  }
  if (meadow) meadowSteps(art);
  if (gate || reeds) tracks(art, reeds);
  reedFringe(art, reeds, meadow, reeds ? 0.86 : meadow ? 0.34 : gate ? 1.81 : 3.24);
}
