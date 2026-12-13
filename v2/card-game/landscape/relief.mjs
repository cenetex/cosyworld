import { seedHash } from "../pack-specials.mjs";
import { smoothStep } from "./surfaces.mjs";

// Address samples by world coordinates. A rejected tree or an extra layer
// cannot move its neighbours or change the coast.
export function samples(seed, region) {
  return (layer) => {
    const salt = seedHash("landscape-v1/" + region + "/" + seed + "/" + layer);
    return (i, j = 0) => {
      let n = salt ^ Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77);
      n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
      n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
  };
}

const mix = (a, b, t) => a + (b - a) * t;

export function noise(sample, x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  const u = smoothStep(x - i),
    v = smoothStep(z - j);
  const row = (k) => mix(sample(i, k), sample(i + 1, k), u);
  return mix(row(j), row(j + 1), v);
}

// A patch has integer cell bounds and a world-space spacing. The outer
// sample on each side supplies matching lighting at adjoining edges.
export function heightField({ left, right, back, front, step }, elevation) {
  if (
    ![left, right, back, front].every(Number.isSafeInteger) ||
    left >= right ||
    back >= front ||
    !Number.isFinite(step) ||
    step <= 0
  )
    throw Error("Invalid landscape bounds");
  const stride = right - left + 3;
  const at = (i, j) => (j - back + 1) * stride + i - left + 1;
  const heights = new Float32Array(stride * (front - back + 3));
  for (let j = back - 1; j <= front + 1; j++)
    for (let i = left - 1; i <= right + 1; i++)
      heights[at(i, j)] = elevation(i * step, j * step);
  if (!heights.every(Number.isFinite)) throw Error("Invalid landscape height");
  const y = (i, j) => heights[at(i, j)];

  // Same diagonal as shore-terrain.quad, including the last shared edge.
  function surface(x, z) {
    const u = x / step,
      v = z / step;
    if (u < left || u > right || v < back || v > front) return null;
    const i = Math.min(right - 1, Math.floor(u)),
      j = Math.min(front - 1, Math.floor(v));
    const a = y(i, j),
      b = y(i + 1, j),
      c = y(i + 1, j + 1),
      d = y(i, j + 1);
    const dx = u - i,
      dz = v - j;
    const sx = dx > dz ? b - a : c - d,
      sz = dx > dz ? c - b : d - a;
    return { x, z, y: a + sx * dx + sz * dz, slope: Math.hypot(sx, sz) / step };
  }

  function draw({ quad }, { material, uv, light = 1 }) {
    const vertex = (i, j) => [i * step, y(i, j), j * step];
    const tone = (i, j) => {
      const dx = (y(i + 1, j) - y(i - 1, j)) / (2 * step);
      const dz = (y(i, j + 1) - y(i, j - 1)) / (2 * step);
      const sun = (0.72 + 0.49 * dx - 0.42 * dz) / Math.hypot(1, dx, dz);
      const wet = 0.68 + 0.32 * smoothStep(y(i, j) / 0.36);
      return light * (0.56 + 0.57 * sun) * wet;
    };
    const corners = (f, i, j) => [
      f(i, j),
      f(i + 1, j),
      f(i + 1, j + 1),
      f(i, j + 1),
    ];
    for (let j = back; j < front; j++) {
      for (let i = left; i < right; i++) {
        const points = corners(vertex, i, j);
        if (points.every(([, h]) => h < -0.002)) continue;
        quad(material, points, tile(uv, i, j), corners(tone, i, j));
      }
    }
  }
  return { surface, draw };
}

export function tile([a, b, c, d], i, j) {
  return [i % 2 ? c : a, j % 2 ? d : b, i % 2 ? a : c, j % 2 ? b : d];
}

// Each candidate owns a cell. Keep a margin so adjacent trunks cannot meet.
export function scatter(
  field,
  sample,
  { left, right, back, front, spacing },
  plant,
) {
  for (let j = back; j < front; j++) {
    for (let i = left; i < right; i++) {
      const x = (i + 0.18 + 0.64 * sample(3 * i, j)) * spacing;
      const z = (j + 0.18 + 0.64 * sample(3 * i + 1, j)) * spacing;
      const ground = field.surface(x, z);
      if (ground && ground.y > 0) plant(ground, sample(3 * i + 2, j));
    }
  }
}
