import { panels } from "./fiber-paths.mjs";
import { panelEnds } from "./portrait-ink.mjs";

const origin = [-7.90465064, 163.98259427, 0.22925112];
const right = [0.85208807, 0.03199454, -0.52241964];
const up = [-0.09994666, 0.98970905, -0.10240441];
const forward = [0.51376706, 0.13947167, 0.84651702];
export const headFrame = { origin, right, up, forward };
const { PI, sin, cos, exp, floor, hypot, max, min, abs, atan2 } = Math;

const turns = 96, step = 0.4, floorY = -26, levels = 90;
const across = 72, rows = [-1, -1, -0.85, -0.66, -0.52, -0.38, -0.16, -0.02, 0.12, 0.34, 0.48, 0.62, 0.82, 1, 1];
const creases = [4, 7, 10];
const axisZ = -0.8, cloth = 0.24, hidden = 0.45;

const smooth = (a, b, v) => {
  const t = max(0, min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const spot = (v) => exp(-v * v);
const wrapped = (a) => atan2(sin(a), cos(a));

export const wraps = {
  blindfold: {
    cover: 0.8,
    glasses: true,
    span: ({ eye, brow, tip }) => ({ top: max(eye + 1.65, min(eye + 2.15, brow - 0.1)), bottom: eye - 1.85, dip: max(tip + 0.75, eye - 2.45), side: [eye + 0.75, 1.45], back: [eye + 0.5, 0.95] }),
    drop: [7.5, 6.2],
    phase: 0.4,
  },
  "mouth-wrap": {
    cover: 0.45,
    span: ({ base, seam, foot }) => {
      const top = min(seam + 2.5, base), bottom = max(seam - 2, foot + 1.1);
      return { top, bottom, dip: bottom, side: [seam + 0.35, 1.5], back: [seam + 1.1, 0.95] };
    },
    drop: [5.4, 6.6],
    phase: 2.1,
  },
};

function toHead(points, i, out) {
  const a = points[3 * i] * 100 - origin[0], b = points[3 * i + 1] * 100 - origin[1], c = points[3 * i + 2] * 100 - origin[2];
  out[0] = right[0] * a + right[1] * b + right[2] * c;
  out[1] = up[0] * a + up[1] * b + up[2] * c;
  out[2] = forward[0] * a + forward[1] * b + forward[2] * c;
  return out;
}

function toModel(x, y, z, points, i) {
  for (let k = 0; k < 3; k++) points[3 * i + k] = 0.01 * (origin[k] + right[k] * x + up[k] * y + forward[k] * z);
}

function field() {
  return new Float32Array(turns * levels);
}

const corner = [0, 0, 0];
function cover(grid, points, triangles, low = -Infinity, high = Infinity) {
  const u = [0, 0, 0], v = [0, 0, 0], r = [0, 0, 0];
  const level = (i) => (up[0] * (100 * points[3 * i] - origin[0]) + up[1] * (100 * points[3 * i + 1] - origin[1]) + up[2] * (100 * points[3 * i + 2] - origin[2]) - floorY) / step;
  for (let t = 0; t < triangles.length; t += 3) {
    for (let k = 0; k < 3; k++) v[k] = level(triangles[t + k]);
    const bottom = min(v[0], v[1], v[2]), top = max(v[0], v[1], v[2]);
    if (top < low || bottom > high) continue;
    for (let k = 0; k < 3; k++) {
      toHead(points, triangles[t + k], corner);
      const x = corner[0], z = corner[2] - axisZ;
      u[k] = (atan2(x, z) * turns) / (2 * PI);
      r[k] = Math.sqrt(x * x + z * z);
    }
    for (let k = 1; k < 3; k++) u[k] -= turns * Math.round((u[k] - u[0]) / turns);
    const from = Math.ceil(min(u[0], u[1], u[2])), to = floor(max(u[0], u[1], u[2]));
    if (to - from > turns / 4) continue;
    const area = (u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0]);
    if (abs(area) < 1e-6) continue;
    const last = min(levels - 1, floor(top), high);
    for (let j = max(0, Math.ceil(bottom), low); j <= last; j++)
      for (let i = from; i <= to; i++) {
        const b = ((i - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (j - v[0])) / area;
        const c = ((u[1] - u[0]) * (j - v[0]) - (i - u[0]) * (v[1] - v[0])) / area;
        if (b < -0.02 || c < -0.02 || b + c > 1.02) continue;
        const cell = j * turns + ((i % turns) + turns) % turns;
        grid[cell] = max(grid[cell], r[0] + b * (r[1] - r[0]) + c * (r[2] - r[0]));
      }
  }
  return grid;
}

function sample(grid, theta, y) {
  const u = (((theta * turns) / (2 * PI)) % turns + turns) % turns, v = max(0, min(levels - 1.001, (y - floorY) / step));
  const i = floor(u) % turns, j = floor(v), s = u - floor(u), t = v - j, n = (i + 1) % turns;
  const [a, b, c, d] = [grid[j * turns + i], grid[j * turns + n], grid[(j + 1) * turns + i], grid[(j + 1) * turns + n]];
  if (!a || !b || !c || !d) return max(a, b, c, d);
  return (a + s * (b - a)) * (1 - t) + (c + s * (d - c)) * t;
}

const columns = Array.from({ length: across }, (_, j) => {
  const a = (2 * PI * j) / across;
  return wrapped(a - 0.36 * sin(a));
});

const spread = columns.map((theta) => Float32Array.from({ length: turns }, (_, k) => cos(theta - (2 * PI * k) / turns)));

function columnAt(theta) {
  let a = theta;
  for (let k = 0; k < 6; k++) a -= (a - 0.36 * sin(a) - theta) / (1 - 0.36 * cos(a));
  return ((a / (2 * PI)) * across + across) % across;
}

export function wearer({ positions, indices, fibers, joints, names }) {
  const at = (i) => toHead(positions, i, [0, 0, 0]);
  if (!fibers || !joints || positions.length <= 3 * panelEnds.lids) return null;
  const [tip, seam, foot] = [665, 2504, 0].map(at);
  const eyes = [2850, 3450].map(at).filter(([, , z]) => z > 4.5);
  if (!eyes.length || tip[2] < 8 || seam[1] > tip[1] || foot[1] > seam[1]) return null;
  const count = positions.length / 3;
  let brow = Infinity;
  for (const start of [3303, 3906]) for (let i = start; i < start + 81; i++) brow = min(brow, at(i)[1]);
  const head = new Uint8Array(names.length);
  names.forEach((name, i) => (head[i] = name === "Head"));
  const kind = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const onHead = head[joints[4 * i]], fibre = fibers[4 * i + 3];
    if (i < panelEnds.skin) kind[i] = i >= 1922 && abs(at(i)[0]) > 5 ? 2 : 1;
    else if (i < panelEnds.lids) kind[i] = 0;
    else if (fibre > 0) kind[i] = onHead ? 3 : 4;
    else if (fibre < 0 && !onHead) kind[i] = 5;
  }
  const spans = panels({ indices, fibers, positions });
  for (const { start, size, stride, rings } of spans) {
    if (start < panelEnds.lids) continue;
    if (size === 389) kind.fill(6, start, start + size);
    if (rings === 12 && stride === 6 && head[joints[4 * start]]) kind.fill(3, start, start + size);
  }
  const surface = [[], []];
  for (let t = 0; t < indices.length; t += 3) if (kind[indices[t]] === 1 || kind[indices[t]] === 6)
    surface[kind[indices[t]] === 1 ? 0 : 1].push(indices[t], indices[t + 1], indices[t + 2]);
  const scalp = cover(field(), positions, surface[0]), neck = cover(field(), positions, surface[1]);
  const clear = (i) => {
    const [x, y, z] = at(i), theta = atan2(x, z - axisZ);
    return hypot(x, z - axisZ) - max(sample(scalp, theta, y), sample(neck, theta, y));
  };
  const anchors = [];
  for (const { start, size, stride, rings } of spans) {
    if (start < panelEnds.lids || (kind[start] !== 3 && kind[start] !== 4)) continue;
    const ids = Array.from({ length: size }, (_, k) => start + k);
    const swings = ids.some((i) => kind[i] === 4);
    if (!swings && ids.some((i) => clear(i) < 2)) continue;
    kind.fill(4, start, start + size);
    if (rings) anchors.push(...(swings ? ids.slice(0, stride) : ids).map(at));
  }
  const groups = [[], [], [], [], [], [], []];
  for (let t = 0; t < indices.length; t += 3) groups[kind[indices[t]]].push(indices[t], indices[t + 1], indices[t + 2]);
  let base = tip[1] - 0.7;
  const lip = sample(scalp, 0, seam[1] + 1);
  while (base > seam[1] + 1.4 && sample(scalp, 0, base) > lip + 0.45) base -= 0.1;
  const hair = cover(field(), positions, groups[3]);
  const tail = cover(field(), positions, groups[4]);
  const drape = [groups[5], groups[6]].reduce((grid, group) => cover(grid, positions, group), field());
  const strands = [], polar = [], where = new Int32Array(count).fill(-1);
  for (let i = panelEnds.lids; i < count; i++) {
    if (kind[i] !== 3) continue;
    const [x, y, z] = at(i);
    where[i] = strands.length;
    strands.push(i);
    polar.push(atan2(x, z - axisZ), y, hypot(x, z - axisZ));
  }
  const locks = [], room = Float32Array.from(strands, clear);
  for (const { start, size, stride, rings, material } of spans) {
    if (material <= 0 && kind[start] !== 3) continue;
    let low = Infinity, high = -Infinity;
    for (let i = start; i < start + size; i++) {
      const [, y] = at(i);
      low = min(low, y);
      high = max(high, y);
    }
    if (where[start] >= 0) locks.push({ from: where[start], to: where[start] + size, low, high, beard: material < 2 && rings === 12 && stride === 6 });
  }
  const links = new Set();
  for (let t = 0; t < groups[3].length; t++) {
    const a = where[groups[3][t]], b = where[groups[3][t % 3 === 2 ? t - 2 : t + 1]];
    if (a < b) links.add(a * strands.length + b);
  }
  const edges = Uint16Array.from([...links].flatMap((key) => [floor(key / strands.length), key % strands.length]));
  return {
    marks: { eye: eyes.reduce((sum, [, y]) => sum + y, 0) / eyes.length, brow, base, tip: tip[1], seam: seam[1], foot: foot[1] },
    skin: Uint16Array.from(groups[1]), scalp, ears: Uint8Array.from(kind.subarray(0, panelEnds.lids), (k) => k === 2),
    neck, hair, tail, drape, strands: Uint16Array.from(strands), edges, locks, room, anchors, where, hairs: groups[3], polar: Float32Array.from(polar), positions,
  };
}

function path(spec, marks) {
  const { top, bottom, dip, side, back } = spec.span(marks);
  const centre = (top + bottom) / 2, half = (top - bottom) / 2;
  return (theta) => {
    const turn = abs(theta), a = smooth(0.45, 1.6, turn), b = smooth(1.6, 2.9, turn);
    const mix = (from, k) => { const v = from + a * (side[k] - from); return v + b * (back[k] - v); };
    return { centre: mix(centre, 0), half: mix(half, 1), dip: (bottom - dip) * spot(theta / 0.26) };
  };
}

const heightAt = ({ centre, half, dip }, f) => centre + f * half - dip * max(0, -f);

function hull(row) {
  const reach = new Float32Array(turns), out = new Float32Array(across);
  for (let k = 0; k < turns; k++) {
    for (let j = 0; j < across; j++) reach[k] = max(reach[k], row[j] * spread[j][k]);
  }
  for (let j = 0; j < across; j++) {
    let near = Infinity;
    for (let k = 0; k < turns; k++) {
      const c = spread[j][k];
      if (c > 0.2) near = min(near, reach[k] / c);
    }
    out[j] = near;
  }
  return out;
}

function relax(grid, passes, sideways, upright) {
  const n = rows.length;
  for (; passes; passes--) {
    const last = grid.slice();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < across; j++) {
        const k = i * across + j, l = i * across + ((j + across - 1) % across), r = i * across + ((j + 1) % across);
        const d = max(0, i - 1) * across + j, u = min(n - 1, i + 1) * across + j;
        grid[k] = last[k] + 0.25 * sideways * (last[l] + last[r] - 2 * last[k]) + 0.25 * upright * (last[d] + last[u] - 2 * last[k]);
      }
  }
}

