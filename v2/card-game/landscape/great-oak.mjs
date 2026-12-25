import { bark, foliage } from "../shore-materials.mjs";
import { spline, steps, sub, unit, cross, add, scale } from "../render/supple-mesh.mjs";
import { crown } from "./groves.mjs";
import { greatTree } from "./valley.mjs";

const wood = { ...bark, color: "#b37c4a" }, pith = "#a8743f", cut = "#dcae6c";
const cave = "#2a1c26", moss = foliage("#7f9a3c"), mossDark = foliage("#4f7434");
const leaves = [["#2f5b34", "#6f9440", "#c9b24a"], ["#35613a", "#87a23f", "#e0b448"], ["#2c5438", "#5f8a3e", "#a9b84a"]];
const gate = 1.25;
const sun = unit([-0.45, 0.72, 0.55]);
const bell = (x, w) => Math.exp(-((x / w) ** 2));
const wide = 0.86, foot = 2.1, brow = 6.05, face = 3.85;

const girths = [[-0.6, 3.5], [0, 3.05], [0.7, 2.62], [1.8, 2.34], [3.4, 2.24], [5.2, 2.34], [6.6, 2.62], [7.6, 2.3], [8.8, 1.2]];
function girth(h) {
  const i = Math.max(1, girths.findIndex(([y]) => y >= h)), [a, b] = [girths[i - 1], girths[i]];
  const t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
  return a[1] + (b[1] - a[1]) * s;
}

const socket = { x: 0.62, y: 0.42, w: 0.4, h: 0.2 };
const arch = (u, h) => Math.hypot((u - gate) / 0.62, Math.max(0, h - 1.35) / 0.95);
const browLine = (u) => 0.62 + 0.34 * Math.min(1.5, u) ** 1.4;

function carve(x, h) {
  const u = Math.abs(x), v = h - face;
  const inside = Math.min(1, Math.max(0, (1.75 - u) / 0.5)) * Math.min(1, Math.max(0, (h - foot) / 0.5)) * Math.min(1, Math.max(0, (brow - h) / 0.6));
  let d = 0.34 * bell(v - browLine(u), 0.2) * Math.min(1, u / 0.16) * Math.min(1, Math.max(0, 1.75 - u) / 0.6);
  d -= 0.34 * bell(Math.hypot((u - socket.x) / 1.35, (v - socket.y) * 1.5), 0.3);
  d += v < 0.7 && v > -0.42 ? (0.16 + 0.42 * (0.7 - v) / 1.1) * bell(u, 0.13 + 0.15 * (0.7 - v) / 1.1) : 0;
  d += 0.18 * bell(Math.hypot(u - 1.02, v + 0.18), 0.36);
  const smile = -0.8 - 0.17 * u * u;
  d -= 0.26 * bell(v - smile, 0.09) * bell(u, 0.62);
  d += 0.17 * bell(v - smile - 0.2, 0.11) * bell(u, 0.66) + 0.2 * bell(v - smile + 0.23, 0.13) * bell(u, 0.5);
  if (v < -1.05) d += 0.13 * Math.sin(9 * x + 1.6 * Math.sin(2.2 * v)) * Math.min(1, (-1.05 - v) / 0.3);
  const leaf = Math.hypot(x / 0.3, (v - 1.5) / 0.52);
  if (leaf < 1.25) d += leaf < 0.95 ? -0.13 : 0.1;
  return d * inside;
}

function trunkPoint(x0, y0, z0) {
  return (a, h, lift = 0, carved = true) => {
    const plain = girth(h) * (1 + 0.055 * Math.cos(5 * a + 0.5 * h) + 0.03 * Math.cos(11 * a - 0.9 * h));
    const near = Math.abs(a) < wide, x = a * 2.3;
    let r = plain + lift;
    if (near && carved) r += carve(x, h);
    if (near && carved && h < 2.9) {
      const gate = arch(x, h);
      r += gate < 1 ? -1.15 * Math.min(1, (1 - gate) * 3.4) : 0.2 * bell(gate - 1.14, 0.13);
    }
    const lean = 0.05 * Math.max(0, h - 2);
    return [x0 + r * Math.sin(a) + lean, y0 + h, z0 + r * Math.cos(a)];
  };
}

