import { geometry } from "../realms/pond-world.mjs";

const turn = Math.PI * 2;
const sample = (n, fn) => Array.from({ length: n }, (_, i) => fn((i * turn) / n, i));
const sub = (a, b) => a.map((x, i) => x - b[i]);
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const unit = (a) => {
  const length = Math.hypot(...a);
  return a.map((x) => x / length);
};

function place([x, y, z], [pitch = 0, yaw = 0, roll = 0] = []) {
  const a = Math.cos(pitch),
    b = Math.sin(pitch);
  const c = Math.cos(yaw),
    d = Math.sin(yaw);
  const e = Math.cos(roll),
    f = Math.sin(roll);
  return (u, v, w) => {
    const h = v * a - w * b,
      depth = w * a + v * b;
    const across = u * c + depth * d;
    return [x + across * e - h * f, y + h * e + across * f, z + depth * c - u * d];
  };
}

export function figureMesh(g = geometry()) {
  const face = (a, b, c, k) => g.triangle(a, b, c, k, 6);
  const line = (points, k, width = 1.4) => g.stroke(points, k, width);
  function bridge(a, b, k) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face(a[i], a[j], b[j], k);
      face(a[i], b[j], b[i], k);
    }
  }
  function oval(center, [w, h, d], k, rotation, n = 16) {
    const at = place(center, rotation);
    const steps = Math.ceil(n / 2);
    let previous;
    for (let row = 1; row < steps; row++) {
      const t = Math.PI * (row / steps - 0.5);
      const band = sample(n, (r) =>
        at(w * Math.cos(r) * Math.cos(t), h * Math.sin(t), d * Math.sin(r) * Math.cos(t)),
      );
      if (previous) bridge(previous, band, k);
      else cap(band, at(0, -h, 0), k);
      previous = band;
    }
    cap(previous, at(0, h, 0), k);
  }
  function cap(band, center, k) {
    band.forEach((p, i) => face(p, band[(i + 1) % band.length], center, k));
  }
  function box(center, [w, h, d], k, rotation) {
    const at = place(center, rotation);
    const band = (y) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => at((a * w) / 2, y, (b * d) / 2));
    const lo = band(-h / 2),
      hi = band(h / 2);
    bridge(lo, hi, k);
    cap(lo, at(0, -h / 2, 0), k);
    cap(hi, at(0, h / 2, 0), k);
  }
  function tube(points, radius, k, n = 10) {
    let prior, side;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const tangent = unit(sub(points[i + 1] ?? p, points[i - 1] ?? p));
      if (!side || Math.hypot(...cross(tangent, side)) < 1e-5)
        side = Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const up = unit(cross(tangent, side));
      side = cross(up, tangent);
      const r = radius[i] ?? radius;
      const band = sample(n, (t) => p.map((x, j) => x + r * (side[j] * Math.cos(t) + up[j] * Math.sin(t))));
      if (prior) bridge(prior, band, k);
      else cap(band, p, k);
      prior = band;
    }
    cap(prior, points.at(-1), k);
  }
  function ring(center, [a, b], radius, k, rotation) {
    const at = place(center, rotation);
    const path = sample(32, (t) => at(a * Math.cos(t), b * Math.sin(t), 0));
    tube([...path, path[0]], radius, k, 6);
  }
  return { oval, tube, ring, box, face, line, pack: g.pack };
}
