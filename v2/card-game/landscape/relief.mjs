import { smoothStep } from "./surfaces.mjs";

export function samples(seed, region) {
  return (layer) => {
    const label = "landscape-v1/" + region + "/" + seed + "/" + layer;
    let salt = 0x811c9dc5;
    for (const c of label) salt = Math.imul(salt ^ c.charCodeAt(0), 0x01000193);
    return (i, j = 0) => {
      let n = salt ^ Math.imul(i, 0x9e3779b1);
      n = Math.imul(n ^ (n >>> 16), 0x85ebca77) ^ Math.imul(j, 0xc2b2ae3d);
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

export function heightField({ left, right, back, front, step }, elevation) {
  if (
    ![left - 2, right + 2, back - 2, front + 2].every(Number.isSafeInteger) ||
    (right - left + 3) * (front - back + 3) > 1000000 ||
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
  // Cells whose triangles were split along the other diagonal when drawn.
  const flips = new Uint8Array(heights.length);

  function surface(x, z) {
    if (
      !(
        x >= left * step &&
        x <= right * step &&
        z >= back * step &&
        z <= front * step
      )
    )
      return null;
    const u = x === left * step ? left : x === right * step ? right : x / step,
      v = z === back * step ? back : z === front * step ? front : z / step;
    const i = Math.min(right - 1, Math.floor(u)),
      j = Math.min(front - 1, Math.floor(v));
    const a = y(i, j),
      b = y(i + 1, j),
      c = y(i + 1, j + 1),
      d = y(i, j + 1);
    const dx = u - i,
      dz = v - j;
    if (flips[at(i, j)]) {
      const low = dx + dz <= 1;
      const sx = low ? b - a : c - d, sz = low ? d - a : c - b;
      const height = low ? a + sx * dx + sz * dz : c + sx * (dx - 1) + sz * (dz - 1);
      return { x, z, y: height, slope: Math.hypot(sx, sz) / step };
    }
    const sx = dx > dz ? b - a : c - d,
      sz = dx > dz ? c - b : d - a;
    const height =
      dx > dz
        ? a * (1 - dx) + b * (dx - dz) + c * dz
        : a * (1 - dz) + d * (dz - dx) + c * dx;
    return { x, z, y: height, slope: Math.hypot(sx, sz) / step };
  }

  // With `follow`, each cell is split along the diagonal its colours and
  // heights change least across, so paths and banks run as smooth slants
  // instead of square steps.
  function* steps({ quad }, { material, uv, light = 1, pigment, follow = false }) {
    const vertex = (i, j) => [i * step, y(i, j), j * step];
    const swatches = pigment && [];
    const tones = new Float64Array(heights.length);
    const color = (i, j) =>
      (swatches[at(i, j)] ??= pigment(i * step, j * step, y(i, j)));
    const tone = (i, j) => {
      const cell = at(i, j);
      if (tones[cell]) return tones[cell];
      const dx = (y(i + 1, j) - y(i - 1, j)) / (2 * step);
      const dz = (y(i, j + 1) - y(i, j - 1)) / (2 * step);
      const sun = (0.72 + 0.49 * dx - 0.42 * dz) / Math.hypot(1, dx, dz);
      const wet = 0.68 + 0.32 * smoothStep(y(i, j) / 0.36);
      return (tones[cell] = light * (0.56 + 0.57 * sun) * wet);
    };
    const corners = (f, i, j) => [
      f(i, j),
      f(i + 1, j),
      f(i + 1, j + 1),
      f(i, j + 1),
    ];
    const key = (i, j) => {
      const c = pigment ? color(i, j) : [0, 0, 0];
      return [c[0], c[1], c[2], y(i, j) * 0.6];
    };
    const apart = (p, q) => Math.hypot(...p.map((n, k) => n - q[k]));
    for (let j = back; j < front; j++) {
      yield;
      for (let i = left; i < right; i++) {
        const points = corners(vertex, i, j);
        if (points.every(([, h]) => h < -0.002)) continue;
        const rect = tile(uv, i, j);
        let order = [0, 1, 2, 3];
        if (follow) {
          const [a, b, c, d] = corners(key, i, j);
          if (apart(b, d) + 1e-6 < apart(a, c)) {
            order = [1, 2, 3, 0];
            flips[at(i, j)] = 1;
          }
        }
        const pick = (list) => order.map((k) => list[k]);
        const square = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]];
        quad(
          material,
          pick(points),
          order[0] ? pick(square) : rect,
          pick(corners(tone, i, j)),
          undefined,
          pigment && pick(corners(color, i, j)),
        );
      }
    }
  }
  function draw(kit, style) {
    const work = steps(kit, style);
    while (!work.next().done);
  }
  return { surface, draw, steps };
}

export function tile([a, b, c, d], i, j) {
  return [i % 2 ? c : a, j % 2 ? d : b, i % 2 ? a : c, j % 2 ? b : d];
}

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