const glow = (n, p, low) => 0.6 + 0.52 * Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]) - 0.16 * Math.max(0, 1 - (p[1] - low) / 1.6);

function ember(p) {
  const near = Math.max(...fires.map(([x, y, z, reach]) => 1 - Math.hypot(p[0] - x, p[1] - y, p[2] - z) / reach), 0) ** 1.4;
  return [1.1 + 2.3 * near, 1.05 + 1.2 * near, 1.15 + 0.15 * near];
}

function sheet(kit, rows, tint, low, out, relief) {
  const at = (i, j) => rows[Math.max(0, Math.min(rows.length - 1, i))][Math.max(0, Math.min(rows[0].length - 1, j))];
  const light = rows.map((row, i) => row.map((p, j) => {
    let n = unit(cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j))));
    if (n.reduce((k, v, q) => k + v * out(i, p)[q], 0) < 0) n = scale(n, -1);
    return glow(n, p, low) * (relief ? relief(i, j) : 1);
  }));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[0].length; j++) {
    const colour = tint(i, j);
    const points = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]];
    if (colour) kit.quad(colour, points, undefined, [light[i][j], light[i][j + 1], light[i + 1][j + 1], light[i + 1][j]], undefined, kit.dusk && points.map(ember));
  }
}

function limb(kit, points, radii, { rows = 9, n = 8, tint = () => wood, low = -9, ridge = 0.1, flat = 1 } = {}) {
  const path = spline(points.map((p, i) => [...p, radii[i]]), rows);
  const rings = path.map((p, i) => {
    const ahead = unit(sub(path[Math.min(rows, i + 1)].slice(0, 3), path[Math.max(0, i - 1)].slice(0, 3)));
    const side = unit(cross(Math.abs(ahead[1]) > 0.85 ? [0, 0, 1] : [0, 1, 0], ahead)), rise = cross(ahead, side);
    return Array.from({ length: n + 1 }, (_, j) => {
      const a = (j % n) * 2 * Math.PI / n, r = Math.max(0.01, p[3]) * (1 + ridge * Math.cos(3 * a + 0.7 * i));
      return add(p.slice(0, 3), add(scale(side, r * Math.sin(a)), scale(rise, r * flat * Math.cos(a))));
    });
  });
  sheet(kit, rings, (i, j) => tint(i / rows, ((j + 0.5) / n + 0.5) % 1 - 0.5), low, (i, p) => sub(p, path[i].slice(0, 3)));
  return path;
}

function cushions(kit, path, size, every = 1, from = 1) {
  for (let i = from; i < path.length - 1; i += every) {
    const [x, y, z, r] = path[i], next = path[i + 1], s = size * (0.75 + 0.45 * Math.sin(i * 7 + x * 3)), yaw = Math.atan2(next[0] - x, next[2] - z);
    const ring = (j, k, h) => { const a = j * Math.PI / 4, w = s * k * (1 + 0.22 * Math.sin(j * 5 + i * 3)), u = 0.85 * w * Math.sin(a), v = 1.5 * w * Math.cos(a); return [x + u * Math.cos(yaw) + v * Math.sin(yaw), y + r * h - 0.55 * u * u / Math.max(r, 0.1), z - u * Math.sin(yaw) + v * Math.cos(yaw) ]; };
    const slope = (p) => { const t = ((p[0] - x) * (next[0] - x) + (p[2] - z) * (next[2] - z)) / Math.max(0.01, (next[0] - x) ** 2 + (next[2] - z) ** 2); return [p[0], p[1] + (next[1] - y) * t, p[2]]; };
    const top = [x, y + r + 0.3 * s, z];
    for (let j = 0; j < 8; j++) {
      kit.quad(j % 3 ? moss : mossDark, [slope(ring(j, 0.6, 1.0 + 0.2 * s / Math.max(r, 0.1))), slope(ring(j + 1, 0.6, 1.0 + 0.2 * s / Math.max(r, 0.1))), slope(ring(j + 1, 1, 0.92)), slope(ring(j, 1, 0.92))], undefined, [1.05, 1.05, 0.7, 0.7]);
      if (j % 2 === 0) kit.quad(moss, [top, slope(ring(j, 0.6, 1.0 + 0.2 * s / Math.max(r, 0.1))), slope(ring(j + 1, 0.6, 1.0 + 0.2 * s / Math.max(r, 0.1))), slope(ring(j + 2, 0.6, 1.0 + 0.2 * s / Math.max(r, 0.1)))], undefined, [1.25, 1.1, 1.05, 1.1]);
    }
  }
}

