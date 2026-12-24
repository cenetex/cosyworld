import { headFrame } from "./head-wraps.mjs";
import { panelEnds } from "./portrait-ink.mjs";

const { PI, sin, cos, exp, floor, ceil, hypot, max, min, abs, atan2, acos, sqrt } = Math;
const TAU = 2 * PI;
const skull = [0, 1, -1.2], torso = [-5, 128, -2], axis = [-6.5, -1];
const brimReach = 15.5;

const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => scale(a, 1 / (hypot(...a) || 1));
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rgb = (hex) => [0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const range = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const outward = (theta, phi) => [sin(phi) * sin(theta), cos(phi), sin(phi) * cos(theta)];
const wrapped = (a) => atan2(sin(a), cos(a));

const { origin, right: across, up, forward } = headFrame;
export const headToWorld = (p) => [0, 1, 2].map((k) => origin[k] + across[k] * p[0] + up[k] * p[1] + forward[k] * p[2]);
export const worldToHead = (p) => { const q = sub(p, origin); return [dot(q, across), dot(q, up), dot(q, forward)]; };

const rows = 36, columns = 72;

function blur(field, passes, height = rows) {
  for (; passes; passes--) {
    const last = field.slice();
    for (let i = 0; i < height; i++) for (let j = 0; j < columns; j++) {
      const a = max(0, i - 1) * columns, b = i * columns, c = min(height - 1, i + 1) * columns;
      const l = (j + columns - 1) % columns, r = (j + 1) % columns;
      field[b + j] = (last[a + l] + last[a + r] + last[c + l] + last[c + r] + 2 * (last[a + j] + last[c + j] + last[b + l] + last[b + r]) + 4 * last[b + j]) / 16;
    }
  }
  return field;
}

function grow(field, passes, height = rows) {
  for (; passes; passes--) {
    const last = field.slice();
    for (let i = 0; i < height; i++) for (let j = 0; j < columns; j++) {
      const a = max(0, i - 1) * columns, b = i * columns, c = min(height - 1, i + 1) * columns;
      field[b + j] = max(last[b + j], last[a + j], last[c + j], last[b + (j + columns - 1) % columns], last[b + (j + 1) % columns]);
    }
  }
  return field;
}

function read(field, theta, row, height = rows) {
  const y = clamp(row, 0, height - 1.001), x = (theta / TAU + 0.5) * columns - 0.5;
  const i = floor(y), j = floor(x), v = y - i, u = x - j;
  const a = i * columns + ((j % columns) + columns) % columns, b = i * columns + (((j + 1) % columns) + columns) % columns;
  return mix(mix(field[a], field[b], u), mix(field[a + columns], field[b + columns], u), v);
}

const cellOf = (theta) => floor((theta / TAU + 0.5) * columns) % columns;

export class Shell {
  constructor(centre) {
    this.centre = centre;
    this.raw = new Float32Array(rows * columns);
  }
  put(x, y, z) {
    const a = x - this.centre[0], b = y - this.centre[1], c = z - this.centre[2], r = hypot(a, b, c);
    if (r < 1e-3) return;
    const cell = min(rows - 1, floor((acos(b / r) / PI) * rows)) * columns + cellOf(atan2(a, c));
    if (r > this.raw[cell]) this.raw[cell] = r;
  }
  copy() {
    const next = new Shell(this.centre);
    next.raw.set(this.raw);
    return next;
  }
  settle() {
    const known = this.raw.map((r) => r > 0), seen = [...this.raw].filter((r) => r > 0).sort((a, b) => a - b);
    const field = this.raw.map((r) => r || seen[seen.length >> 1] || 10);
    for (let k = 0; k < 40; k++) {
      const next = blur(field.slice(), 1);
      for (let i = 0; i < field.length; i++) if (!known[i]) field[i] = next[i];
    }
    this.field = field;
    this.lie = blur(field.slice(), 4);
    this.clear = blur(grow(field.slice(), 1), 2);
    this.cover = blur(grow(field.slice(), 2), 2);
    return this;
  }
  reach(theta, phi, field = this.lie) {
    return read(field, theta, (phi / PI) * rows - 0.5);
  }
  at(theta, phi, out = 0, field = this.lie) {
    return add(this.centre, outward(theta, phi), this.reach(theta, phi, field) + out);
  }
}

const floorY = 96, stride = 2, levels = 50;
class Column {
  constructor() {
    this.raw = new Float32Array(levels * columns);
  }
  put(x, y, z) {
    const level = floor((y - floorY) / stride);
    if (level < 0 || level >= levels) return;
    const a = x - axis[0], b = z - axis[1], cell = level * columns + cellOf(atan2(a, b)), r = hypot(a, b);
    if (r > this.raw[cell]) this.raw[cell] = r;
  }
  copy() {
    const next = new Column();
    next.raw.set(this.raw);
    return next;
  }
  settle() {
    this.cover = blur(grow(this.raw.slice(), 1, levels), 1, levels);
    for (let i = 0; i < this.cover.length; i++) this.cover[i] = max(this.cover[i], this.raw[i]);
    return this;
  }
  reach(theta, y) {
    return read(this.cover, theta, (y - floorY) / stride - 0.5, levels);
  }
}

function scatter(positions, triangles, visit, gap = 1.3) {
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (let t = 0; t < triangles.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      a[k] = 100 * positions[3 * triangles[t] + k];
      b[k] = 100 * positions[3 * triangles[t + 1] + k] - a[k];
      c[k] = 100 * positions[3 * triangles[t + 2] + k] - a[k];
    }
    const n = min(40, max(1, ceil(max(hypot(...b), hypot(...c), hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2])) / gap)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n;
      visit(a[0] + u * b[0] + v * c[0], a[1] + u * b[1] + v * c[1], a[2] + u * b[2] + v * c[2], triangles[t]);
    }
  }
}

