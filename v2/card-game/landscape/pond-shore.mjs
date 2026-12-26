import { effects, theban } from "../shore-materials.mjs";
import { mark } from "../shore-route.mjs";
import { noise } from "./relief.mjs";
import { bankHeight as level, smoothStep, yard } from "./surfaces.mjs";

const tau = Math.PI * 2;
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
const clamp = (t) => Math.max(0, Math.min(1, t));

export const edge = (z) =>
  -2.4 + 3.46 * Math.pow(clamp((z - 2.48) / 4.89), 1.45) + 0.094 * Math.sin(3.5 * z);
export const lip = (x) =>
  7.45 + 0.056 * Math.cos(x * 3.9) + 0.037 * Math.sin(x * 7.6) + 0.062 * Math.cos(x * 1.45);

const trail = [[0.15, 7.3], [-0.9, 6.55], [-1.7, 5.25], [-2.7, 4.2], [-3.8, 3.2], [-4.75, 2.2],
  [-5.38, 1], [-5.42, 0.1]];

function trailDistance(x, z) {
  let best = 9;
  for (let i = 1; i < trail.length; i++) {
    const [ax, az] = trail[i - 1], [bx, bz] = trail[i];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}

function walkways() {
  const points = [];
  for (const leg of [0, 1])
    for (const id of ["vale", "keeper", "moth"])
      for (const close of [0, 1])
        for (let i = 0; i <= 48; i++) {
          const p = mark(id, leg, i / 48, close);
          points.push([p.x, p.z]);
        }
  return (x, z, reach) => points.some(([a, b]) => Math.abs(a - x) < reach && Math.abs(b - z) < reach);
}

const soil = [0.205, 0.16, 0.14], loam = [0.3, 0.23, 0.18], trodden = [0.47, 0.365, 0.27];
const moss = [0.165, 0.245, 0.17], sage = [0.29, 0.33, 0.19], mud = [0.095, 0.09, 0.105];

function ground({ quad }, patch, fine) {
  const inYard = (x, z) => x >= yard.left && x <= yard.right && z >= yard.back && z <= yard.front;
  const paint = (x, z) => {
    const broad = noise(patch, x * 0.8, z * 0.9), tooth = noise(fine, x * 3.1, z * 3.3);
    const track = trailDistance(x, z) + 0.45 * (tooth - 0.5) + 0.25 * (broad - 0.5);
    let color = mix(soil, loam, smoothStep((tooth - 0.3) / 0.45));
    color = mix(color, mix(moss, sage, smoothStep((tooth - 0.45) / 0.3)),
      smoothStep((broad - 0.43) / 0.18) * smoothStep((track - 0.55) / 0.35));
    color = mix(color, trodden, (1 - smoothStep((track - 0.25) / 0.45)) * (0.72 + 0.28 * tooth));
    const wet = 1 - smoothStep((Math.min(edge(z) - x, lip(x) - z) - 0.08 - 0.3 * broad) / 0.3);
    const near = z > -0.5 ? mix(color, mud, wet) : color;
    return mix(near, mud, 0.75 * smoothStep((-12 - x) / 4));
  };
  const vertex = (x, z) => {
    const t = z > 3.9 ? z + (lip(x) - 7.49) * clamp((z - 3.89) / 3.6) ** 5 : z;
    return [x, inYard(x, t) ? yard.floor - 0.006 : level(t), t];
  };
  const rows = [-21.7, -17, -13, -10, -7.8, -6, -4.4, -3, -1.5, -0.5, 0.2];
  while (rows.at(-1) < 7.2) rows.push(rows.at(-1) + 0.27);
  rows.push(7.49);
  const steps = [0, 0.16, 0.36, 0.6, 0.86, 1.15, 1.45, 1.75, 2.05, 2.35, 2.65, 2.95, 3.3, 3.65, 4,
    4.4, 4.85, 5.4, 6.1, 7.41];
  const beyond = [-11.5, -13, -15, -18, -22, -27];
  const line = (z) => [...steps.map((d) => edge(Math.min(z, 7.37)) - d),
    ...beyond.map((x) => (z < -10 ? edge(z) - 7.41 : x))];
  for (let j = 1; j < rows.length; j++) {
    const near = line(rows[j - 1]), far = line(rows[j]);
    for (let i = 1; i < near.length; i++) {
      if (near[i - 1] - near[i] < 0.01) continue;
      const corners = [[far[i - 1], rows[j]], [far[i], rows[j]], [near[i], rows[j - 1]], [near[i - 1], rows[j - 1]]];
      const points = corners.map(([x, z]) => vertex(x, z));
      quad("#ffffff", points, undefined, [1, 1, 1, 1], effects.base,
        points.map(([x, , z]) => paint(x, z)));
    }
  }
}

function slab(quad, color, x, z, r, turn, lift, roll) {
  const rim = Array.from({ length: 8 }, (_, i) => {
    const a = turn + (i * tau) / 8;
    const d = r * (0.72 + 0.5 * roll(i + 3));
    return [x + d * Math.cos(a) * 1.18, z + d * Math.sin(a) * 0.86];
  });
  for (const [k, h, tone] of [[1.12, lift - 0.0014, "#141116"], [1, lift, color]]) {
    const p = rim.map(([px, pz]) => [x + (px - x) * k, level(z + (pz - z) * k) + h, z + (pz - z) * k]);
    for (let i = 1; i < 7; i += 2) {
      const shade = k === 1 ? 0.86 + 0.26 * roll(i + 11) : 1;
      quad(tone, [p[0], p[Math.min(7, i + 2)], p[i + 1], p[i]], undefined, [shade, shade, shade * 0.93, shade * 1.05]);
    }
  }
}

const flags = ["#3c363f", "#453e46", "#3a3b43", "#4a413e"];

function paving({ quad }, pick) {
  let n = 0;
  const lay = (x, z, r) => {
    n++;
    if (x > edge(z) - r * 1.1 || z > lip(x) - r * 0.82 || z < 0.12) return;
    slab(quad, flags[Math.floor(pick(n, 1) * 4)], x, z, r, pick(n, 2) * 6, 0.0026 + 0.0012 * (n % 2),
      (i) => pick(n, i + 4));
  };
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 10; i++) {
      const z = 7.2 - row * 0.4 + 0.14 * (pick(i, row) - 0.5);
      const x = -2.9 + i * 0.43 + (row % 2) * 0.21 + 0.18 * (pick(row, i) - 0.5);
      if (trailDistance(x, z) < 1.35 - row * 0.16 || (row === 0 && x < 0.9)) lay(x, z, 0.19 + 0.08 * pick(i, row + 9));
    }
  for (let s = 1; s < trail.length; s++) {
    const [ax, az] = trail[s - 1], [bx, bz] = trail[s];
    const count = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.44);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (z > 5.9) continue;
      const side = 0.26 * (pick(s, i) - 0.5);
      lay(x + side, z + 0.1 * (pick(i, s + 20) - 0.5), 0.17 + 0.1 * pick(s + 30, i));
      if (pick(i, s + 40) > 0.42) lay(x + (side > 0 ? -0.38 : 0.4), z + 0.14, 0.1 + 0.08 * pick(s + 50, i));
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = -5.8 + 6.6 * pick(i, 60), z = 0.4 + 6.8 * pick(i, 61);
    if (trailDistance(x, z) < 1.1) lay(x, z, 0.035 + 0.05 * pick(i, 62));
  }
}

