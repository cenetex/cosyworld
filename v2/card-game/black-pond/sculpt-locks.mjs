const right = [0.85208807, 0.03199454, -0.52241964];
const up = [-0.09994666, 0.98970905, -0.10240441];
const front = [0.51376706, 0.13947167, 0.84651702];
const origin = [-7.90465, 163.98259, 0.22925];
const { sin, cos, PI } = Math;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, t = 1) => [a[0] + t * b[0], a[1] + t * b[1], a[2] + t * b[2]];
function unit(v) {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
function head(p, i) {
  const a = [p[i] * 100 - origin[0], p[i + 1] * 100 - origin[1], p[i + 2] * 100 - origin[2]];
  return [dot(a, right), dot(a, up), dot(a, front)];
}
const world = ([x, y, z], k) => x * right[k] + y * up[k] + z * front[k];

function wave(guides, seed, strength, style) {
  const last = guides.length - 1;
  const tip = guides[last];
  const outward = unit(sub(guides[last >> 1], [0, 1.6, -1.3]));
  const across = unit(cross(sub(tip, guides[0]), outward));
  const turn = sin(seed * 0.047);
  const [, y, z] = tip;
  const forelock = guides[0][1] > 7 && z > 2;
  const bang = forelock && style === "crop";
  const parted = forelock && style === "knot";

  return guides.map((guide, j) => {
    const t = j / last;
    const arch = sin(PI * t);
    const sweep = t * PI * (1.88 + 0.3 * turn) + 0.78 * turn;
    const curl = t * t;
    if (parted) {
      const fan = -(0.88 + 0.64 * turn) * arch + (2.53 + 1.74 * turn) * curl;
      const fall = y > 3 ? 2.7 + 1.3 * turn : 0.9;
      const lift = arch * (1.08 + 0.6 * turn) - fall * curl - 1.5 * sin(PI * curl);
      return [guide[0] + fan, guide[1] + lift, guide[2] + 2.35 * arch + 1.13 * curl];
    }
    if (bang) {
      const fall = y > 3 ? 1.45 + 1.65 * turn : 0.9;
      return [
        guide[0] + 1.65 * sin(sweep) * arch + 1.2 * turn * curl,
        guide[1] + arch * (0.5 + 0.8 * turn) - fall * curl,
        guide[2] + 1.45 * arch + 0.99 * curl,
      ];
    }
    const s = arch * 1.2 * sin(sweep) + curl * (1.18 * turn - 0.2);
    const lift = arch * (1.13 + 0.82 * cos(sweep)) + curl * (0.95 + 0.53 * turn);
    return add(add(guide, across, s * strength), outward, lift * strength);
  });
}

function sweepLock(p, normals, fibers, start, sides, path, widths) {
  let side, flow = [0, 0, 1];
  for (let j = 0; j < path.length; j++) {
    const center = path[j];
    const tangent = sub(path[j + 1] ?? center, path[j - 1] ?? center);
    if (Math.hypot(...tangent) > 1e-8) flow = unit(tangent);
    const fallback = Math.abs(flow[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
    side ??= fallback;
    const perp = add(side, flow, -dot(flow, side));
    side = unit(Math.hypot(...perp) < 1e-4 ? cross(flow, fallback) : perp);
    const axis = cross(flow, side);
    for (let k = 0; k < sides; k++) {
      const a = (k * 2 * PI) / sides;
      const radial = side.map((x, i) => cos(a) * x + 0.79 * sin(a) * axis[i]);
      const n = unit(side.map((x, i) => cos(a) * x + (sin(a) * axis[i]) / 0.79));
      const vertex = add(center, radial, widths[j]);
      const index = start + j * sides + k;
      for (let i = 0; i < 3; i++) {
        p[3 * index + i] = (world(vertex, i) + origin[i]) * 0.01;
        normals[3 * index + i] = world(n, i);
        fibers[4 * index + i] = Math.round(world(flow, i) * 127);
      }
    }
  }
}

function interpolate(knots, t) {
  const work = knots.slice();
  for (let n = work.length - 1; n > 0; n--)
    for (let i = 0; i < n; i++) work[i] = add(work[i], sub(work[i + 1], work[i]), t);
  return work[0];
}

function closedLock(p, indices, offset, start, count) {
  const faces = indices.subarray(offset, offset + 6 * (count - 2));
  if (faces.length !== 6 * (count - 2) || faces.some((i) => i < start || i >= start + count)) return;
  const neighbors = Array.from({ length: count }, () => []);
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i] - start,
      b = faces[i + (i % 3 === 2 ? -2 : 1)] - start;
    neighbors[a].push(b);
    neighbors[b].push(a);
  }
  let layer = [0];
  const seen = new Set(layer),
    knots = [];
  while (layer.length) {
    const next = [];
    let center = [0, 0, 0];
    for (const i of layer) {
      center = add(center, head(p, 3 * (start + i)), 1 / layer.length);
      for (const j of neighbors[i]) {
        if (seen.has(j)) continue;
        seen.add(j);
        next.push(j);
      }
    }
    knots.push(center);
    layer = next;
  }
  if (knots.length < 4 || seen.size !== count) return;
  const tip = knots.at(-1);
  const wisp = count === 56 && Math.abs(tip[0]) > 12;
  const sides = count === 56 && !wisp ? 7 : 4;
  const last = start + count - sides;
  let cursor = 0;
  for (let j = start; j < last; j += sides) {
    for (let k = 0; k < sides; k++) {
      const a = j + k,
        b = j + ((k + 1) % sides);
      faces.set([a, b, a + sides, b, b + sides, a + sides], cursor);
      cursor += 6;
    }
  }
  for (let k = 1; k < sides - 1; k++) {
    faces.set([start, start + k + 1, start + k, last, last + k, last + k + 1], cursor);
    cursor += 6;
  }
  const path = [],
    widths = [];
  const middle = knots[Math.floor(knots.length / 2)];
  const peak = Math.hypot(...sub(knots.at(-1), knots[0]));
  const wispy = middle[1] > 12 || Math.abs(middle[0]) > 10;
  const radius = wisp
    ? 0.57 + 0.37 * sin(start * 0.67)
    : wispy
      ? 0.64
      : Math.min(2.38, 0.72 + 0.112 * peak);
  const turn = sin(start * 0.047);
  if (wisp) {
    const side = Math.sign(tip[0]);
    const [, y, z] = knots[0];
    const curl = sin(start * 0.031);
    knots.splice(
      1,
      knots.length - 1,
      [10 * side, y + turn * 1.7, z + 1],
      [side * (12 + turn), y - 5 * turn, 3],
      [10 * side, y - 2 * curl, -1],
      [side * (12.65 + turn * 1.2), y - 5 + 2 * curl, -4],
      [side * (11.75 + turn), y - 2 + 4 * curl, -4 - turn * 2.8],
    );
  }
  for (let j = 0; j < count / sides; j++) {
    const t = j / (count / sides - 1);
    path.push(interpolate(knots, t));
    widths.push(0.036 + radius * Math.sin(0.31 + t * (PI - 0.31)) ** 0.74);
  }
  return { path, widths, sides, wisp };
}

const covered = new Set([
  "straw",
  "helm",
  "crest",
  "scarf",
  "cap",
  "brim",
  "wings",
  "headband",
  "laurel",
  "diadem",
  "crown",
  "veil",
  "serpents",
  "spectacles",
  "hood",
]);

export function sculptLocks(p, normals, fibers, indices, appearance) {
  if (!fibers || appearance?.details?.some((d) => covered.has(d))) return;
  const spans = new Int32Array(fibers.length / 4);
  const first = new Int32Array(spans.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    if (fibers[a * 4 + 3] <= 30) continue;
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c);
    if (!spans[lo]) first[lo] = i;
    spans[lo]++;
    spans[hi]--;
  }
  for (let i = 0, start = 0, open = 0; i < spans.length; i++) {
    open += spans[i];
    if (open) continue;
    const count = i + 1 - start,
      offset = first[start];
    const at = start;
    start = i + 1;
    if (count < 20 || fibers[at * 4 + 3] <= 30) continue;
    let hair = true;
    for (let j = at; j < start; j++) if (fibers[j * 4 + 3] <= 30) hair = false;
    if (!hair) continue;
    const sides = indices[offset + 2] - at;
    if (sides === 2 && (count === 56 || count === 24)) {
      const lock = closedLock(p, indices, offset, at, count);
      if (lock)
        sweepLock(
          p,
          normals,
          fibers,
          at,
          lock.sides,
          wave(lock.path, at, lock.wisp ? 0.56 : count === 56 ? 0.67 : 0.76),
          lock.widths,
        );
      continue;
    }
    const rings = count / sides;
    if (sides < 4 || sides > 6 || !Number.isInteger(rings) || rings < 7) continue;
    const path = [],
      widths = [];
    for (let j = 0; j < rings; j++) {
      const ring = Array.from({ length: sides }, (_, k) => head(p, 3 * (at + j * sides + k)));
      const center = ring.reduce((a, b) => add(a, b, 1 / sides), [0, 0, 0]);
      path.push(center);
      const radius = ring.reduce((s, v) => s + Math.hypot(...sub(v, center)), 0) / sides;
      widths.push(radius * (1.17 - 0.65 * (j / (rings - 1)) ** 4));
    }
    const amount = appearance?.hair === "crop" ? 0.79 : appearance?.hair === "knot" ? 1.1 : 0.53;
    const smooth = path.map((v, i) =>
      i && i < rings - 1 ? add(v, sub(add(path[i - 1], path[i + 1]), add(v, v)), 0.22) : v,
    );
    sweepLock(p, normals, fibers, at, sides, wave(smooth, at, amount, appearance?.hair), widths);
  }
}
