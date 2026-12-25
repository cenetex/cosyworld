import { rgb } from "../shore-terrain.mjs";

const TAU = Math.PI * 2;
export const add = (a, b) => a.map((x, i) => x + b[i]);
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const scale = (a, k) => a.map((x) => x * k);
export const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0);
export const unit = (a, spare = [0, 1, 0]) => {
  const n = Math.hypot(...a);
  return n > 1e-9 ? scale(a, 1 / n) : spare;
};
export const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));

export function spline(points, n) {
  const last = points.length - 1;
  return steps(n, (t) => {
    const i = Math.min(last - 1, Math.floor(t * last)), u = t * last - i;
    const [p, a, b, q] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(last, i + 2)]];
    return a.map((v, k) =>
      0.5 * (2 * v + (b[k] - p[k]) * u + (2 * p[k] - 5 * v + 4 * b[k] - q[k]) * u * u +
        (3 * v - p[k] - 3 * b[k] + q[k]) * u ** 3));
  });
}

export function around(path, i) {
  const ahead = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
  const side = unit(cross([0, 0, 1], ahead), [1, 0, 0]), rise = cross(ahead, side);
  return { ahead, out: (a) => add(scale(side, Math.sin(a)), scale(rise, Math.cos(a))) };
}

export function turned([pitch = 0, yaw = 0, roll = 0] = []) {
  const [a, b, c, d, e, f] = [pitch, yaw, roll].flatMap((t) => [Math.cos(t), Math.sin(t)]);
  return ([x, y, z]) => {
    const v = y * a - z * b, w = z * a + y * b, u = x * c + w * d;
    return [u * e - v * f, v * e + u * f, w * c - x * d];
  };
}

