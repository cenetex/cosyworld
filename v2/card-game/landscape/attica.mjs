import { samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

const cuts = new Map();
const sites = new Set();
export const byCliff = id => sites.has(id);
function ridge(...places) {
  for (const [id] of places) sites.add("greek-" + id);
  for (let i = 1; i < places.length; i++) {
    const [a, h, z] = places[i - 1], [b, y, d] = places[i];
    cuts.set("greek-" + a + "/greek-" + b, { rise: y - h, depth: d - z });
  }
}

// The city walls and the streets through them share a datum. Reserve the
// longer grades for the Acropolis, the passes and the way up from the sea.
const athens = ["athens", 0.86, -2.3], gate = ["north-gate", 0.86, -2.6];
const acropolis = ["acropolis", 2.27, -3.6], eleusis = ["eleusis", 1.43, -2.5];
const farm = ["attic-farm", 0.71, 0.25], port = ["piraeus", 0, 0];
ridge(port, ["road-athens-piraeus", 0.86, -1], ["city-road-fork", 0.86, -2.3]);
ridge(["road-saronic", 0.47, 1.4], port);
ridge(gate, ["road-athens-marathon", 0.66, -1], ["marathon", 0, 0]);
ridge(gate, ["assembly", 0.86, -3.8]);
ridge(athens, acropolis, ["areopagus", 1.74, -2.12]);
ridge(["festival", 1.18, -2.67], acropolis);
ridge(["road-cithaeron-eleusis", 2.65, -4], eleusis, ["road-athens-eleusis", 0.86, -1.2], athens);
ridge(eleusis, ["eleusis-lower-precinct", 0.51, -1.1], farm, ["colonus", 1.37, -0.48], ["road-isthmian-grove", 1.03, -1.83]);
ridge(farm, ["wine-press", 0.48, 1.59], ["acharnae", 0.48, 0.09], ["bird-wilderness", 1.32, -1.55]);

export function atticaLink(a, b) {
  if (!a.startsWith("greek-") || !b.startsWith("greek-")) return;
  const sign = cuts.has(a + "/" + b) ? 1 : -1;
  const key = sign > 0 ? a + "/" + b : b + "/" + a;
  const cut = cuts.get(key);
  if (!cut) return;
  const halfSpan = cut.rise ? 2.95 + Math.abs(cut.rise) * 1.35 : 2.45;
  return {
    form: "cliff", key, sign, halfSpan, width: 2 * halfSpan + 10.3,
    rise: cut.rise * sign, depth: cut.depth * sign,
  };
}

export function cliffWalk(link, center, y, z) {
  const { halfSpan, sign, key } = link;
  const random = samples(0, key)("shelf");
  const rise = sign * link.rise, depth = sign * link.depth;
  const bow = 1.57 + random(0) * (rise ? 0.66 : 0.21);
  const bend = (random(1) - 0.5) * (rise ? 2.12 : 0.82);
  const grade = (random(2) - 0.5) * 0.56;
  const ends = [], decks = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = smoothStep(t), angle = t * Math.PI;
    const bulge = Math.sin(angle) ** 2;
    const sweep = bow + bend * Math.sin(2 * angle);
    const climb = smoothStep(t + grade * t * (1 - t));
    const b = [center + halfSpan * (2 * t - 1), y + (climb - 0.5) * rise, z + (u - 0.5) * depth + bulge * sweep];
    if (i) decks.push({ a: ends.at(-1), b, stepped: false });
    ends.push(b);
  }
  return { center, y, z, ends, decks };
}

const limestone = ["#89636a", "#b47f6a", "#c99675", "#d6a380", "#e0ba91", "#a66f64"];

