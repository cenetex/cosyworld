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
  const jobs = [], strokes = [], limbs = [], tints = new Map();
  let limb = 0, shift = 0, room = 0, used = 0, vertices, flesh;
  const colour = (k) => {
    if (typeof k !== "string") return k;
    if (!tints.has(k)) tints.set(k, rgb(k));
    return tints.get(k);
  };
  const later = (corners, work) => {
    const tag = limb;
    room += corners;
    jobs.push(() => work(tag));
  };
  function corner(x, y, z, nx, ny, nz, k, tag, part) {
    const at = 7 * used, to = 4 * used++;
    vertices[at] = x;
    vertices[at + 1] = y;
    vertices[at + 2] = z;
    vertices[at + 3] = k[0];
    vertices[at + 4] = k[1];
    vertices[at + 5] = k[2];
    vertices[at + 6] = tag;
    flesh[to] = Math.round(127 * Math.max(-1, Math.min(1, nx)));
    flesh[to + 1] = Math.round(127 * Math.max(-1, Math.min(1, ny)));
    flesh[to + 2] = Math.round(127 * Math.max(-1, Math.min(1, nz)));
    flesh[to + 3] = part;
  }
  function skin(rows, tint, options) {
    later(6 * (rows.length - 1) * rows[0].length, (part) => wrapSkin(rows, tint, options, part));
  }
  function wrapSkin(rows, tint, { wrap = true, tag = 6, flip = false, toward = [0, 0, 1] } = {}, part) {
    const n = rows.length, m = rows[0].length, across = wrap ? m : m - 1;
    const spots = new Float64Array(3 * n * m), hub = new Float64Array(3 * n), normals = new Float64Array(3 * n * m);
    for (let i = 0, o = 0; i < n; i++) for (let j = 0; j < m; j++) for (let c = 0; c < 3; c++, o++) {
      spots[o] = rows[i][j][c];
      hub[3 * i + c] += spots[o] / m;
    }
    let facing = 0;
    for (let i = 0; i < n; i++) {
      const under = Math.max(0, i - 1), over = Math.min(n - 1, i + 1);
      for (let j = 0; j < m; j++) {
        const o = 3 * (i * m + j), up = 3 * (over * m + j), down = 3 * (under * m + j);
        const right = 3 * (i * m + (wrap ? (j + 1) % m : Math.min(m - 1, j + 1))), left = 3 * (i * m + (wrap ? (j + m - 1) % m : Math.max(0, j - 1)));
        const a = spots[right] - spots[left], b = spots[right + 1] - spots[left + 1], c = spots[right + 2] - spots[left + 2];
        const d = spots[up] - spots[down], e = spots[up + 1] - spots[down + 1], f = spots[up + 2] - spots[down + 2];
        let x = b * f - c * e, y = c * d - a * f, z = a * e - b * d, long = Math.sqrt(x * x + y * y + z * z);
        if (long <= 1e-9) {
          const back = 3 * (i ? i - 1 : 1);
          x = hub[3 * i] - hub[back];
          y = hub[3 * i + 1] - hub[back + 1];
          z = hub[3 * i + 2] - hub[back + 2];
          long = Math.sqrt(x * x + y * y + z * z);
          if (long <= 1e-9) { x = z = 0; y = long = 1; }
        }
        normals[o] = x /= long;
        normals[o + 1] = y /= long;
        normals[o + 2] = z /= long;
        facing += wrap ? x * (spots[o] - hub[3 * i]) + y * (spots[o + 1] - hub[3 * i + 1]) + z * (spots[o + 2] - hub[3 * i + 2])
          : x * toward[0] + y * toward[1] + z * toward[2];
      }
    }
    if ((facing < 0) !== flip) for (let o = 0; o < normals.length; o++) normals[o] = -normals[o];
    if (wrap) for (const [end, near] of [[0, 1], [n - 1, n - 2]]) {
      const o = 3 * end * m;
      if (Math.hypot(spots[o] - hub[3 * end], spots[o + 1] - hub[3 * end + 1], spots[o + 2] - hub[3 * end + 2]) >= 1e-6) continue;
      const mean = [0, 0, 0];
      for (let j = 0; j < 3 * m; j++) mean[j % 3] += normals[3 * near * m + j];
      const pole = unit(mean);
      for (let j = 0; j < 3 * m; j++) normals[o + j] = pole[j % 3];
    }
    const flat = (p, q, r) => {
      const a = spots[q] - spots[p], b = spots[q + 1] - spots[p + 1], c = spots[q + 2] - spots[p + 2];
      const d = spots[r] - spots[p], e = spots[r + 1] - spots[p + 1], f = spots[r + 2] - spots[p + 2];
      const x = b * f - c * e, y = c * d - a * f, z = a * e - b * d;
      return x * x + y * y + z * z < 1e-20;
    };
    const place = (o, k) => corner(spots[o], spots[o + 1], spots[o + 2], normals[o], normals[o + 1], normals[o + 2], k, tag, part);
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < across; j++) {
      const k = colour(typeof tint === "function" ? tint((i + 0.5) / (n - 1), (j + 0.5) / across, i, j) : tint);
      const next = (j + 1) % m, a = 3 * (i * m + j), b = 3 * (i * m + next), c = 3 * ((i + 1) * m + next), d = 3 * ((i + 1) * m + j);
      if (!flat(a, b, c)) { place(a, k); place(b, k); place(c, k); }
      if (!flat(a, c, d)) { place(a, k); place(c, k); place(d, k); }
    }
  }
  function ball(center, [w, h, d], tint, rotation, n = 14, options) {
    const rows = Math.ceil(n / 2);
    later(6 * rows * n, (part) => wrapSkin(orb(center, [w, h, d], rotation, n, rows), tint, options, part));
  }
  function orb(center, [w, h, d], rotation, n, rows) {
    const at = turned(rotation);
    return steps(rows, (t) => {
      const a = Math.PI * (t - 0.5);
      return Array.from({ length: n }, (_, j) =>
        add(center, at([w * Math.sin(j * TAU / n) * Math.cos(a), h * Math.sin(a), d * Math.cos(j * TAU / n) * Math.cos(a)])));
    });
  }
  function loft(stations, tint, { n = 12, rows = 3 * stations.length, hint, blunt = [0.6, 0.6], shape, twist = 0, ...options } = {}) {
    const path = spline(stations.map((s) => (s.length > 4 ? s : [...s, s[3]])), rows);
    later(6 * n * (rows + 6), (part) => wrapSkin(tube(path, { n, rows, hint, blunt, shape, twist }), tint, options, part));
    return path;
  }
  function tube(path, { n, rows, hint, blunt, shape, twist }) {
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
    return rings;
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
    later(3 * points.length, (part) => points.forEach((p, i) => {
      for (const q of [hub, p, points[(i + 1) % points.length]]) corner(...q, ...normal, k, tag, part);
    }));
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
    slide(z) { shift += z; },
    *carve() {
      vertices = new Float32Array(7 * room);
      flesh = new Int8Array(4 * room);
      for (const work of jobs) {
        work();
        yield;
      }
      for (let i = 2; i < 7 * used; i += 7) vertices[i] += shift;
      for (let i = 2; i < strokes.length; i += 11) { strokes[i] += shift; strokes[i + 3] += shift; }
      yield;
      return {
        vertices: vertices.slice(0, 7 * used), flesh: flesh.slice(0, 4 * used),
        strokes: new Float32Array(strokes), limbs: new Uint8Array(limbs),
      };
    },
  };
}