export function stone(quad, [x, y, z], [w, h, d], color, yaw, mossy, sides = 6) {
  const ring = (k, up) => Array.from({ length: sides }, (_, i) => {
    const a = yaw + (i * tau) / sides;
    const r = k * (0.86 + 0.2 * Math.sin(i * 2.7 + x * 5) + 0.14 * Math.cos(i * 4.3 + z * 3));
    return [x + w * r * Math.cos(a), y + h * (up + 0.12 * Math.sin(i * 1.9 + yaw * 3)), z + d * r * Math.sin(a)];
  });
  const foot = ring(1, -0.35), crown = ring(0.8, 0.82);
  const top = [x + 0.09 * w, y + h, z - 0.06 * d];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const light = 0.74 + 0.34 * Math.max(0, Math.sin(yaw + (i * tau) / sides + 2.4));
    quad(color, [crown[i], crown[j], foot[j], foot[i]], undefined, [light, light, light * 0.45, light * 0.45]);
  }
  for (let i = 0; i < sides; i += 2)
    quad(mossy && i !== 2 ? "#243426" : color, [top, crown[(i + 2) % sides], crown[(i + 1) % sides], crown[i]], undefined,
      [1.3, 1.02 + 0.07 * i, 1.16, 1.22]);
}

const root = "#2f2224";
const rocks = ["#343440", "#3d3842", "#2c323e", "#423b39"];

