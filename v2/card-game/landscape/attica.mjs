import { cornice, theban } from "../shore-materials.mjs";
import { buildCarvedWay } from "./carved-stair.mjs";
import { buildGiantStair, giantStair } from "./giant-stair.mjs";
import { samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

const cuts = new Map();
const sites = new Set();
export const byCliff = id => sites.has(id);
// The Acropolis stands on its own rock well above the agora, and the
// Areopagus is a lower outcrop beside it. Each keeps its place on the map;
// only its height changes, so the paths to it climb in stepped flights.
const lifted = new Map([["acropolis", 6], ["areopagus", 2.4]]);
// The festival ground below the Acropolis climbs to it by the agora's own stair:
// one way up the rock, as at a real citadel, rather than a second stair across it.
const approaches = new Map([["greek-festival/greek-acropolis", ["greek-athens", "greek-acropolis"]]]);
const climbView = { eye: [1.15, 1.85, 23], aim: [-4.55, -4.15, 5.9], at: [-4.3, -6.95, 10.7], lens: 1.2 };
const giants = new Map([["greek-athens/greek-acropolis", { giant: true, view: climbView }]]);
const lift = id => lifted.get(id) ?? 0;
export const liftOf = id => lift(id.replace(/^greek-/, ""));
function ridge(...places) {
  for (const [id] of places) sites.add("greek-" + id);
  for (let i = 1; i < places.length; i++) {
    const [a, h, z] = places[i - 1], [b, y, d] = places[i];
    cuts.set("greek-" + a + "/greek-" + b, { rise: y + lift(b) - h - lift(a), span: y - h, depth: d - z });
  }
}

const athens = ["athens", 0.86, -2.3], gate = ["north-gate", 0.86, -2.6];
const acropolis = ["acropolis", 2.27, -3.6], eleusis = ["eleusis", 1.43, -2.5];
const farm = ["attic-farm", 0.71, 0.25], port = ["piraeus", 0, 0];
ridge(port, ["road-athens-piraeus", 0.86, -1], ["city-road-fork", 0.86, -2.3]);
ridge(["road-saronic", 0.47, 1.4], port);
ridge(gate, ["road-athens-marathon", 0.66, -1], ["marathon", 0, 0]);
ridge(gate, ["road-assembly-stair", 0.86, -3.2], ["assembly", 0.86, -3.8]);
ridge(athens, acropolis, ["areopagus", 1.74, -2.12]);
ridge(["festival", 1.18, -2.67], acropolis);
ridge(["road-cithaeron-eleusis", 2.65, -4], eleusis, ["road-athens-eleusis", 0.86, -1.2], athens);
ridge(eleusis, ["eleusis-lower-precinct", 0.51, -1.1], ["road-barley-track", 0.61, -0.4], farm, ["colonus", 1.37, -0.48], ["road-isthmian-grove", 1.03, -1.83]);
ridge(farm, ["wine-press", 0.48, 1.59], ["road-market-track", 0.48, 0.8], ["acharnae", 0.48, 0.09], ["bird-wilderness", 1.32, -1.55]);

export function atticaLink(a, b) {
  if (!a.startsWith("greek-") || !b.startsWith("greek-")) return;
  const sign = cuts.has(a + "/" + b) ? 1 : -1;
  const key = sign > 0 ? a + "/" + b : b + "/" + a;
  const cut = cuts.get(key);
  if (!cut) return;
  const halfSpan = cut.span ? 2.95 + Math.abs(cut.span) * 1.35 : 2.45;
  // A climb higher than a ledge can carry goes up in flights of steps.
  const flights = Math.abs(cut.rise) > 2.5 ? 2 * Math.ceil(Math.abs(cut.rise) / 5.4 - 0.5) + 1 : 0;
  const via = approaches.get(key);
  return {
    form: "cliff", key, sign, halfSpan, width: 2 * halfSpan + 10.3,
    rise: cut.rise * sign, depth: cut.depth * sign, flights,
    ...giants.get(key),
    ...(via && { via: atticaLink(...via) }),
  };
}

// Flights of steps up a rock face, turning at a landing at each end. The
// high flights sit furthest back, so from below the stair reads as terraces
// stacked up the rock, each behind its own retaining wall.
export const rowGap = 1.6;
function switchback(link, center, y, z) {
  const { halfSpan: r, sign, flights: n } = link;
  const rise = sign * link.rise, depth = sign * link.depth;
  const start = [center - r, y - rise / 2, z - depth / 2];
  const end = [center + r, y + rise / 2, z + depth / 2];
  // The top flight runs along the high place's own edge; the lower ones stand out in front.
  const row = k => rise > 0 ? end[2] + (n - 1 - k) * rowGap : start[2] + k * rowGap;
  const inset = 1.05, turn = rowGap / 2;
  const ends = [start], decks = [];
  const add = (p, stepped = false) => {
    decks.push({ a: ends.at(-1), b: p, stepped });
    ends.push(p);
  };
  const ease = (to, count) => {
    const from = ends.at(-1);
    for (let i = 1; i <= count; i++) {
      const t = i / count, u = smoothStep(t);
      add([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * u]);
    }
  };
  let level = start[1];
  ease([center - r + inset, level, row(0)], 4);
  for (let k = 0; k < n; k++) {
    const right = k % 2 === 0, from = ends.at(-1), to = center + (right ? r - inset : -r + inset);
    const climb = rise / n, steps = 14;
    for (let i = 1; i <= steps; i++)
      add([from[0] + (to - from[0]) * i / steps, level + climb * i / steps, from[2]], true);
    level += climb;
    if (k === n - 1) break;
    const mid = (row(k) + row(k + 1)) / 2, out = right ? 1 : -1;
    for (let i = 1; i <= 7; i++) {
      const a = Math.PI * i / 7;
      add([to + out * turn * 1.05 * Math.sin(a), level, mid + (row(k) - mid) * Math.cos(a)]);
    }
  }
  ease(end, 4);
  return { center, y, z, ends, decks, flights: n, rows: Array.from({ length: n }, (_, k) => row(k)), join: 4 };
}

const climb = (link, center, y, z) => (link.giant ? giantStair : switchback)(link, center, y, z);

// Walk along the foot of the rock to another place's stair, then climb it.
function byway(link, center, y, z) {
  const { halfSpan, sign } = link;
  const rise = sign * link.rise, depth = sign * link.depth;
  const start = [center - halfSpan, y - rise / 2, z - depth / 2];
  const end = [center + halfSpan, y + rise / 2, z + depth / 2];
  const via = link.via, r = via.halfSpan;
  const stair = climb(via, end[0] - r, end[1] - via.rise / 2, end[2] - via.depth / 2);
  // Bend round the stair's own foot onto the first flight, so the corner is a curve, not a kink.
  const { join } = stair, foot = stair.bend ?? stair.ends[0], landing = stair.ends[join], ends = [start], decks = [];
  const count = Math.max(8, Math.ceil(Math.hypot(foot[0] - start[0], foot[2] - start[2]) / 0.8));
  for (let i = 1; i <= count; i++) {
    const t = i / count, u = smoothStep(t);
    const curve = (k, v) => (1 - v) ** 2 * start[k] + 2 * v * (1 - v) * foot[k] + v * v * landing[k];
    const p = [curve(0, t), start[1] + (landing[1] - start[1]) * u, curve(2, t)];
    decks.push({ a: ends.at(-1), b: p, stepped: false });
    ends.push(p);
  }
  for (const { b, stepped } of stair.decks.slice(join)) {
    decks.push({ a: ends.at(-1), b, stepped });
    ends.push(b);
  }
  return { center, y, z, ends, decks, flights: stair.flights, rows: stair.rows, stair, approach: count };
}

export function cliffWalk(link, center, y, z) {
  if (link.via) return byway(link, center, y, z);
  if (link.flights) return climb(link, center, y, z);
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

const stone = color => ({ ...theban.crag, color });
const limestone = ["#89636a", "#b47f6a", "#c99675", "#d6a380", "#e0ba91", "#a66f64"].map(stone);
const rimStone = stone("#f5ca98");

function crag({ quad }, link, random, open) {
  const crest = random(2) * 5;
  const frequency = 0.21 + random(13) * 0.21;
  const cuts = link.ends.map(([x, y, z], i) => {
    const trim = smoothStep(Math.min(i, link.decks.length - i) / 8);
    const crown = 1.01 + trim * 5.23 + 0.86 * Math.sin(crest + i * frequency) * trim + 0.47 * random(i);
    const ledge = 1.42 + 0.14 * Math.sin(i * 0.44) + 0.1 * random(i);
    const front = ledge + 2.05 * smoothStep(1 - Math.min(i, link.decks.length - i) / 7);
    const cut = [[x, y, z - ledge]];
    for (let j = 1; j <= 9; j++) {
      const t = j / 9;
      const h = crown * t + trim * (0.17 * Math.sin(i * frequency + t) + 0.16 * random(i, j));
      const facet = 0.46 * Math.sin(i * (frequency + 0.2) + t) + 0.18 * random(i, j + 30);
      cut.push([x + 0.13 * Math.sin(j * 0.6 + i * 0.38), y + h, z - 2.03 - t * 1.38 + facet]);
    }
    return { cut, front, lip: [x, y, z + front] };
  });
  for (const [i, { a, b }] of link.decks.entries()) {
    const left = cuts[i], right = cuts[i + 1];
    for (let j = 0; j < left.cut.length - 1; j++) {
      const l = left.cut[j], r = right.cut[j], p = left.cut[j + 1], q = right.cut[j + 1];
      if (open && !open([p, q, r, l])) break;
      const sun = 0.72 + 0.34 * (r[2] - l[2]) + 0.23 * (p[2] - l[2]) + 0.14 * random(i, j);
      const tone = limestone[(j + Math.floor(i / 7)) % limestone.length];
      quad(tone, [p, q, r, l], undefined, [sun + 0.2, sun + 0.16, sun, sun - 0.03]);
      const rim = ([x, y, z]) => [x, y + 0.015 + random(i, j) * 0.056, z + 0.048];
      if (j && random(i, j + 18) > 0.13) quad(rimStone, [rim(l), rim(r), r, l], undefined, sun);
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
    quad(stone("#a76f58"), [...lip, low[1], low[0]], undefined, 0.92);
    quad(stone("#755565"), [...low, shelf(lip[1], i + 1, 9), shelf(lip[0], i, 9)]);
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

function street({ box, cylinder, quad }, { center: x, y, z, halfSpan: r, key }, night) {
  const stoa = key.includes("assembly"), gateway = key.includes("city-road-fork");
  const vineyard = key.includes("wine-press");
  const plaster = vineyard ? "#df965e" : gateway ? "#c99575" : "#e6bb87";
  const trim = stoa ? "#275666" : vineyard ? "#91453e" : "#845255";
  const width = r * 2;
  const block = (color, u, h, d, w, height, depth, light = 1) =>
    box(color, [x + u, y + h + height / 2, z + d], [w, height, depth], undefined, light);
  block("#966851", 0, -9, 0, width, 8.98, 8.4);
  for (let row = -5; row <= 6; row++) {
    const stride = width / 6, shift = row % 2 ? stride / 2 : 0;
    for (let i = 0; i * stride - shift < width; i++) {
      const a = Math.max(-r, -r + i * stride - shift);
      const b = Math.min(r, -r + (i + 1) * stride - shift);
      block(theban.paving, (a + b) / 2, -0.036, 0.6 * row, b - a - 0.012, 0.036, 0.589, 0.92);
    }
  }

  const top = gateway ? 5.24 : 3.72;
  for (const side of [-1, 1]) {
    const u = side * (r + 0.88) / 2;
    block(plaster, u, 0, -2.51, r - 0.88, top, 1.92);
    block(trim, u, 0, -1.55, r - 0.88, 0.69, 0.1);
    block(cornice, u, 0.69, -1.55, r - 0.88, 0.068, 0.14);
    if (!gateway) {
      block(night ? "#ffb758" : "#623940", u, 1.55, -1.54, 0.63, 0.84, 0.12, night ? 2.3 : 1);
      block(trim, u, 1.55, -1.47, 0.046, 0.84, 0.04);
      for (const s of [-1, 1]) block(trim, u + 0.47 * s, 1.55, -1.49, 0.3, 0.84, 0.09);
      block("#e6bf8c", u, 1.44, -1.46, 0.87, 0.11, 0.22);
    }
  }
  if (gateway) {
    block("#b48068", 0, -0.18, -5.23, width, 0.18, 2.1);
    for (const side of [-1, 1]) block("#96685c", side * 1.46, 0, -4.88, 0.81, 2.79, 2.82);
  } else block("#70404a", 0, 0, -3.63, width, 2.79, 0.32);
  block(plaster, 0, 2.79, -2.51, 1.76, top - 2.79, 1.92);
  block(trim, 0, 2.67, -1.51, 2.26, 0.18, 0.33);
  block("#cc8863", 0, top, -2.52, width, 0.17, 2.44);
  if (gateway) {
    for (const side of [-1, 1]) {
      block("#dbaa77", 1.03 * side, 0, -1.27, 0.52, 2.81, 0.63);
      block(cornice, 1.03 * side, 2.68, -1.27, 0.69, 0.18, 0.88);
      block("#995347", 1.03 * side, 3.27, -1.45, 0.63, 1.68, 0.09);
    }
    block("#724555", 0, 2.86, -1.18, 3.14, 0.26, 0.88);
    block("#ecbc84", 0, 3.12, -1.18, 3.33, 0.11, 1.02);
    return;
  }

  const tower = vineyard ? 1 : -1;
  const axis = tower * 1.2, crown = top + 1.76;
  block(plaster, axis, top, -3.02, 2.16, 1.59, 2.11);
  block(cornice, axis, top + 1.59, -3.02, 2.39, 0.17, 2.35);
  const cap = (u, h, d) => [x + axis + u, y + crown + h, z - 3.02 + d];
  for (const side of [-1, 1]) {
    block(night ? "#ffba6c" : trim, axis + side * 0.41, top + 0.52, -1.96, 0.31, 0.6, 0.04, night ? 2 : 1);
    const ridge = cap(0, 0.68, side * 1.055);
    quad(plaster, [cap(-1.18, 0, side * 1.055), ridge, ridge, cap(1.18, 0, side * 1.055)]);
    const edge = side * 1.34;
    quad(side < 0 ? "#c65b3a" : "#a84d39", [cap(0, 0.68, -1.3), cap(0, 0.68, 1.3),
      cap(edge, -0.08, 1.3), cap(edge, -0.08, -1.3)]);
  }
  const front = stoa ? -1.01 : -1.17;
  for (const u of stoa ? [-1.76, -0.93, 0.93, 1.76] : [-0.97, 0.97]) {
    block("#af7660", u, 0, front, 0.51, 0.18, 0.51);
    cylinder("#efc798", [x + u, y + 0.18, z + front], 2.46, 0.196, 0.146);
    cylinder("#d0966f", [x + u, y + 2.64, z + front], 0.12, 0.155, 0.268);
    block("#f7d29c", u, 2.76, front, 0.49, 0.13, 0.49);
  }
  if (stoa) for (const u of [-1.345, 1.345]) {
    block(trim, u, 2.61, front, 0.037, 0.28, 0.037);
    block(cornice, u, 2.57, front, 0.27, 0.065, 0.27);
    block(night ? "#ffc563" : "#a17845", u, 2.33, front, 0.19, 0.24, 0.19, night ? 2.8 : 1);
    block(trim, u, 2.29, front, 0.23, 0.04, 0.23);
  }
  block(trim, 0, 2.89, front, width, 0.23, 0.42);
  block("#f2c282", 0, 3.12, front, width, 0.08, 0.56);
  const eave = (u, h, d) => [x + u, y + h, z + d];
  for (let i = 0; i < 20; i++) {
    const a = (i / 10 - 1) * r, b = a + r / 10;
    quad(i % 2 ? "#b55d43" : "#aa4e3b", [eave(a, 3.74, -1.52), eave(b, 3.74, -1.52),
      eave(b, 3.18, front + 0.39), eave(a, 3.18, front + 0.39)]);
  }
}

// The rock under a stair of flights: one terrace per flight, each faced with
// a retaining wall and capped by a parapet, stepping back up the hill to the
// high place, with bare limestone falling away on both flanks.
function terracedRock(kit, link, night) {
  const { box, rock } = kit;
  const random = samples(0, link.key)("terraces");
  const { ends, decks, rows, center: x, halfSpan: r } = link;
  const low = Math.min(ends[0][1], ends.at(-1)[1]), high = Math.max(ends[0][1], ends.at(-1)[1]);
  const climbing = ends.at(-1)[1] > ends[0][1];
  const summit = climbing ? ends.at(-1) : ends[0];
  const tread = 0.68, foot = low - 9, step = (high - low) / rows.length;
  // Floor height of each row: where its flight starts, at its low end.
  const onRow = z => ends.filter(p => Math.abs(p[2] - z) < 0.01);
  const levels = rows.map(z => Math.min(...onRow(z).map(p => p[1])));
  const top = rows.reduce((a, b) => b < a ? b : a);
  // The walk from the low place passes under the upper terraces to reach the
  // foot of the first flight, so those terraces stop short of its lane: a gate in the wall.
  const gate = climbing ? -1 : 1, inside = r - 1.05 - 0.32;
  for (const [k, z] of rows.entries()) {
    const floor = levels[k] - 0.05, front = z + tread + 0.12;
    const behind = top - 4.6, depth = front - behind;
    const raised = levels[k] > low + 0.1;
    const [a, b] = raised ? (gate < 0 ? [x - inside, x + r + 0.7] : [x - r - 0.7, x + inside]) : [x - r - 0.7, x + r + 0.7];
    const mid = (a + b) / 2, width = b - a;
    const tone = limestone[(k * 2 + 1) % limestone.length];
    box(tone, [mid, (floor + foot) / 2, behind + depth / 2], [width, floor - foot, depth]);
    // Dressed courses on the retaining wall.
    const base = levels[k] - step - 0.4;
    for (let h = floor - 0.42, c = 0; h > (raised ? base : foot + 6); h -= 0.42, c++)
      box(c % 2 ? theban.masonry : "#c79b72", [mid, h + 0.2, front + 0.03], [width - 0.1, 0.38, 0.08], undefined, 0.94);
    box(theban.marble, [mid, floor + 0.02, front - 0.06], [width - 0.04, 0.06, 0.2]);
    // A low parapet on the open edge, stopping short of the landings at either end.
    const [p, q] = [Math.max(a, x - inside), Math.min(b, x + inside)];
    if (raised) for (let i = 0; i < 6; i++) {
      if (random(k, i) > 0.86) continue;
      const w = (q - p) / 6;
      box("#d8b48a", [p + (i + 0.5) * w, floor + 0.26, front - 0.12], [w - 0.06, 0.42, 0.22]);
    }
  }
  // The summit behind the top flight, walled like the citadel it carries.
  const crest = top - tread - 0.12, rear = top - 5.4;
  box(limestone[4], [x, (high + foot) / 2 - 0.03, (crest + rear) / 2], [2 * r + 1.4, high - foot - 0.06, crest - rear]);
  for (let h = high - 0.47, c = 0; h > high - step - 0.3; h -= 0.42, c++)
    box(c % 2 ? theban.masonry : "#c79b72", [x, h + 0.2, crest + 0.03], [2 * r + 1.3, 0.38, 0.08], undefined, 0.94);
  box(theban.marble, [x, high - 0.03, crest - 0.06], [2 * r + 1.36, 0.06, 0.2]);
  // Outcrops of the bare rock rise along the back of the summit.
  for (const j of [0, 3]) {
    const h = 0.9 + 0.5 * random(j, 60);
    rock(limestone[(j + 1) % limestone.length], [x + (j - 1.5) * r * 0.55, high + h / 2 - 0.3, rear + 1.1 + 0.6 * random(j, 61)],
      [2.2 + 0.6 * random(j, 62), h, 1.8], undefined, 1, j + 50);
  }
  // A bastion carries the last level stretch out from the top flight to the high place.
  const side = climbing ? 1 : -1, lane = x + side * (r - 0.5);
  if (summit[2] > top + tread) {
    const near = summit[2] + 0.7, far = top;
    box(limestone[3], [lane, (high + foot) / 2 - 0.03, (near + far) / 2], [1.9, high - foot - 0.06, near - far]);
    for (let h = high - 0.47, c = 0; h > low; h -= 0.42, c++)
      box(c % 2 ? theban.masonry : "#c79b72", [lane, h + 0.2, near + 0.03], [1.86, 0.38, 0.08], undefined, 0.94);
  }
  // Bare rock on the high flank, where the stair meets the summit.
  for (let j = 0; j < 3; j++) {
    const h = (high - low) * (0.55 + 0.4 * random(j, 9));
    rock(limestone[(j + 2) % limestone.length], [x + side * (r + 0.5 + 0.4 * random(j, 2)), high - h / 2 + 0.2,
      top - 0.6 - 1.5 * j], [1.3 + 0.5 * random(1, j), h, 1.4 + 0.4 * random(j, 3)], undefined, 1, j * side);
  }
  // Treads: each stepped deck is a block of stone set on the terrace below.
  for (const [i, { a, b, stepped }] of decks.entries()) {
    const k = rows.findIndex(z => Math.abs(z - a[2]) < 0.01 && Math.abs(z - b[2]) < 0.01);
    if (!stepped || k < 0) continue;
    // The tread sits halfway up its riser, so a foot on the slope of the walk is never more than half a step off it.
    const lip = (a[1] + b[1]) / 2 + 0.005, base = levels[k] - 0.06;
    const tone = i % 2 ? theban.paving : "#c9a983";
    box(tone, [(a[0] + b[0]) / 2, (lip + base) / 2, a[2]], [Math.abs(b[0] - a[0]) + 0.02, lip - base, 2 * tread]);
    box("#9c7458", [(a[0] + b[0]) / 2, lip - 0.02, a[2] + tread + 0.005], [Math.abs(b[0] - a[0]) + 0.02, 0.04, 0.02]);
  }
  // Landings and the level ends of the stair: paving under every flat stretch.
  for (const { a, b, stepped } of decks) {
    if (stepped) continue;
    box(theban.paving, [(a[0] + b[0]) / 2, a[1] - 0.15, (a[2] + b[2]) / 2],
      [Math.abs(b[0] - a[0]) + 0.6, 0.3, Math.abs(b[2] - a[2]) + 2 * tread]);
  }
}

function footway({ box }, link) {
  // Paving along the foot of the rock to the stair.
  for (const [i, { a, b }] of link.decks.slice(0, link.approach).entries()) {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    box(i % 2 ? theban.paving : "#c9a983", [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.22, (a[2] + b[2]) / 2],
      [Math.abs(b[0] - a[0]) + 1.3 * Math.abs(b[2] - a[2]) / length + 0.02, 0.44,
        Math.abs(b[2] - a[2]) + 1.3 * Math.abs(b[0] - a[0]) / length + 0.02]);
  }
}

const stairs = (kit, link, night) => link.giant ? buildGiantStair(kit, link) : terracedRock(kit, link, night);

export function buildAttica(kit, link, night, open) {
  if (link.carved) return buildCarvedWay(kit, link);
  if (link.rise === 0) return street(kit, link, night);
  if (link.stair) {
    footway(kit, link);
    const { key, halfSpan, giant } = link.via;
    return stairs(kit, { ...link, ...link.stair, key, halfSpan, giant }, night);
  }
  if (link.flights) return stairs(kit, link, night);
  const { rock, quad, cylinder, box } = kit;
  const random = samples(0, link.key);
  const roll = random("rubble"), thyme = random("thyme");
  const cuts = crag(kit, link, random("faults"), open);
  for (const [i, [x, y, z]] of link.ends.entries()) {
    const { cut, front } = cuts[i];
    const clear = depth => !link.ends.some(([a, , c]) => Math.abs(x - a) < .85 && Math.abs(c - depth) < .85);
    if (roll(i, 8) > 0.67 && clear(z - 1.79)) {
      const h = 0.47 + roll(i) * 1.25, d = 0.57 + roll(i, 4) * 0.42;
      rock(limestone[i % limestone.length], [x, y + h * 0.4, z - 1.79], [0.81, h, d], undefined, 1, roll(i));
    }
    if (!i || i === link.decks.length) continue;
    const foot = (j, side) => [x, y, z + side * (0.82 + 0.33 * roll(i, j))];
    for (const side of [-1, 1]) {
      const [u, v, w] = foot(side, side);
      if (roll(i, side) > 0.69) scrub(kit, u, v, w, thyme, i * side);
      if (roll(i, 3 * side) > 0.71)
        rock(theban.crag, [u, v + 0.041, w], [0.22, 0.17, 0.23], undefined, 0.91, i);
    }
    for (let k = 0; k < 3; k++) {
      const u = roll(i, 12 + k), v = roll(i, 21 + k), w = z - 0.87 + v * 1.74;
      const d = u * 0.086, h = y + 0.003;
      const [bx, by] = link.ends[i + 1], tip = h + d * (by - y) / (bx - x);
      quad(k % 2 ? "#e2b582" : "#ce9f71", [[x, h, w], [x + d, tip, w + 0.012], [x + d, tip, w], [x, h, w - 0.015]]);
    }
    if (i > 5 && i < link.decks.length - 4 && roll(i, 71) > 0.79 && clear(cut[3][2])) {
      const [u, v, w] = cut[3];
      rock(stone("#9e765a"), [u, v - 0.26, w], [1.14, 0.94, 0.81], undefined, 1.03, i);
      scrub(kit, u, v + 0.17, w + 0.12, thyme, i + 60);
    }
    if (i % 2 && roll(i, 69) > 0.35) {
      const w = z + front + 0.28;
      rock(stone("#89635d"), [x, y - 1.32, w], [1.17, 1.37, 0.96], undefined, 1.05, i);
      if (roll(i, 70) > 0.48) scrub(kit, x, y - 0.71, w, thyme, i * 12);
    }
    if ((i === 3 || i === 37) && roll(i, 34) > 0.39) {
      const h = 2.46 + roll(i) * 2.09, w = z - 1.57;
      cylinder("#553d37", [x, y - 0.06, w], h * 0.49, 0.09, 0.053);
      for (let j = 0; j < 4; j++)
        cylinder(["#254640", "#355746", "#4a683d", "#667841"][j], [x, y + h * (0.18 + j * 0.156), w],
          h * 0.36, 0.35 - j * 0.049, 0.03, undefined, 1, 8);
    }
  }
  if (/festival|colonus|eleusis-lower-precinct\/greek-road-barley-track/.test(link.key)) {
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
