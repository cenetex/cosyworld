import { noise, samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

// The Solar Temple's terraces stand above a sea of cloud. Each terrace floor
// spans this rectangle around its site origin (archive-world draws it).
export const terraceFloor = { left: -7.8, right: 8.4, back: -4.6, front: 3.4, top: 0.65 };
// How far below the lowest terrace the cloud tops sit.
export const cloudDepth = 5.6;

const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const blend = (a, b, t) => a.map((n, i) => mix(n, b[i], t));
const sunlit = [1, 0.985, 0.95], shade = [0.83, 0.82, 0.92], warm = [1, 0.93, 0.84];
const rockLow = [0.42, 0.45, 0.6], rockHigh = [0.6, 0.62, 0.74], snow = [0.97, 0.98, 1];

function layered(roll, x, z) {
  let sum = 0, amp = 1, total = 0;
  for (let o = 0; o < 4; o++) {
    sum += amp * noise(roll, x + 17.3 * o, z - 11.1 * o);
    total += amp;
    amp *= 0.5;
    x *= 2.03;
    z *= 2.03;
  }
  return sum / total;
}

export function onTerrace(terraces, [x, y, z], margin = 0) {
  const { left, right, back, front, top } = terraceFloor;
  return terraces.some(([u, h, v]) => x > u + left - margin && x < u + right + margin &&
    z > v + back - margin && z < v + front + margin && Math.abs(y - h - top) < .06);
}

export function cloudLevel(terraces) {
  return Math.min(...terraces.map(t => t[1])) - cloudDepth;
}

// One rounded billow: a flattened dome with a lumpy rim, lit from above-left.
function puff(quad, roll, [x, y, z], r, height) {
  const rings = [[0, 1], [0.5, 0.88], [0.85, 0.5], [1, 0]];
  const sides = 10, twist = roll() * tau;
  const lump = Array.from({ length: sides }, () => 0.82 + 0.3 * roll());
  const point = (i, [up, spread]) => {
    const a = twist + (i * tau) / sides, k = lump[i % sides];
    return [x + r * spread * k * Math.cos(a), y + height * up, z + r * spread * k * Math.sin(a) * 0.82];
  };
  const tone = (i, [up]) => {
    const a = twist + (i * tau) / sides;
    const light = smoothStep(0.5 + 0.5 * up - 0.28 * Math.cos(a) + 0.2 * Math.sin(a));
    return blend(shade, up > 0.8 ? sunlit : warm, light);
  };
  for (let j = 0; j + 1 < rings.length; j++)
    for (let i = 0; i < sides; i++) {
      const a = rings[j], b = rings[j + 1];
      quad("#ffffff", [point(i, a), point(i + 1, a), point(i + 1, b), point(i, b)], undefined,
        1, undefined, [tone(i, a), tone(i + 1, a), tone(i + 1, b), tone(i, b)]);
    }
}

function billow(quad, roll, base, size) {
  const [x, y, z] = base;
  puff(quad, roll, base, size, size * (0.42 + 0.16 * roll()));
  const parts = 1 + Math.floor(roll() * 3);
  for (let k = 0; k < parts; k++) {
    const a = roll() * tau, d = size * (0.45 + 0.4 * roll()), s = size * (0.42 + 0.3 * roll());
    puff(quad, roll, [x + d * Math.cos(a), y + size * 0.08 * roll(), z + d * Math.sin(a) * 0.8], s, s * 0.62);
  }
}

// A snow peak breaking through the clouds, faceted like the card art's ranges.
function peak({ quad }, roll, [x, y, z], radius, height) {
  const sides = 9, rows = 5, turn = roll() * tau;
  const shape = Array.from({ length: sides }, () => 0.7 + 0.45 * roll());
  const tip = [x + radius * 0.12 * (roll() - 0.5), y + height, z + radius * 0.12 * (roll() - 0.5)];
  const ring = (i, t) => {
    const a = turn + (i * tau) / sides, k = shape[i % sides];
    const s = Math.pow(1 - t, 1.25);
    return [mix(tip[0], x + radius * k * Math.cos(a), s), mix(tip[1], y, 1 - t) + height * 0.04 * Math.sin(i * 2.7 + t * 5),
      mix(tip[2], z + radius * k * Math.sin(a), s)];
  };
  const color = (i, t) => {
    const a = turn + (i * tau) / sides;
    const lit = 0.55 + 0.45 * Math.cos(a - 2.3);
    const line = 0.52 + 0.12 * Math.sin(i * 3.1);
    const cover = smoothStep((t - line) / 0.08) * (0.72 + 0.28 * lit);
    return blend(blend(rockLow, rockHigh, lit), snow, cover).map(n => n * (0.78 + 0.22 * lit));
  };
  for (let r = 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows;
    for (let i = 0; i < sides; i++)
      quad("#ffffff", [ring(i, t0), ring(i + 1, t0), ring(i + 1, t1), ring(i, t1)], undefined, 1, undefined,
        [color(i, t0), color(i + 1, t0), color(i + 1, t1), color(i, t1)]);
  }
}

// The sea itself: a rolling sheet in polar rings (no square grid), billows on
// top, and a few snow peaks poking through toward the horizon. Coordinates are
// world space; `origin` is subtracted when the caller draws in local space.
export function cloudSea(kit, { terraces, seed = 0, origin = [0, 0, 0], night = false }) {
  if (!terraces.length) return;
  const roll = samples(seed, "solar-clouds")("sea");
  let index = 0;
  const next = () => roll(index++, 7);
  const level = cloudLevel(terraces);
  const center = [0, 2].map(i => terraces.reduce((s, t) => s + t[i], 0) / terraces.length);
  const at = (x, y, z) => [x - origin[0], y - origin[1], z - origin[2]];
  const dim = night ? 0.42 : 1;
  const quad = (k, points, uv, light, effect, pigments) =>
    kit.quad(k, points.map(p => at(...p)), uv, light, effect, pigments?.map(c => c.map(n => n * dim)));
  const radii = [0, 6, 13, 21, 31, 44, 60, 80, 106, 140, 185, 245, 320];
  const sides = 56;
  const sheet = (i, j) => {
    const a = (i * tau) / sides, r = radii[j];
    const x = center[0] + r * Math.cos(a), z = center[1] + r * Math.sin(a);
    const swell = layered(roll, x / 15, z / 15);
    return [x, level - 0.9 + 1.5 * swell, z, swell];
  };
  for (let j = 0; j + 1 < radii.length; j++)
    for (let i = 0; i < sides; i++) {
      const c = [sheet(i, j), sheet(i + 1, j), sheet(i + 1, j + 1), sheet(i, j + 1)];
      quad("#ffffff", c.map(p => p.slice(0, 3)), undefined, 1, undefined,
        c.map(p => blend(shade, sunlit, 0.55 + 0.4 * p[3])));
    }
  const ridge = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * tau + 0.5 * next(), r = 120 + 85 * next();
    const p = [center[0] + r * Math.cos(a), level - 3, center[1] + r * Math.sin(a)];
    ridge.push(p);
    peak({ quad }, next, p, 26 + 22 * next(), 20 + 26 * next());
  }
  // Billows gather in drifts: dense where the swell is high, open between.
  const count = 420;
  for (let k = 0; k < count; k++) {
    const t = (k + 0.5) / count;
    const r = 7 + 230 * t * t + 6 * next();
    const a = k * 2.39996 + 0.4 * next();
    const x = center[0] + r * Math.cos(a), z = center[1] + r * Math.sin(a);
    const swell = layered(roll, x / 15, z / 15);
    if (swell < 0.36 + 0.2 * next()) continue;
    const size = (2.6 + 0.035 * r) * (0.75 + 0.6 * next()) * (0.6 + swell);
    billow(quad, next, [x, level - 0.9 + 1.5 * swell, z], size);
  }
  for (const [x, y, z] of ridge)
    for (let k = 0; k < 5; k++) {
      const a = next() * tau, d = 18 + 14 * next();
      billow(quad, next, [x + d * Math.cos(a), level - 0.3, z + d * Math.sin(a)], 4 + 4 * next());
    }
}