function knotTurn(head, y) {
  let best = PI, least = Infinity;
  for (let k = -5; k <= 5; k++) {
    const theta = PI + k * 0.14;
    let crowd = abs(k) * 0.35;
    for (let v = -5; v <= 1; v++) for (let w = -1; w <= 1; w++)
      if (sample(head.tail, theta + 0.13 * w, y + v) > 0) crowd += 1;
    if (crowd < least - 1e-6) [best, least] = [theta, crowd];
  }
  return wrapped(best);
}

function pleat(theta, i, phase) {
  const back = smooth(0.7, 2.6, abs(theta));
  let depth = 0;
  creases.forEach((row, k) => {
    const wave = 0.5 + 0.5 * sin((1.3 + 0.4 * k) * theta + 2.2 * k + phase);
    depth = max(depth, (0.2 + 0.8 * max(back, wave)) * [1, 0.3, 0][min(2, abs(i - row))]);
  });
  return 0.4 - depth;
}

export function tie(head, name) {
  const spec = wraps[name], line = path(spec, head.marks);
  const lines = columns.map(line), n = rows.length, size = n * across;
  const heights = new Float32Array(size), folds = new Float32Array(size);
  rows.forEach((f, i) => columns.forEach((theta, j) => {
    const wave = 0.07 * sin(3 * theta + spec.phase) + 0.04 * sin(7 * theta);
    const drift = 0.16 * sin(1.5 * theta + spec.phase + f) + 0.05 * sin(4 * theta - spec.phase);
    heights[i * across + j] = heightAt(lines[j], f + drift * (1 - f * f)) + wave * abs(f);
    folds[i * across + j] = pleat(theta, i, spec.phase);
  }));
  const low = max(0, floor((min(...heights) - 1 - floorY) / step)), high = min(levels - 1, Math.ceil((max(...heights) + 1 - floorY) / step));
  const radius = new Float32Array(size), base = new Float32Array(size), skin = field();
  const turn = knotTurn(head, line(PI).centre);

  const points = [], normals = [], colors = [], lanes = [], faces = [], paths = [];
  const light = [0.79, 0.7, 0.55], trim = [0.52, 0.36, 0.2];
  function paint(shade, edge, hem, valley) {
    colors.push(...light.map((c, k) => shade * (c + edge * (trim[k] - c))));
    lanes.push(min(127, 10 * hem), max(-127, min(127, 127 * valley)), 110, 2);
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < across; j++) {
      const f = rows[i], fold = folds[i * across + j];
      points.push(0, 0, 0);
      normals.push(0, 0, 1);
      paint(1 + 0.12 * fold, i < 1 || i > n - 2 ? 0.55 : 0, 4, -0.75 * fold);
      if (i === n - 1) continue;
      const a = i * across + j, b = i * across + ((j + 1) % across);
      faces.push(a, b, a + across, b, b + across, a + across);
    }

  function measure(face) {
    skin.set(head.neck);
    cover(skin, face, head.skin, low, high);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < across; j++) base[i * across + j] = sample(skin, columns[j], heights[i * across + j]) || 5;
      const row = base.subarray(i * across, (i + 1) * across), tight = hull(row);
      for (let j = 0; j < across; j++) {
        const k = i * across + j, theta = columns[j];
        const taut = row[j] + 0.6 * (tight[j] - row[j]) + cloth;
        const loose = max(0, sample(lying, theta, heights[k]) - taut);
        const room = 0.12 + 3.1 * smooth(0.95, 2.1, abs(theta));
        radius[k] = taut + room * (1 - exp(-loose / room));
      }
    }
    for (let j = 0; j < across; j++) {
      const column = rows.map((_, i) => radius[i * across + j]);
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++)
        radius[i * across + j] = max(radius[i * across + j], column[k] - 0.4 * abs(heights[k * across + j] - heights[i * across + j]));
    }
    relax(radius, 3, 0.9, 0.7);
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < size; k++) radius[k] = max(radius[k], base[k] + cloth);
      relax(radius, 1, 0.8, 0.6);
    }
    for (let k = 0; k < size; k++) radius[k] = max(radius[k], base[k] + 0.6 * cloth);
  }

  function lay(points, normals) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < across; j++) {
        const k = i * across + j, theta = columns[j], tuck = i === 0 || i === n - 1;
        const r = tuck ? max(base[k] - 0.05, radius[k] - 0.6) : radius[k] + 0.24 * (folds[k] + 0.6) * (1 - rows[i] ** 8);
        toModel(r * sin(theta), heights[k] + (tuck ? -0.08 * rows[i] : 0), axisZ + r * cos(theta), points, k);
      }
    facing(points, normals, n, across, 0, true);
  }

  const locate = (theta, y) => {
    const j = columnAt(theta), l = floor(j) % across, s = j - floor(j), m = (l + 1) % across;
    const span = line(theta), f = max(-1, min(1, (y - span.centre) / span.half));
    let i = 1;
    while (i < n - 3 && rows[i + 1] < f) i++;
    const t = (f - rows[i]) / (rows[i + 1] - rows[i]);
    return [i * across + l, i * across + m, s, t];
  };
  const reach = (a, b, s, t) => {
    const near = radius[a] + s * (radius[b] - radius[a]), c = a + across, d = b + across;
    return near + t * (radius[c] + s * (radius[d] - radius[c]) - near);
  };
  const place = (theta, y) => reach(...locate(theta, y));

  function gap(theta, y, span = line(theta)) {
    const upper = heightAt(span, 1), lower = heightAt(span, -1);
    return max(y - upper, lower - y);
  }

  const count = head.strands.length, bound = new Uint8Array(count), ends = new Float32Array(count).fill(-Infinity);
  const raised = Float32Array.from({ length: count }, (_, i) => head.polar[3 * i + 1]), loose = new Float32Array(count), beard = new Uint8Array(count);
  const spans = Array.from({ length: count }, (_, i) => line(head.polar[3 * i]));
  for (let k = 0; k < head.edges.length; k += 2) {
    const [a, b] = head.edges.subarray(k, k + 2);
    const y = head.polar[3 * a + 1], over = head.polar[3 * b + 1], span = spans[a];
    if (min(y, over) < span.centre + span.half + 0.3 && max(y, over) > span.centre - span.half - 0.3) bound[a] = bound[b] = 1;
  }
  const jaw = line(0).centre < head.marks.tip;
  const tied = head.anchors.filter(([x, y, z]) => y > heightAt(line(atan2(x, z - axisZ)), -1) + 0.4).map(([x, y, z]) => [atan2(x, z - axisZ), y, hypot(x, z - axisZ)]);
  const nearest = (i) => {
    const theta = head.polar[3 * i], y = head.polar[3 * i + 1], r = head.polar[3 * i + 2];
    return Math.sqrt(tied.reduce((least, [a, b, c]) => min(least, (y - b) ** 2 + r * r + c * c - 2 * r * c * cos(theta - a)), Infinity));
  };
  const long = head.locks.map((lock) => {
    let space = Infinity, under = 0, over = 0;
    if (lock.beard) return 0;
    for (let i = lock.from; i < lock.to; i++) {
      const span = spans[i];
      under = max(under, heightAt(span, -1) - lock.low);
      over = max(over, lock.high - heightAt(span, 1));
      if (gap(0, head.polar[3 * i + 1], span) < 1) space = min(space, head.room[i]);
    }
    return over > 0 && under > 5.5 && space < Infinity ? space : 0;
  });
  const hanging = long.filter((space) => space > 0), airy = hanging.reduce((sum, space) => sum + space, 0) > 3 * hanging.length;
  head.locks.forEach((lock, k) => {
    const falls = airy && long[k] > 1.2;
    for (let i = lock.from; i < lock.to; i++) {
      const span = spans[i], low = heightAt(span, -1);
      ends[i] = lock.low;
      loose[i] = falls ? 1 : tied.length ? smooth(6, 3.5, nearest(i)) : 0;
      beard[i] = lock.beard ? 1 : 0;
      const short = !lock.beard && lock.low > low - 1.3, late = lock.high < heightAt(span, 1) + 2.2 && (!lock.beard || raised[i] > span.centre);
      if (short || late) bound[i] = short && late ? 4 : short ? 2 : 3;
      const lift = low + 1.6 - lock.high;
      if (jaw && lock.beard && lift > 0 && lift < 4.2) raised[i] += lift * ((raised[i] - lock.low) / (lock.high - lock.low)) ** 1.3;
    }
  });
  const lying = loose.some((v) => v >= 0.5) ? cover(field(), head.positions, head.hairs.filter((_, t) => loose[head.where[head.hairs[t - (t % 3)]]] < 0.5)) : head.hair;

  function lean(theta, y, slope, hold = 0, end = Infinity, span = line(theta)) {
    const d = gap(theta, y, span);
    const hang = y < span.centre ? smooth(5, 12, span.centre - span.half - end) : 0;
    if (d > 24) return [Infinity, Infinity];
    if (hold > 3 || (hold > 1 && (y < span.centre) === (hold === 2))) return [-0.6, -Infinity];
    const past = max(0, d - 0.35);
    const free = hold ? 0.12 * past + slope * max(0, past - 3) : slope * past, droop = 0.1 * past + 0.012 * past * past + 0.5 * max(0, past - 7);
    return [-0.28 - (hidden - 0.28) * smooth(0, -0.6, d) + free + hang * (droop - free), d > 0 ? d - 0.28 : -Infinity];
  }

  function limit(theta, y, slope) {
    const [offset, most] = lean(theta, y, slope), edge = place(theta, y);
    return max(edge + offset, min(sample(head.scalp, theta, y) + 0.35, edge + most));
  }

  const grip = Array.from(bound, (hold, i) => {
    const theta = head.polar[3 * i], y = raised[i];
    const bare = max(sample(head.scalp, theta, y), sample(head.neck, theta, y)), d = gap(theta, y, spans[i]);
    if (d > 24) return null;
    if (loose[i] === 1) return d < 3 ? [...locate(theta, y), Infinity, 0, 0, 0.3 - 0.5 * max(0, d)] : null;
    const [offset, most] = lean(theta, y, 1.25, hold, ends[i], spans[i]);
    const below = jaw && beard[i] && d > -0.9 && d < 3 && y < spans[i].centre, least = below && d > 0 ? bare + 0.6 * smooth(-0.3, 0.6, d) * smooth(3, 1.5, d) : 0;
    const over = below ? 0.43 * smooth(-0.1, 0.5, d) - 0.25 - 1.2 * max(0, d - 0.9) : -Infinity;
    return offset < Infinity ? [...locate(theta, y), offset, most, sample(head.scalp, theta, y) + 0.35 + 0.35 * smooth(1.6, 2.2, abs(wrapped(theta))), over, least] : null;
  });
  function hold(i, r) {
    if (!grip[i]) return r;
    const [a, b, s, t, offset, most, bare, over, least] = grip[i], edge = reach(a, b, s, t);
    if (offset === Infinity) return max(r, edge + over);
    const limit = max(edge + offset, min(bare, edge + most));
    const held = r > limit - 0.2 ? limit - 0.2 * exp(-max(0, r - limit + 0.2) / 1.5) : r;
    return max(held + loose[i] * (r - held), least, edge + over);
  }

  const ceiling = max(...heights) + 2, bottom = min(...heights) - 2;
  function pressFace(face) {
    const p = [0, 0, 0];
    for (let i = 0; i < panelEnds.lids; i++) {
      const [x, y, z] = toHead(face, i, p);
      if (y > ceiling || y < bottom) continue;
      const theta = atan2(x, z - axisZ), d = gap(theta, y);
      if (d > (head.ears[i] ? 2 : 0)) continue;
      const r = hypot(x, z - axisZ), depth = i >= panelEnds.skin ? spec.cover : 0.12;
      const most = place(theta, y) - depth + (d > 0 ? 2.2 * d : 0);
      if (r > most) toModel((x * most) / r, y, axisZ + ((z - axisZ) * most) / r, face, i);
    }
  }

  const rest = head.positions.subarray(0, 3 * panelEnds.lids);
  measure(rest);
  finishKnot();
  const position = Float32Array.from(points), normal = Float32Array.from(normals);
  lay(position, normal);
  outline();
  return {
    name, glasses: !!spec.glasses, position, normal, rest: position.slice(),
    color: Float32Array.from(colors), lanes: Int8Array.from(lanes), indices: Uint16Array.from(faces), paths,
    band: size,
    hold, raised,
    fit(face) {
      measure(face);
      lay(position, normal);
    },
    press: pressFace,
  };

  function finishKnot() {
    const span = line(turn), y = span.centre, r = place(turn, y);
    const out = [sin(turn), 0, cos(turn)], side = [cos(turn), 0, -sin(turn)];
    const put = (a, b, c) => [out[0] * a + side[0] * b, y + c, axisZ + out[2] * a + side[2] * b];
    function patch(grid, closed, shade, hem) {
      const start = points.length / 3, w = grid[0].length;
      grid.forEach((row, i) => row.forEach(([x, h, z], j) => {
        points.push(0, 0, 0);
        toModel(x, h, z, points, points.length / 3 - 1);
        normals.push(0, 0, 1);
        const { tone, edge = 0, valley = 0 } = shade(i, j);
        paint(tone, edge, hem(i, j), valley);
        if (i === grid.length - 1 || (!closed && j === w - 1)) return;
        const a = start + i * w + j, b = start + i * w + ((j + 1) % w);
        faces.push(a, b, a + w, b, b + w, a + w);
      }));
      facing(points, normals, grid.length, w, start, closed);
      return start;
    }
    const ball = Array.from({ length: 9 }, (_, i) => {
      const a = PI * (0.03 + (0.94 * i) / 8);
      return Array.from({ length: 14 }, (_, j) => {
        const b = (2 * PI * j) / 14, crease = 1 + 0.09 * cos(3 * b + 1.4 * a);
        return put(r + 0.45 + 0.85 * sin(a) * cos(b) * crease, 1.15 * sin(a) * sin(b) * crease * (1 + 0.25 * cos(a)), -1.35 * cos(a));
      });
    });
    const knob = patch(ball, true, (i, j) => ({ tone: 1 + 0.06 * cos((6 * PI * j) / 14 + 1.4 * i), valley: 0.35 * cos((6 * PI * j) / 14 + PI) }), () => 4);
    paths.push({ id: name + "-knot-fold", points: Array.from({ length: 7 }, (_, i) => knob + (i + 1) * 14 + 1), width: 1.3, opacity: 0.6 });
    spec.drop.forEach((length, which) => {
      const lean = which ? 1 : -1, count = 13;
      let reach = r + 0.55;
      const spine = Array.from({ length: count }, (_, i) => {
        const t = i / (count - 1), h = -0.35 - length * t;
        const shift = lean * (0.35 + 1.5 * t ** 0.8 + 0.25 * sin(5 * t + which));
        const theta = turn + shift / reach, level = y + h;
        const free = sample(lying, theta, level), press = limit(theta, level, 1.2);
        const under = max(min(free, press + 0.2), sample(head.drape, theta, level), sample(skin, theta, level));
        reach = max(reach - 0.5 * (length / count), under + 0.4);
        return [reach, shift, h];
      });
      for (let pass = 0; pass < 3; pass++)
        for (let i = 1; i < count - 1; i++) spine[i][0] = max(spine[i][0], (spine[i - 1][0] + spine[i + 1][0]) / 2);
      const strip = spine.map(([a, b, c], i) => {
        const t = i / (count - 1), w = 0.42 + 0.62 * smooth(0, 0.45, t);
        return [-1, -0.5, 0, 0.5, 1].map((v) =>
          put(a + 0.16 * cos(PI * v + 3 * t) + 0.12 * lean * v, b + w * v, c + (i === count - 1 ? 0.55 * v * lean : 0.15 * v * lean)));
      });
      const start = patch(strip, false, (i, j) => ({ tone: 0.97 + 0.06 * cos(PI * (j - 2) / 2), edge: i === count - 1 ? 0.55 : 0, valley: 0.25 * cos(PI * j) }),
        () => 4);
      const rim = [
        ...Array.from({ length: count }, (_, i) => start + 5 * i),
        ...[1, 2, 3].map((j) => start + 5 * (count - 1) + j),
        ...Array.from({ length: count }, (_, i) => start + 5 * (count - 1 - i) + 4),
      ];
      paths.push({ id: `${name}-tail-${which}`, points: rim, width: 1.7, opacity: 0.86, pressure: rim.map(() => 0.85) });
    });
  }

  function outline() {
    for (const i of [1, n - 2]) {
      const loop = Array.from({ length: across + 1 }, (_, j) => i * across + (j % across));
      paths.push({ id: `${name}-edge-${i}`, points: loop, width: 1.8, opacity: 0.86, pressure: loop.map((_, j) => 0.8 + 0.2 * sin(0.7 * j)) });
    }
    [[0, 14, 15], [1, 40, 17], [2, 4, 13], [2, 54, 13], [0, -26, 14], [1, -12, 10]].forEach(([row, from, length], k) => {
      const crease = Array.from({ length }, (_, j) => creases[row] * across + ((from + j + across) % across));
      paths.push({ id: `${name}-fold-${k}`, points: crease, width: 1.6, opacity: 0.6 });
    });
  }
}