function waterline({ quad, beam }, pick, state) {
  const gap = (x, z) => (state.berth && x > -0.65 && z > 5.85) || (state.mirrorWalk && x > 0 && z > 6.6);
  const bank = [];
  for (let x = -27; x < -9; x += 1.5) bank.push([x, lip(x), 0, 1]);
  for (let x = -9; x < edge(7.37) - 0.01; x += 0.23) bank.push([x, lip(x), 0, 1]);
  for (let z = 7.37; z > 0.2; z -= 0.23) bank.push([edge(z), Math.min(z, lip(edge(z))), 1, 0]);
  for (let z = 0.2; z > -5.6; z -= 0.8) bank.push([edge(z), z, 1, 0]);
  for (let i = 1; i < bank.length; i++) {
    const [ax, az, au, aw] = bank[i - 1], [bx, bz, bu, bw] = bank[i];
    const top = (x, z) => [x, level(z), z];
    const mid = (x, z, u, w) => [x + u * 0.09, level(z) * 0.45, z + w * 0.09];
    const low = (x, z, u, w) => [x + u * 0.16, -0.035, z + w * 0.16];
    quad("#2a2123", [top(ax, az), top(bx, bz), mid(bx, bz, bu, bw), mid(ax, az, au, aw)], undefined,
      [1.05, 1.05, 0.8, 0.8]);
    quad("#171720", [mid(ax, az, au, aw), mid(bx, bz, bu, bw), low(bx, bz, bu, bw), low(ax, az, au, aw)]);
  }
  for (let i = 4; i < bank.length; i++) {
    const [x, z, u, w] = bank[i];
    if (x < -6.5 || (pick(i, 0) < 0.3 && i % 3)) continue;
    const big = pick(i, 1) ** 2;
    const r = 0.055 + 0.15 * big;
    const out = 0.02 + 0.1 * pick(i, 2);
    const at = [x + u * out - (1 - u) * 0, 0.012 + 0.025 * pick(i, 3), z + w * out - w * r * 0.5];
    if (u) at[0] += r * 0.15;
    if (gap(at[0] + r, at[2])) continue;
    stone(quad, at, [r * 1.35, 0.03 + 0.09 * big + (u ? 0.04 * pick(i, 4) : 0), r * 0.9], rocks[Math.floor(pick(i, 5) * 4)],
      pick(i, 6) * 6, pick(i, 7) > 0.5);
    if (pick(i, 8) > 0.88 && !gap(at[0], at[2]))
      stone(quad, [at[0] + u * 0.3, -0.005, at[2] + w * 0.04], [0.09, 0.045, 0.07], rocks[2], pick(i, 9) * 6, false, 6);
  }
  for (let i = 0; i < 24; i++) {
    const x = -5.6 + i * 0.29 + 0.24 * (pick(i, 20) - 0.5);
    if (x > edge(7.37) || gap(x + 0.2, lip(x)) || pick(i, 22) < 0.25) continue;
    const r = 0.04 + 0.19 * pick(i, 21) ** 3;
    stone(quad, [x, -0.014, lip(x) + 0.11 + 0.08 * pick(i, 23)], [r * 1.4, 0.025 + 0.36 * r, r * 0.55], rocks[(i * 3) % 4], i * 2.1, i % 6 === 0, 6);
  }
  for (const [x, z, u, w, length] of [[-3.3, 7.3, -0.3, 1, 0.45], [-2.6, 7.32, 0.35, 1, 0.42], [-4.6, 7.3, 0.2, 1, 0.5],
    [edge(4.6), 4.6, 1, 0.35, 0.75], [edge(3.3), 3.3, 1, -0.3, 0.9], [edge(5.7), 5.7, 1, 0.2, 0.5], [edge(1.6), 1.6, 1, 0.5, 0.7]]) {
    if (gap(x + u * length, z + w * length)) continue;
    const knee = [x + u * 0.16, level(z) + 0.035, z + w * 0.14];
    const tip = [x + u * length * 0.8, -0.03, z + w * length * 0.5];
    beam(root, [x - u * 0.12, level(z) - 0.05, z - w * 0.12], knee, 0.07);
    beam(root, knee, tip, 0.04);
    beam(root, knee, [knee[0] + w * 0.22 + u * 0.1, -0.03, knee[2] + u * 0.18 + w * 0.1], 0.022);
  }
}