function* rootwork(kit, ground, { x, z }) {
  const spreads = [[0.2, 3.5, 0.42, 0.25], [-0.42, 4.3, 0.55, -0.35], [-0.98, 5.1, 0.62, 0.3], [1.18, 5, 0.66, -0.25], [1.75, 5.3, 0.55, 0.35], [-gate, 5.4, 0.6, -0.3], [2.4, 4, 0.5, 0.2], [-2.3, 4.1, 0.52, 0.25], [3.1, 3.5, 0.5, -0.2], [-0.72, 4.2, 0.34, 0.5], [1.45, 4, 0.36, -0.55]];
  for (const [i, [angle, reach, thick, bend]] of spreads.entries()) {
    const points = steps(5, (t) => {
      const r = 2.1 + (reach - 2.1) * t, a = angle + bend * t * t + 0.1 * Math.sin(6 * t + i);
      const px = x + r * Math.sin(a), pz = z + r * Math.cos(a);
      return [px, ground(px, pz) + 1.35 * (1 - t) ** 2.4 + 0.34 * Math.sin(Math.PI * t) * (0.5 + 0.5 * Math.sin(3 * i)) - 0.16 * t, pz];
    });
    const path = limb(kit, points, [thick * 1.25, thick * 0.95, thick * 0.72, thick * 0.5, thick * 0.32, 0.05], { rows: 10, n: 8, low: 0.4 });
    cushions(kit, path, 0.42 * thick + 0.1, 2, 1 + (i % 3));
    yield;
  }
  const over = (a, r, h) => { const px = x + r * Math.sin(a), pz = z + r * Math.cos(a); return [px, ground(px, pz) + h, pz]; };
  const bridge = limb(kit, [over(1.0, 2.2, 2.3), over(1.12, 3.4, 2.75), over(1.2, 4.5, 1.9), over(1.16, 5.1, 0.8), over(1.1, 5.3, -0.3)], [0.5, 0.4, 0.34, 0.33, 0.42], { rows: 12, n: 8, low: 0.4 });
  cushions(kit, bridge, 0.34, 2, 1);
}

