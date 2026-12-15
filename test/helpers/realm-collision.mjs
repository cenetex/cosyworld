import { sceneryVisibility } from "../../v2/card-game/realm-geometry.mjs";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function collisionProbe({ rooms, batches }, minZ = -20, maxZ = Infinity) {
  const strips = new Map();
  const strip = x => Math.floor(x / 2);
  function load({ vertices: data }, stride, phase) {
    const vertex = (i) => [data[i], data[i + 1], data[i + 2]];
    for (let i = 0; i < data.length; i += 3 * stride) {
      const a = vertex(i), b = vertex(i + stride), c = vertex(i + 2 * stride);
      if (Math.max(a[2], b[2], c[2]) < minZ || Math.min(a[2], b[2], c[2]) > maxZ) continue;
      const lo = a.map((v, j) => Math.min(v, b[j], c[j]));
      const hi = a.map((v, j) => Math.max(v, b[j], c[j]));
      const visibility = stride === 9 ? Math.floor(data[i + 8] / 64) : phase;
      const face = { lo, hi, a, visibility, e: sub(b, a), f: sub(c, a) };
      for (let x = strip(lo[0]); x <= strip(hi[0]); x++) {
        if (!strips.has(x)) strips.set(x, []);
        strips.get(x).push(face);
      }
    }
  }
  for (const { part, phase } of rooms) load(part, 7, phase);
  for (const batch of batches) load(batch, 9);
  return (start, end, progress) => {
    const ray = sub(end, start);
    const min = ray.map((_, i) => Math.min(start[i], end[i]));
    const max = ray.map((_, i) => Math.max(start[i], end[i]));
    for (let x = strip(min[0]); x <= strip(max[0]); x++) {
      for (const { lo, hi, a, e, f, visibility } of strips.get(x) ?? []) {
        if (lo[0] > max[0] || hi[0] < min[0] || lo[1] > max[1] || hi[1] < min[1] ||
          lo[2] > max[2] || hi[2] < min[2]) continue;
        if (visibility && progress != null && sceneryVisibility(visibility, progress) < .5) continue;
        const p = cross(ray, f), det = dot(e, p);
        if (Math.abs(det) < 1e-8) continue;
        const offset = sub(start, a), u = dot(offset, p) / det;
        if (u < 0 || u > 1) continue;
        const q = cross(offset, e), v = dot(ray, q) / det;
        if (v < 0 || u + v > 1) continue;
        const t = dot(f, q) / det;
        if (t > 0 && t < 1) return ray.map((n, i) => start[i] + t * n);
      }
    }
  };
}
