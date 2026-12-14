import { panels } from "./ink/fiber-paths.mjs";

const prepared = new WeakSet();
const { sin, cos, PI } = Math;
const clamp = x => Math.max(0, Math.min(1, x));

function shade(colors, k, fold) {
  const value = 1 + .19 * fold - .27 * Math.max(0, -fold);
  for (let i = k; i < k + 3; i++) colors[i] *= value;
}

function surface({ positions: p, normals: n }, { start, stride: w, size }, closed) {
  for (let i = 0; i < size; i++) {
    const k = 3 * (start + i);
    const l = i % w ? k - 3 : closed ? k + 3 * (w - 1) : k;
    const r = i % w < w - 1 ? k + 3 : closed ? k - 3 * (w - 1) : k;
    const b = i < w ? k : k - 3 * w;
    const t = i + w >= size ? k : k + 3 * w;
    const x = p[r] - p[l], y = p[r+1] - p[l+1], z = p[r+2] - p[l+2];
    const u = p[t] - p[b], v = p[t+1] - p[b+1], a = p[t+2] - p[b+2];
    const nx = y*a - z*v, ny = z*u - x*a, nz = x*v - y*u;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-8) continue;
    n[k] = nx / length;
    n[k+1] = ny / length;
    n[k+2] = nz / length;
  }
}

function tunic(mesh, panel) {
  const { positions: p, colors, appearance } = mesh;
  const { start, stride: w, rings } = panel;
  const wrap = w === 48;
  const chest = rings === 9;
  const long = rings === 13;
  const sign = appearance.fate === "death" ? -1 : 1;
  for (let row = 0; row < rings; row++) {
    const r = row / (rings - 1);
    const from = 3 * (start + row * w);
    let y = 0;
    for (let j = 0; j < w; j++) y += p[from + 3*j + 1] / w;
    const fall = wrap ? 1-r : clamp((1.065 - y) / (long ? .915 : .405));
    const weight = chest ? sin(PI*r) ** 2 : fall;
    const twist = sign * (chest ? .06 * weight : .17 * sin(4.3 * fall) * fall);
    for (let j = 0; j < w; j++) {
      const k = from + j * 3;
      const a = 2 * PI * j / w;
      const phase = (wrap ? 6 : 8) * a + .75 * sin(3*a) + .86 * sin(PI * (chest ? r : fall));
      const fold = cos(phase) - .23 * cos(2 * phase);
      const width = wrap ? .017 : chest ? .009 : .021;
      const relief = weight * width * (fold + (wrap ? 1 : .34));
      const x = wrap ? sin(a) : cos(a), z = wrap ? cos(a) : -sin(a);
      const radius = chest ? .14 : .14 + .15 * fall;
      p[k] += relief * x + twist * radius * z;
      p[k+2] += relief * z - twist * radius * x;
      p[k+1] += weight ** 2 * width * (.75 * sin(4*a + .3) - .52 * fold);
      if (wrap ? row > 2 : chest ? row < 6 : row > 5)
        shade(colors, k, fold * Math.sqrt(weight));
    }
  }
  surface(mesh, panel, true);
}

export function sculptDrapery(mesh) {
  const { positions, fibers, appearance } = mesh;
  if (!fibers || prepared.has(positions.buffer)) return;
  prepared.add(positions.buffer);
  for (const panel of panels(mesh)) {
    if (panel.material >= 0) continue;
    const { stride, rings } = panel;
    if (appearance?.greek &&
        ((stride === 64 && [9, 11, 13].includes(rings)) || (stride === 48 && rings === 17)))
      tunic(mesh, panel);
  }
}