function crag({ quad }, link, random) {
  const crest = random(2) * 5;
  const cuts = link.ends.map(([x, y, z], i) => {
    const trim = smoothStep(Math.min(i, link.decks.length - i) / 8);
    const crown = 1.01 + trim * 5.23 + 0.86 * Math.sin(crest + i * 0.37) * trim + 0.47 * random(i);
    const ledge = 1.42 + 0.14 * Math.sin(i * 0.44) + 0.1 * random(i);
    const front = ledge + 2.05 * smoothStep(1 - Math.min(i, link.decks.length - i) / 7);
    const cut = [[x, y, z - ledge]];
    for (let j = 1; j <= 9; j++) {
      const t = j / 9;
      const h = crown * t + trim * (0.17 * Math.sin(i * 0.37 + t) + 0.16 * random(i, j));
      const facet = 0.46 * Math.sin(i * 0.57 + t) + 0.18 * random(i, j + 30);
      cut.push([x + 0.22 * Math.sin(j * 0.6 + i * 0.38), y + h, z - 2.03 - t * 1.38 + facet]);
    }
    return { cut, front, lip: [x, y, z + front] };
  });
  for (const [i, { a, b }] of link.decks.entries()) {
    const left = cuts[i], right = cuts[i + 1];
    for (let j = 0; j < left.cut.length - 1; j++) {
      const l = left.cut[j], r = right.cut[j], p = left.cut[j + 1], q = right.cut[j + 1];
      const sun = 0.72 + 0.34 * (r[2] - l[2]) + 0.23 * (p[2] - l[2]) + 0.14 * random(i, j);
      const tone = limestone[(j + Math.floor(i / 7)) % limestone.length];
      quad(tone, [p, q, r, l], undefined, [sun + 0.2, sun + 0.16, sun, sun - 0.03]);
      const rim = ([x, y, z]) => [x, y + 0.015 + random(i, j) * 0.056, z + 0.048];
      if (j && random(i, j + 18) > 0.13) quad("#f5ca98", [rim(l), rim(r), r, l], undefined, sun);
    }
    const at = ([x, y, z], dz) => [x, y, z + dz];
    const rear = [left.cut[0], right.cut[0]], lip = [left.lip, right.lip];
    const far = [at(a, -0.83), at(b, -0.83)], near = [at(a, 0.82), at(b, 0.82)];
    quad("#b77e55", [...rear, far[1], far[0]], undefined, [0.57, 0.58, 1, 1]);
    quad("#dead7b", [...far, near[1], near[0]], undefined, [0.89, 0.92, 1, 1]);
    quad("#c99463", [...near, lip[1], lip[0]], undefined, [1, 1, 0.84, 0.85]);
    const shelf = (pt, k, h) => [pt[0], pt[1] - h, pt[2] + h * 0.26 + 0.24 * random(k)];
    const base = (pt, k) => shelf(pt, k, 0.26 + 0.24 * random(k));
    const low = [base(lip[0], i), base(lip[1], i + 1)];
    quad("#a76f58", [...lip, low[1], low[0]], undefined, 0.92);
    quad("#755565", [...low, shelf(lip[1], i + 1, 9), shelf(lip[0], i, 9)]);
  }
  return cuts;
}

function scrub({ quad }, x, y, z, roll, n) {
  for (let j = 0; j < 13; j++) {
    const u = roll(n, j), v = roll(n, 15 + j);
    const root = [x + 0.3 * (u - 0.5), y - 0.048, z + 0.12 * (v - 0.5)];
    const tip = [root[0] + 0.4 * (u - 0.5), y + 0.07 + v * 0.29, root[2] + 0.04];
    quad(j % 3 ? "#627043" : "#a5a452", [root, [root[0] + 0.06, root[1], root[2]], tip, tip]);
    if (j % 4 === 0) {
      const [a, b, c] = tip;
      quad(j ? "#f9d271" : "#dc4937", [tip, [a - 0.04, b + 0.053, c], [a, b + 0.041, c], [a + 0.044, b + 0.06, c]]);
    }
  }
}

