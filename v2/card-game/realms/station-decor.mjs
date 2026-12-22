const sleeves = ["#c8503f", "#e6a54a", "#3f8b7d", "#e8d3a0", "#7d4a78", "#4a6ea8"];
const ink = "#302236", cream = "#ffe0a1", brass = "#e2a84c", walnut = "#56313a", oak = "#925039";
const sides = [-1, 1], tau = 2 * Math.PI;

function slab({ quad, stroke }, [l, r], [y, t], z, k, tag = 0) {
  quad([l, y, z], [r, y, z], [r, t, z], [l, t, z], k, tag);
  stroke([[l, y, z + 0.01], [r, y, z + 0.01], [r, t, z + 0.01], [l, t, z + 0.01], [l, y, z + 0.01]], ink, 3);
}

function acoustic(art, x, y, z, k) {
  slab(art, [x - 0.37, x + 0.37], [y, y + 0.74], z, k);
  for (let i = 0; i < 4; i++) {
    const d = -0.26 + i * 0.17, across = (x + y) % 2 > 1;
    const end = (s) => across ? [x + s * 0.31, y + 0.37 + d, z + 0.02] : [x + d, y + 0.37 + s * 0.31, z + 0.02];
    art.stroke([end(-1), end(1)], ink, 3);
  }
}

function sideCase({ quad, stroke, roll }, d) {
  const x = d * 4.78;
  const face = (at, [y, t], [a, b], k) => quad([at, y, a], [at, y, b], [at, t, b], [at, t, a], k);
  face(x + d * 0.2, [0.65, 3.75], [-2.99, -1.21], walnut);
  for (const z of [-2.99, -1.21]) quad([x + d * 0.2, 0.65, z], [x - d * 0.3, 0.65, z], [x - d * 0.3, 3.75, z], [x + d * 0.2, 3.75, z], oak);
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 0.72 + shelf * 0.76;
    face(x - d * 0.31, [y, y + 0.08], [-2.99, -1.21], brass);
    for (let z = -2.95; z < -1.38; z += 0.18) {
      const k = sleeves[Math.floor(roll() * sleeves.length)], h = (shelf % 2 ? 0.3 : 0.52) + roll() * 0.1;
      face(x - d * 0.22, [y + 0.08, y + 0.08 + h], [z, z + 0.13], k);
      stroke([[x - d * 0.23, y + 0.08, z], [x - d * 0.23, y + 0.08 + h, z]], ink, 1.6);
    }
  }
}

function poster(art, x, y, z, w, h, k) {
  slab(art, [x - w / 2, x + w / 2], [y, y + h], z, k, 6);
  for (const r of [0.12, 0.2, 0.28])
    art.stroke(Array.from({ length: 13 }, (_, i) => [x + r * w * 1.3 * Math.cos(i / 12 * Math.PI),
      y + h * 0.45 + r * w * 1.3 * Math.sin(i / 12 * Math.PI), z + 0.02]), cream, 3);
  art.stroke([[x, y + h * 0.12, z + 0.02], [x, y + h * 0.45, z + 0.02]], ink, 5);
}

function pendant({ triangle, stroke }, x, y, z, k) {
  const rim = Array.from({ length: 7 }, (_, i) => [x + 0.36 * Math.sin(i * tau / 6), y, z + 0.36 * Math.cos(i * tau / 6)]);
  for (let i = 0; i < 6; i++) triangle([x, y + 0.3, z], rim[i], rim[i + 1], i % 2 ? k : cream, i % 2 ? 0 : 4);
  stroke(rim, ink, 3);
  stroke([[x, y + 0.3, z], [x, 5.4, z]], ink, 3);
}

function tuner({ block, panel, stroke }, x, y, z, w) {
  block(x, y - 0.1, z, w + 0.2, 0.62, 0.09, walnut, brass, ink);
  panel(x, y, z + 0.06, w, 0.4, "#ffd27a", 4);
  for (let i = 0; i <= 16; i++) {
    const a = x - w * 0.45 + w * 0.9 * i / 16;
    stroke([[a, y + 0.06, z + 0.07], [a, y + (i % 4 ? 0.15 : 0.26), z + 0.07]], ink, 2);
  }
  stroke([[x + w * 0.18, y + 0.02, z + 0.08], [x + w * 0.18, y + 0.38, z + 0.08]], "#e63b2e", 5);
}