const trunk = new Set(["Hips", "Spine", "Chest", "Neck"]);

export function gauge({ positions, indices, fibers, joints, names }) {
  const role = names.map((name) => name === "Head" ? 1 : /^Coat/.test(name) ? 5 : trunk.has(name) ? 2 : /^UpperArm/.test(name) ? 3 : /^(Queue|Plait|Sash|Braid)/.test(name) ? 4 : 0);
  const head = new Shell(skull), chest = new Shell(torso), column = new Column(), back = [], hats = [], under = [];
  scatter(positions, indices, (x, y, z, i) => {
    const part = role[joints[4 * i]];
    if (!part) return;
    const near = abs(x - torso[0]) < 26;
    if (part === 1) {
      const q = worldToHead([x, y, z]);
      head.put(...q);
      hats.push(q);
      if (i < panelEnds.lids || fibers?.[4 * i + 3] > 0) under.push(q);
    } else if (part !== 3 || (near && y > 126)) {
      if (y > 84 && part !== 4 && part !== 5) chest.put(x, y, z);
    } else return;
    if (part !== 1) column.put(x, y, z);
    if (z < 0) back.push([x, y, z]);
  });
  let over = 0;
  const top = floor(rows * 0.56), high = floor(rows * 0.18), first = new Float32Array(columns).fill(-1);
  for (let j = 0; j < columns; j++) {
    let least = brimReach;
    for (let i = high; i < top && first[j] < 0; i++) {
      const r = head.raw[i * columns + j] || least;
      if (r > max(brimReach, 1.18 * least)) first[j] = i;
      least = min(least, r);
    }
    if (first[j] >= 0) over++;
  }
  let brim = null, rim = null, hair = head;
  const known = [...first].filter((i) => i >= 0).sort((a, b) => a - b), usual = known[known.length >> 1];
  const cheeks = [...head.raw.subarray(19 * columns, 20 * columns)].sort((a, b) => a - b), wide = cheeks[columns >> 1] > brimReach;
  if (over / columns >= 0.6 && !wide) {
    const rough = Array.from(first, (i) => (i < 0 ? usual : i)), near = (list, j, d) => list[(j + d + columns) % columns];
    const line = rough.map((_, j) => range(13, (d) => near(rough, j, d - 6)).sort((a, b) => a - b)[6]);
    const even = line.map((_, j) => range(9, (d) => near(line, j, d - 4)).reduce((a, b) => a + b) / 9);
    rim = line.map((_, j) => ((max(...range(5, (d) => near(line, j, d - 2))) + 1.4) * PI) / rows);
    brim = even.map((v) => (v * PI) / rows);
    hair = new Shell(skull);
    for (const q of under) hair.put(...q);
    hair.settle();
  }
  for (const q of brim ? under : hats) column.put(...headToWorld(q));
  return { positions, wide, swings: (i) => fibers?.[4 * i + 3] > 0 && role[joints[4 * i]] !== 1, head: head.settle(), hair, chest: chest.settle(), column, back, brim, rim };
}

function edgeAt(brim, theta) {
  const x = (((theta / TAU + 0.5) * columns) % columns + columns) % columns, j = floor(x) % columns;
  return mix(brim[j], brim[(j + 1) % columns], x - floor(x));
}

