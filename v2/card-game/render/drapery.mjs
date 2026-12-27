import { panels } from "./fiber-paths.mjs";
import { clamp, smooth } from "../math.mjs";

const prepared = new WeakMap();
const { sin, cos, PI } = Math;

function shade(colors, k, fold) {
  const value = 1 + .19 * fold - .27 * Math.max(0, -fold);
  for (let i = k; i < k + 3; i++) colors[i] *= value;
}

function surface({ positions: p, normals: n }, { start, stride: w, size }, closed, winding = 1) {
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
    n[k] = winding * nx / length;
    n[k+1] = winding * ny / length;
    n[k+2] = winding * nz / length;
  }
}

function shoulder(mesh, panel, parts, index) {
  const { positions: p, normals: n } = mesh;
  const right = p[3 * panel.start] < 0;
  const pivot = right ? -.197 : .077;
  const height = right ? 1.371 : 1.409;
  const expansion = .26 / (mesh.appearance.build || 1);
  const seam = panel.start + panel.size;
  let end = seam;
  for (let j = index + 1; j < parts.length; j++) {
    const badge = parts[j];
    if (badge.start !== end || badge.material !== 0 || badge.size !== 3 * badge.stride + 1) break;
    end += badge.size;
  }
  for (let k = 3 * panel.start; k < 3 * end; k += 3) {
    p[k] += expansion * (p[k] - pivot);
    p[k+1] += .12 * (p[k+1] - height);
    p[k+2] *= 1 + expansion;
    if (k < 3 * seam) continue;
    n[k+1] *= (1 + expansion) / 1.12;
    const length = Math.hypot(n[k], n[k+1], n[k+2]) || 1;
    for (let j = 0; j < 3; j++) n[k+j] /= length;
  }
  surface(mesh, panel, false, right ? 1 : -1);
}

function tunic(mesh, panel, caps) {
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
      const upper = chest && caps.size ? smooth(clamp((p[k+1] - 1.26) / .04)) : 0;
      const tuck = upper && caps.has(Math.sign(p[k])) ? upper * smooth(clamp((Math.abs(p[k]) - .105) / .04)) : 0;
      const relief = (1-tuck) * weight * width * (fold + (wrap ? 1 : .34)) - .022 * tuck;
      const x = wrap ? sin(a) : cos(a), z = wrap ? cos(a) : -sin(a);
      const radius = chest ? .14 * (1-tuck) : .14 + .15 * fall;
      p[k] += relief * x + twist * radius * z;
      p[k+2] += relief * z - twist * radius * x + .012 * upper * smooth(clamp(-p[k+2] / .08));
      p[k+1] += weight ** 2 * width * (.75 * sin(4*a + .3) - .52 * fold);
      if (wrap ? row > 2 : chest ? row < 6 : row > 5)
        shade(colors, k, fold * Math.sqrt(weight));
    }
  }
  surface(mesh, panel, true);
}

function mantle(mesh, panel) {
  const { positions: p, colors } = mesh;
  const { start, stride: w, rings, size } = panel;
  for (let i = 0; i < size; i++) {
    const k = (start + i) * 3;
    const u = (i % w) / (w - 1);
    const row = Math.floor(i / w), v = row / (rings - 1);
    const drape = sin(PI * u);
    let fold;
    if (w === 37) {
      const loose = clamp((1.43 - p[k+1]) / (mesh.appearance.cut === "chlamys" ? .58 : 1.07));
      fold = sin(33*u + 2.7*loose + sin(11*u));
      p[k] += (.047 - .094*u) * loose ** 2 + .038 * sin(5.4*loose) * loose;
      p[k+1] += .026 * loose ** 2 * (sin(17*u) - .52*fold);
      p[k+2] -= .029 * loose * (.46 + fold);
    } else if (w === 25) {
      fold = cos(4*PI*v + 2.6*u + 1.5*drape);
      p[k+1] -= drape * (.025 - .015*v + .005*fold);
      p[k+2] += .012 * drape * (.9 + fold);
    } else {
      fold = cos(32*u - 16 + 2*v + .74*sin(PI*v));
      p[k] += .012 * drape * sin(5*v);
      p[k+1] += (.005 * fold - .014*drape) * (1-v);
      p[k+2] += .008 * (1-v) * (.75 + fold);
    }
    if (row > (w === 37 ? 3 : 1)) shade(colors, k, fold);
  }
  surface(mesh, panel, false);
}