function* countenance(kit, at, night) {
  for (const s of [-1, 1]) {
    const eye = (u, v, lift) => at((s * (socket.x + socket.w * u)) / 2.3, face + socket.y - 0.02 + socket.h * v + 0.16 * u * socket.w, lift);
    const loop = (k, lift, squash = 1) => Array.from({ length: 13 }, (_, i) => { const a = i * Math.PI / 6; return eye(k * Math.cos(a), k * squash * Math.sin(a) * (Math.sin(a) > 0 ? 0.78 : 1), lift); });
    const disc = (tint, k, lift, light, squash) => { const rim = loop(k, lift, squash), hub = eye(0, 0, lift + 0.01); for (let i = 0; i < 12; i += 2) kit.quad(tint, [hub, rim[i], rim[i + 1], rim[i + 2]], undefined, light); };
    disc("#2b1712", 1.12, 0.17, 1);
    disc("#f0962a", 0.9, 0.2, night ? 2.1 : 1.25);
    disc("#ffd873", 0.5, 0.225, night ? 2.5 : 1.45, 1.1);
    disc("#2b1712", 0.24, 0.24, 1, 1.9);
    const lid = (t, h, lift) => at(s * t / 2.3, face + h, lift);
    const ridge = limb(kit, [lid(0.1, 0.5, 0.3), lid(0.42, 0.72, 0.42), lid(0.9, 0.95, 0.4), lid(1.45, 1.35, 0.2), lid(1.95, 1.3, 0.05)], [0.13, 0.21, 0.22, 0.17, 0.06], { rows: 9, n: 7 });
    cushions(kit, ridge, 0.2, 2, 3);
    limb(kit, [lid(0.2, 0.24, 0.24), lid(0.6, 0.1, 0.24), lid(1.05, 0.28, 0.2), lid(1.4, 0.62, 0.12)], [0.05, 0.085, 0.09, 0.03], { rows: 7, n: 6 });
    limb(kit, [lid(0.08, -0.5, 0.34), lid(0.42, -0.62, 0.32), lid(0.85, -0.95, 0.24), lid(1.05, -1.5, 0.16), lid(0.92, -2.1, 0.12)], [0.09, 0.16, 0.14, 0.11, 0.04], { rows: 9, n: 7 });
    yield;
  }
  for (const [x, long, way] of [[-0.62, 2.5, -0.3], [-0.3, 3, 0.16], [0.05, 2.7, -0.2], [0.36, 2.4, 0.22], [0.66, 1.7, 0.12]])
    limb(kit, steps(4, (t) => at((x + way * Math.sin(t * 5) * 0.5) / 2.3 + 0.08 * way * t, face - 1.12 - long * t, 0.13 - 0.05 * t)), [0.12, 0.15, 0.13, 0.1, 0.03], { rows: 9, n: 6 });
}

function ribbon(kit, point, n, width, tint, light = 1.15) {
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    kit.quad(tint, [point(a, -width), point(a, width), point(b, width), point(b, -width)], undefined, light);
  }
}

function voices(kit, at) {
  const burl = (cx, cy, size) => (u, v, lift) => at((cx + size * u) / 2.3, cy + size * v, lift, false);
  const root = burl(-1.3, 1.62, 0.5);
  for (const [k, lift] of [[1.12, 0.1], [1, 0.26]]) for (let i = 0; i < 16; i++) {
    const p = (j, r, l) => root(r * Math.cos(j * Math.PI / 8), r * Math.sin(j * Math.PI / 8), l);
    kit.quad(k > 1 ? wood : pith, [p(i, k, lift), p(i + 1, k, lift), p(i + 1, 0.94, 0.28), p(i, 0.94, 0.28)], undefined, k > 1 ? 0.8 : 1.05);
    if (k === 1 && i % 2 === 0) kit.quad(wood, [p(0, 0, 0.29), p(i, 0.95, 0.28), p(i + 1, 0.95, 0.28), p(i + 2, 0.95, 0.28)], undefined, 1.02);
  }
  ribbon(kit, (t, w) => { const a = 17 * t, r = 0.08 + 0.78 * t; return root((r + w) * Math.cos(a), (r + w) * Math.sin(a), 0.32); }, 44, 0.05, "#e9bd74", 1.1);
  const stub = [at(0.86, 5.05, -0.1), at(0.8, 5.25, 0.95)], ahead = unit(sub(stub[1], stub[0]));
  limb(kit, [stub[0], add(stub[0], scale(ahead, 0.6)), stub[1]], [0.7, 0.52, 0.5], { rows: 4, n: 14, ridge: 0.03 });
  const side = unit(cross([0, 1, 0], ahead)), rise = cross(ahead, side);
  for (let k = 0; k < 6; k++) for (let i = 0; i < 14; i++) {
    const p = (j, r) => add(add(stub[1], scale(ahead, 0.012 * (6 - k))), add(scale(side, r * Math.sin(j * Math.PI / 7)), scale(rise, r * Math.cos(j * Math.PI / 7))));
    const [r0, r1] = [0.5 - 0.085 * k, k === 5 ? 0 : 0.5 - 0.085 * (k + 1)];
    kit.quad(k % 2 ? pith : cut, [p(i, r0), p(i + 1, r0), p(i + 1, r1), p(i, r1)], undefined, 1.1);
  }
  const leaf = (u, v, lift = 0.05) => at(u / 2.3, face + 1.5 + v, lift);
  const lobe = (v) => 0.17 * Math.sin(Math.PI * Math.min(1, (v + 0.4) / 0.8)) ** 0.7 * (0.72 + 0.28 * Math.cos(v * 24));
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
    const [a, b] = [-0.38 + i * 0.076, -0.38 + (i + 1) * 0.076];
    kit.quad(cut, [leaf(0, a), leaf(s * lobe(a), a + 0.03), leaf(s * lobe(b), b + 0.03), leaf(0, b)], undefined, s < 0 ? 1.12 : 0.86);
  }
}