function blade(quad, color, [x, y, z], height, bend, turn, width, jointed) {
  const cx = Math.cos(turn), cz = Math.sin(turn) * 0.7;
  const sx = -Math.sin(turn) * width, sz = Math.cos(turn) * width;
  const tip = [x + cx * bend, y + height * (1 - 0.3 * bend / height), z + cz * bend];
  if (!jointed) {
    quad(color, [tip, tip, [x + sx, y, z + sz], [x - sx, y, z - sz]], [[0, 0], [1, 0], [1, 1], [0, 1]],
      [1.3, 1.3, 0.55, 0.55], effects.reeds);
    return;
  }
  const mid = [x + cx * bend * 0.35, y + height * 0.68, z + cz * bend * 0.35];
  const left = [mid[0] - sx * 0.7, mid[1], mid[2] - sz * 0.7], right = [mid[0] + sx * 0.7, mid[1], mid[2] + sz * 0.7];
  quad(color, [left, right, [x + sx, y, z + sz], [x - sx, y, z - sz]], [[0, 0.32], [1, 0.32], [1, 1], [0, 1]],
    [1.02, 1.02, 0.55, 0.55], effects.reeds);
  quad(color, [tip, tip, right, left], [[0, 0], [1, 0], [1, 0.32], [0, 0.32]], [1.3, 1.3, 1.02, 1.02], effects.reeds);
}

const straw = ["#6e5b38", "#85704a", "#55502f", "#3c4a2e", "#2e402e"];

function tufts({ quad }, pick, state) {
  const walked = walkways();
  let n = 0;
  const tuft = (x, z, size, hue) => {
    n++;
    if (x > edge(z) - 0.04 || z > lip(x) - 0.04 || walked(x, z, 0.24 + size * 0.45)) return;
    if (state.berth && x > -0.65 && z > 5.85) return;
    for (let k = 0; k < 5; k++) {
      const turn = pick(n, k) * tau;
      blade(quad, straw[(hue + (k > 2 ? 1 : 0)) % 5], [x + 0.07 * Math.cos(turn), level(z) - 0.01, z + 0.05 * Math.sin(turn)],
        size * (0.55 + 0.7 * pick(n, k + 9)), size * (0.2 + 0.6 * pick(n, k + 18)), turn, 0.009 + 0.01 * size);
    }
  };
  for (let i = 0; i < 110; i++) {
    const z = 0.3 + 7.05 * pick(i, 70);
    const x = i % 2 ? edge(z) - 0.1 - 0.5 * pick(i, 71) ** 2 : edge(z) - 0.3 - 6.6 * pick(i, 71);
    if (z > 6.4 && x > -2.6 && x < 0.7 && i % 4) continue;
    tuft(x, z, 0.09 + 0.2 * pick(i, 72) ** 2, Math.floor(pick(i, 73) * 5));
  }
  for (let i = 0; i < 44; i++) {
    const x = -7.5 + 5.2 * pick(i, 74), z = lip(x) - 0.1 - 0.8 * pick(i, 75) ** 2;
    if (x > -3.4 && i % 3) continue;
    tuft(x, z, 0.14 + 0.2 * pick(i, 76), i % 3);
  }
  for (let i = 0; i < 24; i++) {
    const z = -0.6 - 3.5 * pick(i, 77);
    tuft(edge(z) - 0.08 - 0.35 * pick(i, 78), z, 0.16 + 0.26 * pick(i, 79), i % 5);
  }
}

function reedbed({ quad, beam }, pick, x, z, size, plumes, base = 0.01) {
  const salt = Math.round(x * 100);
  for (let k = 0; k < 20; k++) {
    const turn = pick(salt, k) * tau, spread = 0.3 * size * Math.sqrt(pick(salt, k + 30));
    const root = [x + spread * Math.cos(turn) * 1.3, base, z + spread * Math.sin(turn) * 0.5];
    const height = size * (0.35 + 0.6 * pick(salt, k + 60));
    blade(quad, ["#35422f", "#4a4a30", "#62532f", "#27362f"][k % 4], root, height,
      height * (0.1 + 0.55 * pick(salt, k + 90) ** 2), turn, 0.01 + 0.008 * size, true);
  }
  for (let k = 0; k < plumes; k++) {
    const turn = pick(salt, k + 120) * tau;
    const lean = (pick(salt, k + 150) - 0.5) * 0.6 * size;
    const root = [x + 0.18 * size * Math.cos(turn), base, z + 0.08 * size * Math.sin(turn)];
    const tip = [root[0] + lean, base + size * (0.8 + 0.36 * pick(salt, k + 180)), root[2]];
    beam("#64543a", root, tip, 0.009);
    if (k % 4 === 2) {
      beam("#42261f", [tip[0] - lean * 0.12, tip[1] - 0.11 * size, tip[2]], tip, 0.032);
      continue;
    }
    const side = lean < 0 ? -1 : 1;
    for (let f = 0; f < 6; f++) {
      const from = [tip[0] - lean * f * 0.014, tip[1] - size * 0.022 * f, tip[2] + 0.005 * (f % 3 - 1)];
      const end = [from[0] + side * size * (0.035 + 0.02 * ((f * 5) % 4)), from[1] - size * (0.09 + 0.012 * ((f * 3) % 4)), from[2]];
      quad(f % 2 ? "#8b7a68" : "#6b5d52", [[from[0] - 0.008, from[1], from[2]], [from[0] + side * 0.008, from[1] + 0.026 * size, from[2]],
        end, end], [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], [1.1, 1.2, 0.8, 0.8], effects.reeds);
    }
  }
}