export function buildAttica(kit, link, night) {
  const { rock, quad, cylinder, box } = kit;
  const random = samples(0, link.key);
  const roll = random("rubble"), thyme = random("thyme");
  const cuts = crag(kit, link, random("faults"));
  for (const [i, [x, y, z]] of link.ends.entries()) {
    const { cut, front } = cuts[i];
    if (roll(i, 8) > 0.35) {
      const h = 0.47 + roll(i) * 1.25, d = 0.57 + roll(i, 4) * 0.42;
      rock(limestone[i % 6], [x, y + h * 0.4, z - 1.79], [0.81, h, d], undefined, 1, roll(i));
    }
    if (!i || i === link.decks.length) continue;
    const foot = (j, side) => [x, y, z + side * (0.82 + 0.33 * roll(i, j))];
    for (const side of [-1, 1]) {
      const [u, v, w] = foot(side, side);
      if (roll(i, side) > 0.46) scrub(kit, u, v, w, thyme, i * side);
      if (roll(i, 3 * side) > 0.44)
        rock("#c59a71", [u, v + 0.041, w], [0.22, 0.17, 0.23], undefined, 0.91, i);
    }
    for (let k = 0; k < 6; k++) {
      const u = roll(i, 12 + k), v = roll(i, 21 + k), w = z - 0.87 + v * 1.74;
      const d = u * 0.136, h = y + 0.008;
      quad(k % 2 ? "#eec68a" : "#bd885e", [[x, h, w], [x + d, h, w + 0.014], [x + d, h, w], [x, h, w - 0.02]]);
    }
    if (i > 5 && i < link.decks.length - 4 && roll(i, 71) > 0.79) {
      const [u, v, w] = cut[3];
      rock("#9e765a", [u, v - 0.26, w], [1.14, 0.94, 0.81], undefined, 1.03, i);
      scrub(kit, u, v + 0.17, w + 0.12, thyme, i + 60);
    }
    if (i % 2 && roll(i, 69) > 0.35) {
      const w = z + front + 0.28;
      rock("#89635d", [x, y - 1.32, w], [1.17, 1.37, 0.96], undefined, 1.05, i);
      if (roll(i, 70) > 0.48) scrub(kit, x, y - 0.71, w, thyme, i * 12);
    }
    if (i === 3 || i === 37) {
      const h = 2.46 + roll(i) * 2.09, w = z - 1.57;
      cylinder("#553d37", [x, y - 0.06, w], h * 0.49, 0.09, 0.053);
      for (let j = 0; j < 4; j++)
        cylinder(["#254640", "#355746", "#4a683d", "#667841"][j], [x, y + h * (0.18 + j * 0.156), w],
          h * 0.36, 0.35 - j * 0.049, 0.03, undefined, 1, 8);
    }
    if (i % 12 === 4) {
      const w = z + front - 0.22;
      cylinder("#915f53", [x, y - 0.09, w], 0.37, 0.16, 0.102);
      cylinder("#ffe0a0", [x, y + 0.28, w], 0.05, 0.117, 0.132, undefined, night ? 1.7 : 1);
    }
  }
  if (/acropolis|athens|eleusis/.test(link.key)) {
    const [x, y, z] = link.ends[11 + Math.floor(roll(40) * 17)];
    const w = z - 1.26;
    box("#8a5844", [x, y + 0.5, w - 0.17], [0.84, 1.2, 0.49]);
    box("#e2c195", [x, y + 1.12, w], [1.05, 0.14, 0.68]);
    box("#633849", [x, y + 1.72, w - 0.2], [0.87, 1.13, 0.18]);
    for (const sign of [-1, 1]) {
      const u = x + sign * 0.39;
      cylinder("#ecd1a3", [u, y + 1.17, w + 0.13], 0.97, 0.09, 0.068);
      box("#dab177", [u, y + 2.1, w + 0.13], [0.22, 0.12, 0.18]);
      kit.beam("#bc553b", [x, y + 2.53, w + 0.1], [x + sign * 0.65, y + 2.23, w + 0.1], 0.11);
    }
    box("#f1cc8b", [x, y + 2.19, w], [1.14, 0.11, 0.62]);
    cylinder("#db8551", [x, y + 1.19, w], 0.27, 0.085, 0.181);
    cylinder("#fabd56", [x, y + 1.46, w], 0.26, 0.104, 0.009, undefined, night ? 2 : 1.31);
  }
}