function hollow(kit, at, night, lantern) {
  const rim = (t, lift) => { const a = Math.PI * (1 - t) + 0; const up = Math.sin(a) > 0; return at((gate + 0.72 * Math.cos(a)) / 2.3, up ? 1.35 + 1.08 * Math.sin(a) : 1.35, lift, false); };
  const post = (s, h, lift) => at((gate + s * 0.74) / 2.3, h, lift, false);
  limb(kit, [post(-1, -0.4, 0.3), post(-1, 0.7, 0.16), post(-1, 1.35, 0.14), ...[0.25, 0.5, 0.75].map((t) => rim(t, 0.16)), post(1, 1.35, 0.14), post(1, 0.7, 0.16), post(1, -0.4, 0.3)], [0.3, 0.2, 0.17, 0.17, 0.19, 0.17, 0.17, 0.2, 0.3], { rows: 20, n: 7 });
  for (let i = 0; i < 9; i++) {
    const a = (gate + 0.36 * Math.sin(i * 2.4)) / 2.3, h = 0.7 + i * 0.17, p = at(a, h, -0.7, false), r = 0.035 + 0.012 * (i % 3);
    kit.quad(i % 3 ? "#ffc861" : "#b99bff", [add(p, [-r, 0, 0]), add(p, [0, r, 0]), add(p, [r, 0, 0]), add(p, [0, -r, 0])], undefined, night ? 3 : 1.6);
  }
  const stair = at(gate / 2.3, 0, 0.1, false), way = [Math.sin(gate / 2.3), 0, Math.cos(gate / 2.3)];
  for (let i = 0; i < 3; i++) kit.box("#8f8a80", add(stair, add(scale(way, 0.12 + 0.31 * i), [0, 0.2 - 0.13 * i, 0])), [1.35 - 0.05 * i, 0.16, 0.42], undefined, 0.95, gate / 2.3);
  const [x, y, z] = lantern;
  kit.box("#3f2c2a", [x, y + 0.2, z], [0.2, 0.05, 0.2]);
  kit.box("#ffb84f", [x, y, z], [0.15, 0.32, 0.15], undefined, night ? 2.6 : 1.3);
  kit.box("#3f2c2a", [x, y - 0.19, z], [0.2, 0.05, 0.2]);
  kit.beam("#3f2c2a", [x, y + 0.2, z], [x, y + 0.85, z - 0.1], 0.03);
}

export const oakLantern = [greatTree.x + 2.15, 3.35, greatTree.z + 2.5];

const fires = [[greatTree.x + 1.35, 1.9, greatTree.z + 2.3, 3.4], [...oakLantern, 3], [greatTree.x, 5, greatTree.z + 3.4, 3.2]];

export function greatOak(kit, land, state) {
  for (const part of raiseOak(kit, land, state)) void part;
}