function reeds(kit, pick, state) {
  for (const [x, z, size, plumes, base] of [
    [-2.85, 7.52, 0.8, 6], [-3.45, 7.66, 1.15, 7], [-4.3, 7.62, 0.95, 4], [-5.6, 7.55, 0.8, 2],
    [1.2, 6.8, 0.4, 3], [1.62, 7.58, 0.66, 6], [2.05, 7.84, 0.85, 6], [1.08, 7.78, 0.28, 1],
    [0.42, 5.9, 0.5, 3], [-0.28, 5.55, 0.42, 1], [-1.28, 3.9, 0.7, 4], [-1.8, 3.0, 0.82, 4],
    [-2.05, 1.9, 0.62, 3], [-2.1, -0.6, 0.7, 3], [-1.95, -2.2, 0.85, 4], [-12.8, 6.4, 1, 3],
  ]) {
    if ((state.mirrorWalk && x > 0 && z > 6.6) || (state.berth && x > -0.65 && z > 5.85)) continue;
    reedbed(kit, pick, x, z, size, plumes, base);
  }
}

function embankment({ quad }, pick) {
  for (let course = 0; course < 2; course++)
    for (let i = 0; i < 26; i++) {
      const z = -5.3 - i * 0.45 - course * 0.22;
      const x = -2.02 - course * 0.34 + 0.12 * Math.sin(z * 2.1);
      stone(quad, [x, 0.07 + course * 0.2, z], [0.24 + 0.06 * pick(i, course + 80), 0.14, 0.27],
        rocks[Math.floor(pick(i, course + 82) * 4)], pick(i, course + 84) * 6, course === 1 && i % 3 === 0, 6);
    }
}

function boulders({ quad }, pick, state) {
  const walked = walkways();
  for (const [x, z, r, h] of [[-4.55, 6.7, 0.42, 0.24], [-4.0, 7.05, 0.27, 0.16], [-5.4, 5.6, 0.5, 0.3], [-3.3, 5.45, 0.22, 0.12],
    [-6.9, 4.3, 0.55, 0.34], [-6.2, 3.7, 0.28, 0.18], [-2.55, 2.55, 0.26, 0.17], [-2.4, 1.6, 0.33, 0.2], [-3.1, 0.75, 0.24, 0.13],
    [-7.7, 6.4, 0.6, 0.3], [-2.3, -0.2, 0.3, 0.2], [0.72, 6.35, 0.2, 0.14], [-0.1, 5.2, 0.25, 0.16], [-9.6, 4.2, 0.5, 0.3]]) {
    if (walked(x, z, r * 0.8) || (state.berth && x > -0.65 && z > 5.85) || (state.mirrorWalk && x > 0 && z > 6.6)) continue;
    stone(quad, [x, level(z), z], [r, h, r * 0.75], rocks[Math.abs(Math.round(x * 3)) % 4], x * 7 + pick(Math.round(z * 9), 3), true, 9);
    stone(quad, [x + r * 0.95, level(z), z + r * 0.25], [r * 0.4, h * 0.45, r * 0.32], rocks[1], z * 5, false, 6);
  }
}

export function shore(kit, layer, state) {
  const pick = layer("shore-stones");
  ground(kit, layer("shore-earth"), layer("shore-grain"));
  paving(kit, pick);
  waterline(kit, pick, state);
  embankment(kit, pick);
  boulders(kit, pick, state);
  tufts(kit, layer("shore-tufts"), state);
  reeds(kit, layer("shore-reeds"), state);
}