function tails(x, y, z, full) {
  const loose = clamp((.94-y)/.525) ** 1.65 * clamp((.188-z)/.095);
  const a = Math.atan2(x+.014, z);
  const phase = 12*a + 1.2*sin(7*y+.7) + .84*sin(3*a);
  const trough = cos(phase) - .22*cos(2*phase);
  const relief = .027 * full * loose * (trough + .36);
  return [
    x + sin(a)*relief + .026*loose*sin(9*y),
    y + .03 * full * loose ** 2 * (sin(5*a)-.62*trough),
    z + cos(a)*relief - .011*loose,
    trough * Math.sqrt(loose),
  ];
}

function coat({ positions: p, normals: n, colors, appearance }, { start, size }) {
  const full = Math.min(1, appearance?.line?.wide ?? 1);
  for (let i = start; i < start + size; i++) {
    const k = i*3;
    const x = p[k], y = p[k+1], z = p[k+2];
    if (y >= .94 || z >= .188) continue;
    const [a,b,c,fold] = tails(x,y,z,full);
    const nx = n[k], ny = n[k+1], nz = n[k+2];
    const tx = Math.abs(nx) > .8 ? -ny : 0;
    const ty = Math.abs(nx) > .8 ? nx : -nz;
    const tz = Math.abs(nx) > .8 ? 0 : ny;
    const d = .0001;
    const [ax,ay,az] = tails(x+d*tx,y+d*ty,z+d*tz,full);
    const [bx,by,bz] = tails(x+d*(ny*tz-nz*ty),y+d*(nz*tx-nx*tz),z+d*(nx*ty-ny*tx),full);
    const u = (ay-b)*(bz-c) - (az-c)*(by-b);
    const v = (az-c)*(bx-a) - (ax-a)*(bz-c);
    const w = (ax-a)*(by-b) - (ay-b)*(bx-a);
    const length = Math.hypot(u,v,w);
    if (length > 1e-11) {
      n[k] = u/length;
      n[k+1] = v/length;
      n[k+2] = w/length;
    }
    p[k] = a;
    p[k+1] = b;
    p[k+2] = c;
    shade(colors, k, fold);
  }
}

function hemline(p, { start, size }, { front, back }) {
  for (let k = 3 * start; k < 3 * (start + size); k += 3) {
    const [x, y, z] = [p[k] - .015, p[k+1], p[k+2]];
    if (y >= 1.04) continue;
    const behind = smooth(clamp((.35 - z / Math.max(1e-5, Math.hypot(x, z))) / 1.1));
    p[k+1] = 1.04 - (1.04 - y) / (front + (back - front) * behind);
  }
}

export function sculptDrapery(mesh) {
  const { positions, fibers, appearance } = mesh;
  if (!fibers || prepared.has(positions.buffer)) return prepared.get(positions.buffer);
  let embroidery;
  const parts = panels(mesh);
  const isCap = p => p.material < 0 && p.stride === 17 && p.rings === 9;
  const caps = new Set(parts.filter(isCap).map(p => Math.sign(positions[3 * p.start])));
  for (const [index, panel] of parts.entries()) {
    if (panel.material >= 0) continue;
    const { stride, rings } = panel;
    if (appearance?.greek) {
      if ((stride === 64 && [9, 11, 13].includes(rings)) || (stride === 48 && rings === 17))
        tunic(mesh, panel, caps);
      else if (isCap(panel)) shoulder(mesh, panel, parts, index);
      else if ((stride === 37 && rings === 11) || (stride === 25 && rings === 19) ||
               (stride === 35 && rings === 14)) mantle(mesh, panel);
    } else if (!rings && panel.size > 1000 && fibers[panel.start * 4 + 2] === 127) {
      embroidery ??= positions.slice();
      if (appearance?.line) hemline(embroidery, panel, appearance.line);
      coat(mesh, panel);
    }
  }
  prepared.set(positions.buffer, embroidery);
  return embroidery;
}