export function* raiseOak(plain, land, { night }) {
  const kit = { ...plain, dusk: night };
  const { x, z } = greatTree, ground = (u, v) => land.field.surface(u, v)?.y ?? 0.38;
  const low = ground(x, z + 2.6), at = trunkPoint(x, low, z);
  const around = steps(24, (t) => wide + (2 * Math.PI - 2 * wide) * t);
  const levels = [-0.6, 0, 0.5, 1.1, 1.9, 2.8, 3.8, 4.8, 5.7, 6.5, 7.2, 7.9, 8.8];
  const middle = [x, 0, z], out = (_, p) => [p[0] - middle[0], 0, p[2] - middle[2]];
  sheet(kit, levels.map((h) => around.map((a) => at(a, h, 0, false))), () => wood, low, out);
  yield;
  const near = steps(34, (t) => -wide + 2 * wide * t), heights = [...steps(11, (t) => -0.6 + 2.9 * t), ...steps(25, (t) => 2.44 + 3.7 * t), 6.6, 7.2, 7.9, 8.8];
  sheet(kit, heights.map((h) => near.map((a) => at(a, h))), (i, j) => {
    const h = (heights[i] + (heights[i + 1] ?? 8.8)) / 2, u = 2.3 * (near[j] + near[j + 1]) / 2;
    return h < 2.9 && arch(u, h) < 0.86 ? cave : wood;
  }, low, out, (i, j) => Math.max(0.5, 1 + 1.15 * carve(2.3 * near[j], heights[i])));
  yield;
  yield* rootwork(kit, ground, greatTree);
  yield;
  yield* countenance(kit, at, night);
  yield;
  voices(kit, at);
  hollow(kit, at, night, oakLantern);
  yield;
  const top = (a, r, h) => [x + 0.2 + r * Math.sin(a), low + h, z + r * Math.cos(a)];
  for (const [i, a] of [0.55, -0.6, 1.5, -1.55, 2.4, -2.45, 3.3].entries()) {
    const wave = 0.18 * (i % 2 ? 1 : -1), tip = 7.2 + 0.7 * Math.sin(i * 2);
    const path = limb(kit, [top(a, 1.1, 6.1), top(a + wave, 2.7, 7.3 + 0.3 * (i % 3)), top(a, 4.6, 7.9 + 0.4 * (i % 2)), top(a - wave, tip, 9.2 + 0.5 * (i % 3))], [1.0, 0.62, 0.42, 0.16], { rows: 7, n: 7, low: -9 });
    const elbow = path[4].slice(0, 3);
    cushions(kit, path, 0.42, 2, 1);
    for (const s of [-1, 1]) limb(kit, [elbow, add(elbow, [1.3 * Math.sin(a + 0.9 * s), 0.9, 1.3 * Math.cos(a + 0.9 * s)]), add(elbow, [2.8 * Math.sin(a + 0.7 * s), 2.1, 2.8 * Math.cos(a + 0.7 * s)])], [0.3, 0.2, 0.06], { rows: 4, n: 6 });
    yield;
  }
  const clusters = [[0, 0, 15.2, 4.1], [0.9, 3.6, 13.6, 3.6], [-2.2, 3.8, 13.7, 3.8]];
  for (let i = 0; i < 8; i++) clusters.push([i * 2 * Math.PI / 8 + 0.35, 6.7 + 0.7 * Math.sin(i * 2.6), 10.4 + 0.75 * Math.cos(i * 1.9), 3.25 + 0.3 * Math.sin(i * 4)]);
  for (const [i, [a, r, h, size]] of clusters.entries()) {
    crown(kit, ...top(a, r, h), size, leaves[i % 3], 7);
    if (i % 3 === 2) yield;
  }
  for (const [a, r, h, size] of [[0.72, 4.4, 7.3, 1.3], [-0.78, 4.7, 7.5, 1.4], [-0.05, 5.6, 8.9, 1.4], [1.35, 5.4, 7.2, 1.3], [-1.4, 5.7, 7.4, 1.3]]) crown(kit, ...top(a, r, h), size, leaves[1], 7);
}