class Shape {
  constructor(local) {
    this.local = local;
    Object.assign(this, { points: [], normals: [], colors: [], lanes: [], fibers: [], weights: [], faces: [], paths: [] });
  }
  get count() { return this.points.length; }
  add(point, normal, color, { gold = false, sheer = false, fold = 0, shelter = 0, lean = 0 } = {}) {
    this.points.push(this.local ? headToWorld(point) : point);
    const n = unit(normal);
    this.normals.push(...(this.local ? [0, 1, 2].map((k) => across[k] * n[0] + up[k] * n[1] + forward[k] * n[2]) : n));
    this.colors.push(...color);
    this.lanes.push(127, clamp(127 * fold, -127, 127), 110 * (1 - shelter), gold ? 97 : sheer ? 3 : 2);
    this.fibers.push(90, 0, 0, gold || sheer ? 0 : -80);
    this.weights.push(lean);
    return this.points.length - 1;
  }
  grid(points, color, { closed = false, tone = () => 1, look = () => ({}), away } = {}) {
    const start = this.count, h = points.length, w = points[0].length, tint = typeof color === "string" ? rgb(color) : color;
    points.forEach((row, i) => row.forEach((p, j) => {
      const l = row[closed ? (j + w - 1) % w : max(0, j - 1)], r = row[closed ? (j + 1) % w : min(w - 1, j + 1)];
      const n = cross(sub(r, l), sub(points[min(h - 1, i + 1)][j], points[max(0, i - 1)][j]));
      this.add(p, dot(n, away(p)) < 0 ? scale(n, -1) : n, scale(tint, tone(i, j)), look(i, j));
    }));
    for (let i = 0; i < h - 1; i++) for (let j = 0; j < (closed ? w : w - 1); j++) {
      const a = start + i * w + j, b = start + i * w + ((j + 1) % w);
      this.faces.push(a, b, a + w, b, b + w, a + w);
    }
    return start;
  }
  cord(path, radius, color, { sides = 5, flat = 1, gold = false } = {}) {
    const last = path.length - 1, tint = typeof color === "string" ? rgb(color) : color, start = this.count;
    const ways = path.map((_, i) => unit(sub(path[min(last, i + 1)], path[max(0, i - 1)])));
    const lean = ways[0].map(abs), least = lean.indexOf(min(...lean));
    let side = [0, 1, 2].map((k) => +(k === least));
    ways.forEach((way, i) => {
      side = unit(add(side, way, -dot(side, way)));
      const other = cross(way, side), r = Array.isArray(radius) ? radius[i] : radius;
      for (let k = 0; k < sides; k++) {
        const c = cos((TAU * k) / sides), s = sin((TAU * k) / sides);
        this.add(add(add(path[i], side, r * c), other, r * flat * s), add(scale(side, c), other, s / flat), tint, { gold });
        if (i === last) continue;
        const a = start + i * sides + k, b = start + i * sides + ((k + 1) % sides);
        this.faces.push(a, b, a + sides, b, b + sides, a + sides);
      }
    });
    return start;
  }
  bead(centre, size, color, { gold = false, sides = 8 } = {}) {
    const start = this.count, tint = rgb(color);
    for (let i = 0; i < 6; i++) for (let j = 0; j < sides; j++) {
      const a = PI * (0.01 + (0.98 * i) / 5), b = (TAU * j) / sides, n = [sin(a) * cos(b), cos(a), sin(a) * sin(b)];
      this.add(add(centre, n, size), n, tint, { gold });
      if (i === 5) continue;
      const p = start + i * sides + j, q = start + i * sides + ((j + 1) % sides);
      this.faces.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
  plate(ring, root, axes, color, lift, gold = false) {
    const mid = ring.reduce((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length], [0, 0]);
    const put = ([x, y], z) => add(add(add(root, axes[0], x), axes[1], y), axes[2], z);
    const start = this.add(put(mid, lift), axes[2], color, { gold });
    for (const p of ring) this.add(put(p, 0), axes[2], color, { gold });
    ring.forEach((_, k) => this.faces.push(start, start + 1 + k, start + 1 + ((k + 1) % ring.length)));
  }
  blade(root, tip, face, width, color, { bow = 0.3, cup = 0.25, steps = 5 } = {}) {
    const along = sub(tip, root), out = unit(add(face, along, -dot(face, along) / dot(along, along))), side = cross(unit(along), out);
    this.grid(range(steps, (i) => {
      const t = i / (steps - 1), wide = width * (0.04 + max(0, sin(PI * (0.06 + 0.94 * t ** 0.8))));
      const p = add(add(root, along, t), out, bow * sin(PI * t));
      return [add(p, side, -wide), add(p, out, cup * width), add(p, side, wide)];
    }), color, { tone: (_, j) => [0.72, 1.12, 0.78][j], away: () => out });
  }
  stroke(id, points, width = 1.5, opacity = 0.8) {
    this.paths.push({ id, points, width, opacity, color: "#2a1a24", pressure: points.map(() => 0.85) });
  }
  finish(name, bone, extra = {}) {
    return {
      name, bones: [bone, extra.under ?? bone], position: Float32Array.from(this.points.flat(), (v) => v / 100), normal: Float32Array.from(this.normals),
      color: Float32Array.from(this.colors), lanes: Int8Array.from(this.lanes), fibers: Int8Array.from(this.fibers),
      lean: Float32Array.from(this.weights), indices: Uint16Array.from(this.faces), paths: this.paths, ...extra,
    };
  }
}

function framed(face, over = [0, 1, 0]) {
  const front = unit(face), side = unit(cross(over, front));
  return [side, cross(front, side), front];
}

const arc = (bend, wide, thick, n = 7) => {
  const line = (i, s) => { const x = -1 + (2 * i) / (n - 1); return [wide * x, bend * (1 - x * x) + s * thick * sqrt(1 - 0.98 * x * x)]; };
  return [...range(n, (i) => line(i, 1)), ...range(n - 2, (i) => line(n - 2 - i, -1))];
};
const moods = {
  laugh: { eye: arc(0.06, 0.17, 0.045), mouth: arc(-0.13, 0.27, 0.055), drop: -0.38, brow: [0.44, 0.52, 0.42] },
  weep: { eye: arc(-0.05, 0.17, 0.05), mouth: arc(0.12, 0.23, 0.055), drop: -0.52, brow: [0.54, 0.46, 0.32] },
  cry: { eye: arc(0.03, 0.15, 0.075), mouth: arc(0.0, 0.15, 0.15), drop: -0.48, brow: [0.5, 0.52, 0.4] },
};

function mask(shape, centre, face, size, mood) {
  const axes = framed(face), look = moods[mood], gold = rgb("f0b548"), dark = rgb("3d1b1c"), n = 16;
  const put = ([x, y, z]) => add(add(add(centre, axes[0], x * size), axes[1], y * size), axes[2], z * size);
  const rings = [[0.02, 0.42, 1.16], [0.45, 0.38, 1.12], [0.8, 0.24, 1], [0.97, 0.04, 0.72], [1.06, 0, 0.95], [0.98, -0.2, 0.45]];
  const start = shape.grid(rings.map(([r, z]) => range(n, (k) => {
    const a = (-TAU * k) / n;
    return put([0.76 * r * sin(a) * (1 - 0.14 * max(0, -cos(a)) ** 2), r * cos(a), z]);
  })), gold, { closed: true, tone: (i) => rings[i][2], look: () => ({ gold: true }), away: (p) => add(sub(p, centre), axes[2], 0.2 * size) });
  shape.stroke("mask-rim-" + start, range(n + 1, (k) => start + 4 * n + (k % n)), 1.3);
  for (const side of [-1, 1]) {
    shape.plate(look.eye.map(([x, y]) => [(x + side * 0.3) * size, (y + 0.15) * size]), put([0, 0, 0.36]), axes, dark, 0.05 * size);
    const [a, b, c] = look.brow;
    shape.cord([[side * 0.13, a, 0.37], [side * 0.32, b, 0.33], [side * 0.52, c, 0.25]].map(put), 0.05 * size, "b9772a", { sides: 4 });
  }
  shape.cord([[0, 0.4, 0.38], [0, 0.1, 0.48], [0, -0.1, 0.55], [0, -0.15, 0.38]].map(put), [0.05, 0.07, 0.11, 0.05].map((r) => r * size), "ffd27a", { gold: true });
  shape.plate(look.mouth.map(([x, y]) => [x * size, (y + look.drop) * size]), put([0, 0, 0.33]), axes, dark, 0.05 * size);
}

function band(fit, { front, back, tilt = 0, phase = 0, rise = 0.13 }) {
  const { shell, brim } = fit, n = 96;
  const phiAt = (theta, lift = 0) => {
    if (brim) return edgeAt(brim, theta) - rise + 0.45 * lift;
    return front + ((back - front) * (1 - cos(theta))) / 2 + tilt * sin(theta + phase) + lift;
  };
  const reach = (theta, phi) => brim ? min(...[0.02, 0.07, 0.12].map((d) => shell.reach(theta, phi - d, shell.field))) : shell.reach(theta, phi);
  const line = (lift) => {
    const path = range(n, (k) => { const theta = (TAU * k) / n; return reach(theta, phiAt(theta, lift)); });
    const waves = range(7, (m) => [cos, sin].map((f) => path.reduce((sum, r, k) => sum + r * f((TAU * m * k) / n), 0) * (m ? 2 : 1) / n));
    return (theta) => waves.reduce((sum, [a, b], m) => sum + a * cos(m * theta) + b * sin(m * theta), 0);
  };
  const radii = new Map();
  return (theta, out = 0, lift = 0) => {
    const key = Math.round(lift * 25) / 25;
    if (!radii.has(key)) radii.set(key, line(key));
    return add(skull, outward(theta, phiAt(theta, lift)), radii.get(key)(theta) + out);
  };
}

function presser(spot, tall, strands, polar, from = 0.35) {
  const n = 96, y = new Float32Array(n), r = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const p = spot((TAU * k) / n, from);
    y[k] = p[1];
    r[k] = hypot(p[0], p[2] - skull[2]);
  }
  return Float32Array.from(strands, (_, i) => {
    const k = ((Math.round((polar[3 * i] / TAU) * n) % n) + n) % n, away = max(0, abs(polar[3 * i + 1] - y[k]) - tall);
    return away > 5 ? Infinity : r[k] + 0.9 * away;
  });
}

function laurel(fit, head, both) {
  const shape = new Shape(true), spot = band(fit, both ? { front: 0.7, back: 1.16, rise: 0.36 } : { front: 0.9, back: 1.4, rise: 0.25 });
  shape.cord(range(49, (i) => spot(-PI + (TAU * i) / 48, 0.35)), 0.42, "5a4a28");
  shape.cord(range(97, (i) => { const a = -PI + (TAU * i) / 96; return spot(a, 0.62 + 0.34 * cos(26 * a), 0.045 * sin(26 * a)); }), 0.3, "6a3f9c", { sides: 4 });
  for (const sign of [-1, 1]) for (let i = 0; i < 11; i++) for (const j of [-1, 1]) {
    const t = 0.22 + 2.72 * (1 - (i + 0.5 + 0.25 * j) / 11), b = max(0.05, t - 0.27);
    const p = spot(sign * t, 0.5), q = spot(sign * b, 2 + 0.7 * (i % 2), 0.24 * j + 0.03 * (i % 3));
    shape.blade(p, q, add(unit(sub(p, skull)), [0, -0.3 * j, 0]), 1.02, scale(rgb("8d9440"), 1 + 0.17 * (((i + +(j > 0)) % 3) - 1)), { bow: 0.5 });
  }
  const hung = both ? [[0.62, "laugh"], [-1.75, "weep"], [1.75, "cry"], [PI, "weep"]] : [[-0.66, "weep"], [0.56, "laugh"], [-1.6, "cry"], [1.6, "cry"]];
  for (const [turn, mood] of hung) {
    const top = spot(turn, 1.7), away = sub(top, skull), face = unit([away[0], 0.1 * away[1], away[2]]);
    const hang = add(add(top, face, 1.1), [0, -2.9, 0]);
    shape.cord([top, add(add(top, face, 0.7), [0, -0.6, 0]), add(hang, [0, 2.5, 0])], 0.17, "f0b03e", { sides: 4 });
    mask(shape, hang, face, 2.65, mood);
  }
  return shape.finish("laurel-wreath", "Head", { most: presser(spot, 1.2, head.strands, head.polar) });
}

function spiral(fit, head, both) {
  const shape = new Shape(true), n = 118;
  const spot = band(fit, both ? { front: 1.12, back: 1.52, tilt: 0.1, phase: 0.5 } : { front: 0.98, back: 1.34 });
  const tall = both ? 0.7 : 1;
  const path = range(n, (i) => {
    const t = i / (n - 1), a = -1 - 3 * TAU * t, theta = wrapped(a);
    const lift = tall * (0.0455 * sin(PI * t) * sin(5 * a + 1) + (t - 0.5) * 0.3 + 0.17 * sin(theta + 1.2 + 5.2 * t));
    return spot(theta, 0.75 + 0.3 * sin(7 * a), lift);
  });
  shape.cord(path, 0.55, "a3202c");
  shape.cord(path.map((p, i) => {
    const face = unit(sub(p, skull)), side = unit(cross(face, sub(path[min(n - 1, i + 1)], path[max(0, i - 1)])));
    return add(add(p, face, 0.42 * cos(1.9 * i)), side, 0.42 * sin(1.9 * i));
  }), 0.26, "d24a3e", { sides: 3 });
  const root = spot(-1.02, 2.3), away = sub(root, skull), out = unit([away[0], 0.35 * away[1], away[2]]), axes = framed(out);
  const curl = range(64, (i) => {
    const t = i / 63, a = 6.2 * PI * t, r = 3.9 * (0.08 + 0.92 * t) * (1 + 0.085 * sin(1.27 * a + 0.6) + 0.05 * sin(2.6 * a));
    return add(add(add(root, axes[0], 1.06 * r * cos(a)), axes[1], 0.94 * r * sin(a)), out, 1.5 * (1 - r / 3.9));
  });
  shape.cord(curl, range(64, (i) => 0.3 + (0.25 * i) / 63), "f0b03e", { sides: 6, gold: true });
  shape.bead(add(root, out, 1.5), 0.75, "f0b03e", { gold: true });
  const base = add(add(add(root, out, -0.9), axes[0], -1.6), axes[1], -2.8);
  const fall = range(15, (i) => [-0.65 * sin((i * PI) / 4.4), -0.86 * i, 0.9 * sin((i * PI) / 15)]).map(([x, y, z]) => add(add(add(base, axes[0], x), axes[1], fit.brim ? 0.2 * y : y), out, fit.brim ? z - 0.3 * y : z));
  shape.cord(fall, 0.5, "a3202c");
  for (let j = 0; j < 4; j++) shape.cord([fall[14], add(add(fall[14], axes[0], 0.7 * j - 1), [0, (fit.brim ? 0.3 : 1) * (-2.4 - 0.7 * (j % 2)), 0])], [0.3, 0.06], "d24a3e", { sides: 3 });
  return shape.finish("red-cord", "Head", { most: presser(spot, 2 * tall + 0.6, head.strands, head.polar) });
}

function strapPath(chest) {
  const stops = [[-2.6, 0.75], [-1.75, 0.62], [-0.85, 0.8], [-0.1, 1.45], [0.85, 2], [1.6, 2.15], [2.5, 1.95], [3.1, 1.45], [3.68, 0.75]].map(([a, b]) => outward(a, b));
  const n = 64;
  let ray = range(n, (i) => { const t = (i / (n - 1)) * (stops.length - 1), k = min(stops.length - 2, floor(t)); return between(stops[k], stops[k + 1], t - k); });
  const ease = (line) => line.map((p, i) => i && i < n - 1 ? between(p, between(line[i - 1], line[i + 1], 0.5), 0.5) : p);
  for (let k = 0; k < 7; k++) ray = ease(ray);
  ray = ray.map(unit);
  let path = ray.map((d) => {
    const theta = atan2(d[0], d[2]), phi = acos(d[1]), slack = max(0, chest.reach(theta, phi, chest.clear) - 17);
    return chest.at(theta, phi, 1 - slack * smooth(0.8, 1.3, theta) * smooth(2.9, 2.4, theta), chest.clear);
  });
  for (let k = 0; k < 3; k++) path = ease(path);
  path[n - 1] = path[0];
  return { path, ray };
}

function cardLine(right) {
  const side = right ? 1 : -1, turn = right ? 0.42 : -0.09;
  const at = (across) => (side * across + 18 * sin(turn)) / cos(turn) - 7.9;
  const neck = [at(8.5), 151], tip = [at(13), 194], reach = 62 / 43;
  return [tip, [neck[0] - reach * (tip[0] - neck[0]), neck[1] - 62]];
}

function oar(fit, back, right) {
  const shape = new Shape(false), { path, ray } = fit.strap;
  const [top, low] = right == null ? [[-22.8, 178], [1, 74]] : cardLine(right), length = hypot(top[0] - low[0], top[1] - low[1]);
  const along = [(top[0] - low[0]) / length, (top[1] - low[1]) / length], side = [-along[1], along[0]];
  const depth = new Float32Array(24).fill(Infinity);
  for (const [x, y, z] of back) {
    const a = x - low[0], b = y - low[1], s = a * along[0] + b * along[1];
    const wide = s > length - 46 ? 7 : 3.5;
    if (abs(a * side[0] + b * side[1]) > wide || s < -4 || s > length + 4) continue;
    const k = clamp(Math.round((s / length) * 23), 0, 23);
    depth[k] = min(depth[k], z);
  }
  const seen = range(24, (k) => [(k / 23) * length, depth[k]]).filter(([, z]) => z < Infinity);
  const lie = range(41, (k) => {
    const slope = -0.1 + 0.0075 * k, base = min(-8, ...seen.map(([s, z]) => z - slope * s));
    return { slope, base: base - 1.9, near: base + slope * 0.56 * length };
  }).reduce((a, b) => (b.near > a.near ? b : a));
  const { slope, base } = lie;
  const place = (s, x = 0, z = 0) => [low[0] + along[0] * s + side[0] * x, low[1] + along[1] * s + side[1] * x, base + slope * s + z];
  const neck = length - 44;
  shape.cord([0, 1, 5, 7, 40, neck, neck + 14].map((s) => place(s)), [1, 2.1, 2, 1.5, 1.6, 1.45, 1.2], "a87443", { sides: 10 });
  const half = [1.4, 2.7, 4.7, 6.1, 6.8, 7, 6.9, 6.1, 3.4], across = [-1, -0.55, 0, 0.55, 1];
  for (const sign of [-1, 1]) {
    const start = shape.grid(half.map((w, i) => across.map((u) => place(neck + 2 + 5.25 * i, sign * w * u, sign * (1.35 * (1 - abs(u)) * (1 - 0.07 * i) + 0.3 * (1 - abs(u) ** 6))))), "c79a5f",
      { tone: (i, j) => [0.82, 1, 1.16, 1, 0.82][j] * (i === 6 ? 0.42 : i > 6 ? 1.25 : 1 + 0.05 * cos(1.1 * i)), away: () => [0, 0, sign] });
    for (const [j, from, to] of [[2, 0, 6], [1, 2, 5], [3, 3, 6]]) shape.stroke(`oar-grain-${j}-${sign}`, range(to - from, (i) => start + 5 * (from + i) + j), 1.3, 0.55);
    shape.stroke("oar-blade-" + sign, [...range(9, (i) => start + 5 * i), ...range(3, (j) => start + 41 + j), ...range(9, (i) => start + 5 * (8 - i) + 4)], 1.9, 0.86);
  }
  for (const s of [neck - 1.5, neck + 0.3, neck + 2.1]) shape.cord([place(s - 0.5), place(s + 0.5)], 2.15, "bd8230", { sides: 10 });
  const twist = path.map((p, i) => {
    const next = sub(path[min(63, i + 1)], path[max(0, i - 1)]), across = unit(cross(ray[i], next));
    return add(add(p, ray[i], 0.62 * cos(1.9 * i)), across, 0.62 * sin(1.9 * i));
  });
  shape.cord(path, 0.95, "d8b67a", { sides: 6 });
  shape.cord(twist, 0.42, "b8955c", { sides: 4 });
  for (const i of [2, 48]) {
    const s = range(40, (k) => 10 + ((neck - 10) * k) / 39).reduce((a, b) => (hypot(...sub(place(b), path[i])) < hypot(...sub(place(a), path[i])) ? b : a));
    shape.cord([path[i], add(between(path[i], place(s), 0.5), [0, 0, -1]), place(s)], 0.85, "d8b67a", { sides: 6 });
    for (const k of [-1.5, 0, 1.5]) shape.cord([place(s + k - 0.5), place(s + k + 0.5)], 2.3, "d8b67a", { sides: 8 });
  }
  const knot = path[24];
  for (const turn of [-0.6, 0.7]) shape.bead(add(add(knot, ray[24], 0.8), [turn, turn, 0]), 1.35, "d8b67a", { sides: 7 });
  shape.cord([knot, add(knot, [1.8, -4, 1.4]), add(knot, [1.2, -8.5, 0.6])], [0.7, 0.62, 0.95], "d8b67a");
  return shape.finish("carried-oar", "Chest");
}

const seamCount = 96, crownRows = 14, fallRows = 24, rings = 24, rounds = 108;
const apex = 0.62, lip = 1.02, lipEnd = 1.5;

function veilRim(h) {
  const top = outward(0, apex), low = outward(lip, lipEnd), slope = (top[2] - low[2]) / (top[1] - low[1]);
  const side = range(41, (i) => {
    const turn = (PI / 2) * (i / 40), y = mix(low[1], top[1], cos(turn)), z = low[2] + slope * (y - low[1]);
    const theta = atan2(sqrt(max(0, 1 - y * y - z * z)), z);
    return [i ? theta : 0, (acos(y) / mix(1.72, lipEnd, 1 - smooth(lip, 2.4, theta))) * (crownRows - 1)];
  }).concat(range(fallRows, (k) => [lip, crownRows + k]));
  const flat = side.map(([theta, d]) => [d * sin(theta), d * cos(theta)]), run = [0];
  for (let i = 1; i < flat.length; i++) run.push(run[i - 1] + (i < 41 ? 2.2 : 1) * hypot(flat[i][0] - flat[i - 1][0], flat[i][1] - flat[i - 1][1]));
  const quarter = rounds / 4, half = range(quarter + 1, (k) => {
    const want = (run.at(-1) * k) / quarter, i = min(run.length - 2, run.findLastIndex((r) => r <= want)), t = (want - run[i]) / (run[i + 1] - run[i]);
    return [mix(flat[i][0], flat[i + 1][0], t), mix(flat[i][1], flat[i + 1][1], t)];
  });
  const hem = range(2 * quarter - 1, (k) => { const theta = mix(lip, TAU - lip, (k + 1) / (2 * quarter)); return [(h - 1) * sin(theta), (h - 1) * cos(theta)]; });
  const loop = [...half, ...hem, ...half.slice(1).reverse().map(([x, z]) => [-x, z])];
  for (let pass = 0; pass < 6; pass++) {
    const old = loop.map((p) => [...p]);
    for (const corner of [quarter, 3 * quarter]) for (let k = corner - 4; k <= corner + 4; k++) loop[k] = [0, 1].map((n) => mix(old[k][n], (old[k - 1][n] + old[k + 1][n]) / 2, 0.7));
  }
  return loop;
}

function veil(fit, head) {
  const { hair, brim, rim, column } = fit, h = crownRows + fallRows;
  const seat = brim ? (theta) => edgeAt(rim, theta) : null;
  const inner = (theta, phi) => min(...[-1, 0, 1].flatMap((a) => [-1, 0].map((b) => fit.head.reach(theta + 0.09 * a, phi + 0.09 * b, fit.head.field)))) - 1.3;
  const shade = (theta) => max(...[0.05, 0.14, 0.23].map((d) => fit.head.reach(theta, seat(theta) - d, fit.head.field))) - 2.2;
  const seams = range(seamCount, (j) => -PI + (TAU * j) / seamCount);
  const sheet = range(h, () => []), capped = range(h, () => []);
  const dome = range(12, (i) => { const all = range(24, (k) => hair.reach((TAU * k) / 24, 0.05 * i, hair.clear)); return 0.5 * max(...all) + all.reduce((a, b) => a + b) / 48; });
  const over = (theta, phi) => {
    const top = min(10, phi / 0.05), at = floor(top), flat = mix(dome[at], dome[at + 1], top - at);
    const r = max(mix(flat, hair.reach(theta, phi, hair.clear), smooth(0.1, 0.55, phi)), hair.reach(theta, phi, hair.cover) - 0.5), open = smooth(0.7, 0.95, phi) * smooth(1.05, 0.85, abs(theta));
    if (!open) return r;
    return mix(r, mix(hair.reach(-lip, phi, hair.clear), hair.reach(lip, phi, hair.clear), 0.5 + theta / (2 * lip)), open);
  };
  seams.forEach((theta, j) => {
    const front = 1 - smooth(lip, 2.4, abs(theta)), end = mix(1.72, lipEnd, front);
    let last;
    for (let i = 0; i < crownRows; i++) {
      const phi = max(0.004, (end * i) / (crownRows - 1)), ray = outward(theta, phi);
      let r = over(theta, phi) + 0.9;
      if (seat && phi < seat(theta)) capped[i][j] = r = min(hair.reach(theta, phi) + 0.4, inner(theta, min(phi, seat(theta) - 0.1)));
      else if (seat && phi < seat(theta) + 0.5) capped[i][j] = r = min(r, shade(theta) + 9 * (phi - seat(theta)));
      last = headToWorld(add(skull, ray, r));
      sheet[i][j] = last;
    }
    const landing = atan2(last[0] - axis[0], last[2] - axis[1]), hem = mix(121, 134, front) + 1.2 * cos(5 * theta), drop = (last[1] - hem) / fallRows;
    const goal = abs(theta) < lip ? (theta * 0.62) / lip : Math.sign(theta) * mix(0.62, PI, (abs(theta) - lip) / (PI - lip)), shift = wrapped(goal - landing);
    const need = range(fallRows, (k) => {
      const y = last[1] - drop * (k + 1), at = landing + shift * smooth(158, hem + 4, y);
      return { y, at, r: min(fit.wide ? 40 : 27, column.reach(at, y) + 2.1) };
    });
    let r = hypot(last[0] - axis[0], last[2] - axis[1]);
    for (let k = fallRows - 2; k >= 0; k--) need[k].r = max(need[k].r, need[k + 1].r - 1.5 * drop);
    need.forEach((step, k) => {
      r = max(step.r, r - 0.3 * drop);
      sheet[crownRows + k][j] = [axis[0] + r * sin(step.at), step.y, axis[1] + r * cos(step.at)];
    });
  });
  const middle = (i, p) => i < crownRows ? headToWorld(skull) : [axis[0], p[1], axis[1]];
  const pushed = sheet.map((row) => row.map((p) => [...p]));
  for (let pass = 0; pass < 26; pass++) {
    const old = sheet.map((row) => row.slice());
    for (let i = 1; i < h; i++) for (let j = 0; j < seamCount; j++) {
      const side = between(old[i][(j + seamCount - 1) % seamCount], old[i][(j + 1) % seamCount], 0.5), upright = i < h - 1 ? between(old[i - 1][j], old[i + 1][j], 0.5) : old[i][j];
      const p = between(old[i][j], between(side, upright, 0.5), 0.6), centre = middle(i, p);
      const ray = sub(p, centre), least = hypot(...sub(pushed[i][j], centre)) - (i < crownRows ? 0.25 : 0.4), r = hypot(...ray);
      sheet[i][j] = capped[i][j] ? add(centre, ray, min(1, capped[i][j] / r)) : r < least ? add(centre, ray, least / r) : p;
    }
  }
  const wave = (theta, d) => 0.5 + 0.5 * cos(TAU * (1.8 * (abs(theta) - lip) + 0.3 * sin(3 * theta) + 0.012 * d * sin(theta)));
  const cloth = new Shape(false), base = rgb("2b2632"), lightRow = rgb("6a6178");
  const deep = (d) => smooth(5, 0.8 * h, d);
  const rimLine = veilRim(h), heart = [0, -2.5];
  const spots = range(rings, (i) => rimLine.map(([x, z]) => {
    const t = mix(0.002, 1, i / (rings - 1)), a = mix(heart[0], x, t), b = mix(heart[1], z, t);
    return { theta: atan2(a, b), d: min(h - 1, hypot(a, b)) };
  }));
  const folded = spots.map((row) => row.map((spot) => {
    const { theta, d } = spot, i = min(h - 2, floor(d)), v = d - i, x = ((theta + PI) / TAU) * seamCount, j = floor(x) % seamCount, n = (j + 1) % seamCount, u = x - floor(x);
    const p = between(between(sheet[i][j], sheet[i][n], u), between(sheet[i + 1][j], sheet[i + 1][n], u), v), centre = middle(d, p);
    spot.capped = capped[i][j] || capped[i + 1][j] || capped[i][n];
    return add(p, unit(sub(p, centre)), (spot.capped ? 0 : 0.15 + 1.75 * deep(d)) * wave(theta, d) ** 1.4);
  }));
  const quarter = rounds / 4;
  for (let pass = 0; pass < 5 && !seat; pass++) for (const row of folded.slice(-2)) {
    const old = row.slice();
    for (let k = -15; k <= 15; k++) row[(k + rounds) % rounds] = between(old[(k + rounds) % rounds], between(old[(k + rounds - 1) % rounds], old[(k + rounds + 1) % rounds], 0.5), 0.6);
  }
  const start = cloth.grid(folded, [1, 1, 1], {
    closed: true,
    away: (p) => sub(p, [axis[0], min(p[1], 158), axis[1]]),
    look: (i, j) => {
      const { theta, d } = spots[i][j], w = wave(theta, d);
      return { fold: (0.5 - w) * 1.45 * deep(d), shelter: 0.5 * deep(d) * (1 - w), sheer: true, lean: smooth(160, 143, folded[i][j][1]) };
    },
  });
  spots.forEach((row, i) => row.forEach(({ theta, d }, j) => {
    cloth.colors.splice(3 * (start + i * rounds + j), 3, ...between(base, lightRow, 0.06 + wave(theta, d) ** 2 * 0.6 * deep(d)));
  }));
  const rimAt = rings - 1;
  const shown = (j) => { if (!seat) return true; const q = sub(worldToHead(folded[rimAt][j]), skull); return acos(q[1] / hypot(...q)) > seat(atan2(q[0], q[2])) + 0.1; };
  const loop = range(rounds + 1, (k) => (k + 2 * quarter) % rounds), gap = loop.findIndex((j) => !shown(j));
  const runs = gap < 0 ? [loop] : [loop.slice(0, gap), loop.slice(loop.findLastIndex((j) => !shown(j)) + 1)];
  for (const run of runs) {
    if (run.length < 2) continue;
    const at = cloth.cord(run.map((j) => folded[rimAt][j]), 0.3, "b9ac90", { sides: 4 });
    run.forEach((j, k) => { for (let s = 0; s < 4; s++) cloth.weights[at + 4 * k + s] = smooth(160, 143, folded[rimAt][j][1]); });
    cloth.stroke("veil-edge-" + at, run.map((j) => start + rimAt * rounds + j), 1.7);
  }
  for (let k = 0; k < 14; k++) {
    const j = quarter + 2 + Math.round((k / 13) * (2 * quarter - 4)), from = 9 + (k * 5) % 6;
    cloth.stroke("veil-fold-" + k, range(rings - 1 - from, (i) => start + (from + i) * rounds + j), 1.3, 0.45);
  }
  const reach = new Shell(skull);
  const spread = (visit) => {
    for (let i = 0; i < rings; i++) for (let j = 0; j < rounds; j++) for (const [a, b] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
      const n = min(rings - 1, i + 1), m = (j + 1) % rounds;
      visit(between(between(folded[i][j], folded[i][m], a), between(folded[n][j], folded[n][m], a), b));
    }
  };
  spread((p) => reach.put(...worldToHead(p)));
  const covers = (x, y, z) => {
    const q = sub([x, y, z], skull), r = hypot(...q), theta = atan2(q[0], q[2]), phi = acos(q[1] / r);
    const cell = min(rows - 1, floor((phi / PI) * rows)) * columns + cellOf(theta);
    return reach.raw[cell] ? r / reach.raw[cell] : 0;
  };
  const most = Float32Array.from(head.strands, (_, i) => {
    const [theta, y, r] = head.polar.subarray(3 * i, 3 * i + 3), z = -0.8 + r * cos(theta), x = r * sin(theta);
    const share = covers(x, y, z);
    return share ? r * min(1, 0.95 / share) : Infinity;
  });
  const wall = new Column(), tail = [], tucked = [];
  spread((p) => wall.put(...p));
  const near = grow(wall.raw.slice(), 2, levels);
  const swinging = range(fit.positions.length / 3 - panelEnds.lids, (k) => panelEnds.lids + k).filter(fit.swings);
  const behind = swinging.reduce((sum, i) => sum + 100 * fit.positions[3 * i + 2] - axis[1], 0) < 0;
  for (const i of behind ? swinging : []) {
    const p = [0, 1, 2].map((k) => 100 * fit.positions[3 * i + k]), a = p[0] - axis[0], b = p[2] - axis[1];
    const level = floor((p[1] - floorY) / stride), limit = level < 0 || level >= levels ? 0 : near[level * columns + cellOf(atan2(a, b))];
    const k = mix(limit ? min(1, (0.62 * limit) / hypot(a, b)) : 1, 1, smooth(4, 9, b));
    if (k === 1) continue;
    tail.push(i);
    tucked.push((axis[0] + a * k) / 100, p[1] / 100, (axis[1] + b * k) / 100);
  }
  return { tail, tucked, ...cloth.finish("mourning-veil", "Head", { under: "Chest", most }), spread };
}

export const curseWear = ["mourning-veil", "red-cord", "laurel-wreath", "carried-oar"];

export function curseSet(body, head, names, wraps = [], right = null) {
  const has = (name) => names.includes(name), pieces = [];
  const fit = { ...body, shell: body.head };
  if (has("carried-oar")) fit.strap = strapPath(body.chest);
  const tied = (visit) => {
    for (const { position } of wraps) for (let i = 0; i < position.length; i += 3) visit([100 * position[i], 100 * position[i + 1], 100 * position[i + 2]]);
  };
  let back = body.back;
  const behind = [];
  if (has("mourning-veil")) {
    const hair = body.hair.copy(), column = body.column.copy();
    tied((p) => { hair.put(...worldToHead(p)); column.put(...p); });
    for (const p of fit.strap?.path ?? []) for (const dy of [-1, 1]) column.put(p[0] + 1.4 * sin(atan2(p[0] - axis[0], p[2] - axis[1])), p[1] + dy, p[2] + 1.4 * cos(atan2(p[0] - axis[0], p[2] - axis[1])));
    const cloth = veil({ ...fit, hair: hair.settle(), column: column.settle() }, head);
    pieces.push(cloth);
    const shell = body.head.copy();
    cloth.spread((p) => { shell.put(...worldToHead(p)); if (p[2] < 0) behind.push(p); });
    shell.settle();
    shell.lie = shell.clear;
    if (!body.brim) fit.shell = shell;
  } else if (wraps.length) {
    const shell = body.head.copy();
    tied((p) => { if (!body.brim) shell.put(...worldToHead(p)); if (p[2] < 0) behind.push(p); });
    fit.shell = shell.settle();
  }
  const both = has("red-cord") && has("laurel-wreath");
  if (has("red-cord")) pieces.push(spiral(fit, head, both));
  if (has("laurel-wreath")) pieces.push(laurel(fit, head, both));
  if (has("carried-oar")) {
    for (const { position } of pieces) for (let i = 0; i < position.length; i += 3) if (position[i + 2] < 0) behind.push([100 * position[i], 100 * position[i + 1], 100 * position[i + 2]]);
    if (behind.length) back = back.concat(behind);
    pieces.push(oar(fit, back, right));
  }
  return pieces;
}
