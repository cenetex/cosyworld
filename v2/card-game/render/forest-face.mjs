import { add, steps, unit } from "./supple-mesh.mjs";

const ink = "#2a1a22";
export const boxy = (a) => (Math.sin(a) ** 6 + Math.cos(a) ** 6) ** (-1 / 6);

export function brow([cx, cy, cz], [w, h, d]) {
  const front = (x, y, lift = 0) => {
    const u = x / w, v = y / h, z = d * Math.sqrt(Math.max(0.02, 1 - u * u - v * v));
    const n = unit([u / w, v / h, z / d / d]);
    return { n, p: add([cx + x, cy + y, cz + z], n.map((q) => q * lift)) };
  };
  front.center = [cx, cy, cz];
  return front;
}

function patch(g, front, edge, lift, tint) {
  const n = edge.length, mid = edge.reduce(([a, b], [x, y]) => [a + x / n, b + y / n], [0, 0]);
  const ring = (k) => edge.map(([x, y]) => {
    const at = front(mid[0] + k * (x - mid[0]), mid[1] + k * (y - mid[1]), lift);
    return at.p;
  });
  g.skin([ring(1), ring(0.5), ring(0)], tint, { tag: 3 });
}

function band(g, front, upper, lower, lift, tint) {
  g.skin([upper, lower].map((row) => row.map(([x, y]) => front(x, y, lift).p)), tint, { wrap: false, tag: 3 });
}

export function eye(g, front, s, look) {
  const { x: cx, y: cy, w, h, slant = 0, tall = 1, white = "#f7ead8", iris, deep, glint = "#fffaf0", lash = ink, wing = 0.3, weight = 0.3, low = 0.8, iw = 0.66, gaze = 0, asleep } = look;
  const at = (u, v) => [s * (cx + u * w), cy + v * h + slant * u * w];
  const top = (u) => Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.3));
  const bottom = (u) => -low * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.2));
  const lid = (u, v) => at(u, v * top(Math.max(-1, Math.min(1, u))) + 0.06 * v);
  if (asleep) {
    const arc = steps(10, (t) => 2.3 * t - 1.1);
    const dip = (u) => -0.42 * Math.sqrt(Math.max(0, 1 - (u / 1.25) ** 2)) + 0.1;
    band(g, front, arc.map((u) => at(u, dip(u))), arc.map((u, i) => at(u, dip(u) - 0.26 * Math.sin(Math.PI * i / 10))), 0.004, lash);
    return;
  }
  const loop = (n, f) => Array.from({ length: n }, (_, i) => f(Math.cos(i * 2 * Math.PI / n), Math.sin(i * 2 * Math.PI / n)));
  const shape = (k) => loop(20, (c, d) => at(k * c, (d > 0 ? top(c) : bottom(c)) * k));
  patch(g, front, shape(1.07), 0.001, lash);
  patch(g, front, shape(0.98), 0.0022, white);
  const inside = (u, v, pad) => at(u, Math.max(bottom(u) + pad, Math.min(top(u) + 0.02, v)));
  const disc = (r, dy, tint, lift, pad = 0.03) =>
    patch(g, front, loop(18, (c, d) => inside(gaze + iw * r * c, dy + tall * r * d, pad)), lift, tint);
  disc(1, 0.06, deep, 0.0034, 0.02);
  disc(0.86, 0.02, iris, 0.0046, 0.06);
  disc(0.5, 0.14, ink, 0.0058, 0.1);
  const shade = steps(12, (t) => gaze - iw * 0.92 + 2 * t * iw * 0.92);
  band(g, front, shade.map((u) => inside(u, 1, 0)), shade.map((u) => inside(u, 0.42 + 0.1 * Math.abs(u), 0)), 0.0068, deep);
  const spark = (u, v, a, b) => patch(g, front, loop(10, (c, d) => [s * cx + (u + a * c) * w, cy + (v + b * d) * h + slant * s * u * w]), 0.0084, glint);
  spark(-0.24, 0.42, 0.21, 0.25);
  spark(0.26, -0.3, 0.11, 0.12);
  const lashes = steps(14, (t) => t);
  band(g, front,
    lashes.map((t) => { const u = -1.08 + (2.16 + wing) * t; const b = lid(Math.min(1, u), 1); return [b[0] + s * Math.max(0, u - 1) * w, b[1] + h * (weight * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.84)) ** 0.8 + 0.85 * Math.max(0, u - 1))]; }),
    lashes.map((t) => { const u = -1.08 + (2.16 + wing) * t; const b = lid(Math.min(1, u), 1); return [b[0] + s * Math.max(0, u - 1) * w, b[1] - h * 0.07 + 0.85 * h * Math.max(0, u - 1)]; }),
    0.0096, lash);
}

export function browMark(g, front, s, points, tint, lift = 0.006) {
  const upper = points.map(([x, y]) => [s * x, y]);
  band(g, front, upper, points.map(([x, y, thick]) => [s * x, y - thick]), lift, tint);
}

export function ear(g, center, size, rotation, outside, inside, tools) {
  const profile = [[0, -0.28], [0.72, -0.22], [0.96, -0.06], [1, 0.06], [0.9, 0.13], [0.74, 0.03], [0.4, -0.08], [0, -0.1]];
  const at = tools.turned(rotation);
  g.skin(profile.map(([r, z]) => Array.from({ length: 18 }, (_, j) => {
    const a = j * Math.PI / 9;
    return add(center, at([size[0] * r * Math.sin(a), size[1] * r * Math.cos(a), z * size[0]]));
  })), (_, __, i) => (i < 4 ? outside : inside));
}