export function suppleMesh() {
  const vertices = [], flesh = [], strokes = [], limbs = [], tints = new Map();
  let limb = 0;
  const colour = (k) => {
    if (typeof k !== "string") return k;
    if (!tints.has(k)) tints.set(k, rgb(k));
    return tints.get(k);
  };
  function corner(p, n, k, tag) {
    vertices.push(p[0], p[1], p[2], k[0], k[1], k[2], tag);
    flesh.push(...n.map((x) => Math.round(Math.max(-1, Math.min(1, x)) * 127)), limb);
  }
  function skin(rows, tint, { wrap = true, tag = 6, flip = false, toward = [0, 0, 1] } = {}) {
    const m = rows[0].length, across = wrap ? m : m - 1;
    const hub = rows.map((row) => scale(row.reduce(add), 1 / m));
    const normals = rows.map((row, i) => row.map((p, j) => {
      const along = sub(rows[Math.min(rows.length - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]);
      const side = wrap ? sub(row[(j + 1) % m], row[(j + m - 1) % m]) : sub(row[Math.min(m - 1, j + 1)], row[Math.max(0, j - 1)]);
      const n = cross(side, along);
      if (Math.hypot(...n) > 1e-9) return unit(n);
      return unit(sub(hub[i], hub[i ? i - 1 : 1]));
    }));
    let facing = 0;
    for (const [i, row] of rows.entries()) for (const [j, p] of row.entries()) facing += dot(normals[i][j], wrap ? sub(p, hub[i]) : toward);
    const sign = (facing < 0) !== flip ? -1 : 1;
    const loose = normals.map((row) => row.map((n) => scale(n, sign)));
    if (wrap) for (const [end, near] of [[0, 1], [rows.length - 1, rows.length - 2]])
      if (Math.hypot(...sub(rows[end][0], hub[end])) < 1e-6) loose[end].fill(unit(loose[near].reduce(add)));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < across; j++) {
      const q = (j + 1) % m;
      const k = colour(typeof tint === "function" ? tint((i + 0.5) / (rows.length - 1), (j + 0.5) / across, i, j) : tint);
      const quad = [[i, j], [i, q], [i + 1, q], [i + 1, j]];
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        const tri = [quad[a], quad[b], quad[c]].map(([r, s]) => [rows[r][s], loose[r][s]]);
        if (Math.hypot(...cross(sub(tri[1][0], tri[0][0]), sub(tri[2][0], tri[0][0]))) < 1e-10) continue;
        for (const [p, n] of tri) corner(p, n, k, tag);
      }
    }
  }
  function ball(center, [w, h, d], tint, rotation, n = 14, options) {
    const at = turned(rotation), rows = Math.ceil(n / 2);
    skin(steps(rows, (t) => {
      const a = Math.PI * (t - 0.5);
      return Array.from({ length: n }, (_, j) =>
        add(center, at([w * Math.sin(j * TAU / n) * Math.cos(a), h * Math.sin(a), d * Math.cos(j * TAU / n) * Math.cos(a)])));
    }), tint, options);
  }
  function loft(stations, tint, { n = 12, rows = 3 * stations.length, hint, blunt = [0.6, 0.6], shape, twist = 0, ...options } = {}) {
    const path = spline(stations.map((s) => (s.length > 4 ? s : [...s, s[3]])), rows);
    const lead = sub(path.at(-1), path[0]);
    const up = hint ?? (Math.abs(lead[1]) > Math.hypot(lead[0], lead[2]) ? [0, 0, 1] : [0, 1, 0]);
    const ring = ([x, y, z, w, h], [side, rise], t) => Array.from({ length: n }, (_, j) => {
      const a = j * TAU / n + twist * t, bulge = shape ? shape(a, t) : 1;
      return [x, y, z].map((v, k) => v + bulge * (Math.max(0, w) * Math.sin(a) * side[k] + Math.max(0, h) * Math.cos(a) * rise[k]));
    });
    const frames = path.map((p, i) => {
      const ahead = unit(sub(path[Math.min(rows, i + 1)].slice(0, 3), path[Math.max(0, i - 1)].slice(0, 3)));
      const side = unit(cross(up, ahead), [1, 0, 0]);
      return [side, cross(ahead, side), ahead];
    });
    const rings = path.map((p, i) => ring(p, frames[i], i / rows));
    for (const [end, way] of [[0, -1], [rows, 1]]) {
      const p = path[end], [side, rise, ahead] = frames[end], reach = Math.min(Math.max(p[3], 0), Math.max(p[4], 0)) * blunt[end ? 1 : 0];
      const cap = (n < 9 ? [[0.7, 0.68], [1, 0]] : [[0.5, 0.82], [0.85, 0.5], [1, 0]]).map(([out, wide]) =>
        ring([...add(p.slice(0, 3), scale(ahead, way * reach * out)), p[3] * wide, p[4] * wide], [side, rise], end / rows));
      if (p[3] < 0.004) cap.splice(0, cap.length - 1);
      if (end) rings.push(...cap);
      else rings.unshift(...cap.reverse());
    }
    skin(rings, tint, options);
    return path;
  }
  function lock(points, width, tint, { flat = 0.42, n = 6, rows = 6, hint, root = 0.55, swell = 0.32, sharp = 0.95 } = {}) {
    const path = spline(points, rows);
    return loft(path.map((p, i) => {
      const t = i / rows, w = width * (t < swell ? root + (1 - root) * Math.sin(t / swell * Math.PI / 2) : Math.cos((t - swell) / (1 - swell) * Math.PI / 2) ** sharp);
      return [...p, Math.max(0.0008, w), Math.max(0.0008, w * flat)];
    }), tint, { n, rows, hint, blunt: [0.3, 0] });
  }
  function decal(points, normal, tint, tag = 3) {
    const k = colour(tint), hub = scale(points.reduce(add), 1 / points.length);
    points.forEach((p, i) => {
      for (const q of [hub, p, points[(i + 1) % points.length]]) corner(q, normal, k, tag);
    });
  }
  function line(points, k, width = 1.4) {
    const tint = colour(k), last = points.length - 1;
    const tip = (i) => width * (last < 2 ? 0.8 : 0.12 + 0.88 * Math.sin(i * Math.PI / last) ** 0.5);
    for (let i = 0; i < last; i++) {
      strokes.push(...points[i], ...points[i + 1], ...tint, tip(i), tip(i + 1));
      limbs.push(limb);
    }
  }
  return {
    skin, ball, loft, lock, decal, line,
    on(n, draw) {
      const before = limb;
      limb = n;
      draw();
      limb = before;
    },
    slide(z) {
      for (let i = 2; i < vertices.length; i += 7) vertices[i] += z;
      for (let i = 2; i < strokes.length; i += 11) { strokes[i] += z; strokes[i + 3] += z; }
    },
    pack: () => ({
      vertices: new Float32Array(vertices), flesh: new Int8Array(flesh),
      strokes: new Float32Array(strokes), limbs: new Uint8Array(limbs),
    }),
  };
}