function rug({ quad, stroke }, w, back, front, colors) {
  for (let i = 0; i < 3; i++) {
    const a = w / 2 - i * 0.2, b = back + i * 0.16, f = front - i * 0.16, y = 0.656 + i * 0.002;
    quad([-a, y, b], [a, y, b], [a, y, f], [-a, y, f], colors[i], 17);
    stroke([[-a, y + 0.003, b], [a, y + 0.003, b], [a, y + 0.003, f], [-a, y + 0.003, f], [-a, y + 0.003, b]], ink, 1.8);
  }
  const mid = (back + front) / 2;
  for (let i = -2; i <= 2; i++) {
    const x = i * w * 0.15, r = i ? 0.19 : 0.34, y = 0.664;
    quad([x - r, y, mid], [x, y, mid - r], [x + r, y, mid], [x, y, mid + r], i % 2 ? colors[2] : colors[1], 17);
    stroke([[x - r, y + 0.003, mid], [x, y + 0.003, mid - r], [x + r, y + 0.003, mid], [x, y + 0.003, mid + r], [x - r, y + 0.003, mid]], cream, 1.6);
  }
  for (const s of sides)
    for (let z = back + 0.1; z < front; z += 0.17)
      stroke([[s * w / 2, 0.66, z], [s * (w / 2 + 0.16), 0.66, z + 0.03]], cream, 1.6);
}

function cable({ stroke }, points, k) {
  const path = [];
  for (let i = 1; i < points.length; i++)
    for (let j = 0; j < 10; j++) {
      const t = j / 10, [a, b] = points[i - 1], [c, d] = points[i];
      path.push([a + (c - a) * t + 0.12 * Math.sin(t * tau), 0.668, b + (d - b) * t]);
    }
  stroke(path, k, 4);
}

export function radioDecor(art, kind) {
  const kitchen = kind === "kitchen";
  if (kind === "booth" || kind === "dispatch") {
    rug(art, 5.2, -0.75, 1.45, kind === "booth"
      ? ["#8e2f3f", "#d9954a", "#3d6f72"] : ["#31566b", "#d9b76a", "#8a3b45"]);
    cable(art, [[-1.6, -2], [-2.7, -1], [-3.9, -1.6], [-4.5, -0.9]], ink);
    cable(art, [[1.9, -1.4], [2.9, -0.2], [4.6, -1.1]], "#b8473a");
  }
  if (kitchen) rug(art, 4.4, -0.7, 1.35, ["#a5503c", "#e6c27a", "#4d7f6c"]);
  else for (const d of sides) sideCase(art, d);
  if (kind === "booth") {
    for (let i = 0; i < 6; i++)
      acoustic(art, 3.85 + (i % 2) * 0.8, 1.85 + Math.floor(i / 2) * 0.8, -3, sleeves[(i + 1) % 6]);
    tuner(art, 1.05, 4.5, -3, 2.6);
  } else if (kind === "dispatch") {
    for (let i = 0; i < 4; i++) acoustic(art, -4.55 + (i % 2) * 0.8, 1.9 + Math.floor(i / 2) * 0.8, -3, sleeves[(i * 2) % 6]);
    poster(art, -3.3, 3.55, -3, 0.9, 1.1, "#a8453d");
    tuner(art, 0.5, 4.2, -2.75, 1.3);
  } else if (kind === "listening") {
    poster(art, 0.2, 2.2, -3, 1.25, 1.75, "#31566b");
    tuner(art, 0.2, 1.55, -3, 1.25);
    for (let i = 0; i < 4; i++) acoustic(art, -3.9 + i * 0.85, 4.45, -3, sleeves[i]);
  } else if (kitchen) {
    poster(art, -4.55, 2.05, -3, 0.62, 0.95, "#7d4a78");
    poster(art, -0.45, 3.55, -3, 0.62, 0.95, "#a8453d");
    for (let i = 0; i < 11; i++) {
      const x = 1.85 + (i % 4) * 0.94 + art.roll() * 0.3, y = 1.2 + art.roll() * 1.1;
      art.panel(x, y, -1.515, 0.24, 0.3, sleeves[i % 6], 6);
      art.stroke([[x - 0.07, y + 0.17, -1.5], [x + 0.08, y + 0.18, -1.5]], cream, 2);
    }
  }
  for (const d of sides) {
    const x = d * 2.9, z = kitchen && d > 0 ? -1.15 : -1.75;
    pendant(art, x, 3.45, z, d < 0 ? "#df7039" : brass);
    art.light(x, 3.3, z, 0.95);
  }
}