function facing(points, normals, n, w, start, closed) {
  for (let i = 0; i < n; i++)
    for (let j = 0; j < w; j++) {
      const at = (i, j) => 3 * (start + i * w + j);
      const l = at(i, closed ? (j + w - 1) % w : max(0, j - 1)), r = at(i, closed ? (j + 1) % w : min(w - 1, j + 1));
      const d = at(max(0, i - 1), j), u = at(min(n - 1, i + 1), j), k = at(i, j);
      const ax = points[r] - points[l], ay = points[r + 1] - points[l + 1], az = points[r + 2] - points[l + 2];
      const bx = points[u] - points[d], by = points[u + 1] - points[d + 1], bz = points[u + 2] - points[d + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, length = hypot(x, y, z) || 1;
      normals[k] = x / length;
      normals[k + 1] = y / length;
      normals[k + 2] = z / length;
    }
}

export function pressHair(head, pieces, points, first) {
  let moved = false;
  head.strands.forEach((i, n) => {
    const theta = head.polar[3 * n], start = head.polar[3 * n + 1], from = head.polar[3 * n + 2];
    let r = from, y = start;
    for (const piece of pieces) {
      r = piece.hold(n, r);
      y += piece.raised[n] - start;
    }
    const k = 3 * (i - first);
    let [a, b, c] = head.positions.subarray(3 * i, 3 * i + 3);
    if (r !== from || y !== start) {
      const x = r * sin(theta), z = axisZ + r * cos(theta);
      [a, b, c] = [0, 1, 2].map((q) => 0.01 * (origin[q] + right[q] * x + up[q] * y + forward[q] * z));
    }
    if (abs(points[k] - a) + abs(points[k + 1] - b) + abs(points[k + 2] - c) < 2e-5) return;
    points[k] = a;
    points[k + 1] = b;
    points[k + 2] = c;
    moved = true;
  });
  return moved;
}
