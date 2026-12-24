import { samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

const giantRise = 0.96, stepsPerGiant = 6, tread = 0.32;
const depths = [1.2, 1.8], lip = 0.9, cut = 0.75, apron = 1;
const corridor = 1.45, first = 4.45, lean = 0.58, turn = 0.38, reach = 0.8, out = 0.6, crest = 0.8, rear = 1.75;
const leftEnd = 2.95, stagger = 0.42, proud = 4.4, plinth = 3.45, behind = 2.35;
const face = "#8c675c", shade = "#6b4f56", top = "#d9be96", edge = "#f3e3bd";
const stone = "#cfb28d", tred = "#efdfb9", worn = "#e2cca3", rock = "#8d6d66";

export function giantStair(link, center, y, z) {
  const { halfSpan: r, sign } = link;
  const rise = sign * link.rise, depth = sign * link.depth;
  const side = rise > 0 ? 1 : -1;
  const low = y - Math.abs(rise) / 2, lowZ = z - side * depth / 2, highZ = z + side * depth / 2;
  const giants = Math.max(2, Math.round(Math.abs(rise) / giantRise));
  const height = Math.abs(rise) / giants, riser = height / stepsPerGiant, run = stepsPerGiant * tread;
  const faces = Array(giants);
  faces[giants - 1] = highZ + lip;
  for (let k = giants - 2; k >= 0; k--) faces[k] = faces[k + 1] + depths[k % 2];
  const drift = Math.max(0, Math.min(lean, (2 * r - first - run - apron) / Math.ceil(giants / 2)));
  const flights = faces.map((_, k) => ({ a: first + drift * Math.floor(k / 2) + (k % 2) * (run + drift) - r, d: k % 2 ? -1 : 1 }));
  const points = [[-r, 0, lowZ]], steps = [];
  const to = (u, h, d, stepped = false) => {
    const [a, b, c] = points.at(-1);
    const length = Math.hypot(u - a, h - b, d - c);
    if (length < 1e-6) return;
    const count = stepped ? 1 : Math.max(1, Math.ceil(length / 0.8));
    for (let i = 1; i <= count; i++) {
      points.push([a + (u - a) * i / count, b + (h - b) * i / count, c + (d - c) * i / count]);
      steps.push(stepped);
    }
  };
  const hairpin = (u, h, d, near, far, bulge = reach) => {
    const mid = (near + far) / 2;
    for (let i = 1; i <= 7; i++) {
      const angle = Math.PI * i / 7;
      to(u + d * bulge * Math.sin(angle), h, mid + (near - mid) * Math.cos(angle));
    }
  };
  const front = faces[0] + out;
  const swing = front - 3.5;
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    to(-r + corridor * smoothStep(Math.min(1, 2 * t)), 0, lowZ + (swing - lowZ) * t);
  }
  to(corridor + 1.5 - r, 0, front);
  let join = 0, level = 0;
  for (const [k, { a, d }] of flights.entries()) {
    const inside = faces[k] - turn;
    const last = flights[k - 1];
    if (last) {
      to(a, level, faces[k - 1] - turn);
      hairpin(a, level, last.d, faces[k - 1] - turn, inside);
    } else {
      to(a - 0.9, level, faces[0] + out);
      join = points.length - 1;
      to(a - 0.15, level, inside);
      to(a, level, inside);
    }
    for (let s = 1; s <= stepsPerGiant; s++) to(a + d * s * tread, level + s * riser, inside, true);
    level += height;
  }
  const { a, d } = flights.at(-1), end = a + d * run;
  hairpin(end, level, d, faces.at(-1) - turn, faces.at(-1) - rear, crest);
  to(r - 0.2, level, highZ - 0.3);
  to(r, level, highZ);
  const ends = points.map(([u, h, d]) => [center + side * u, low + h, d]);
  const decks = steps.map((stepped, i) => ({ a: ends[i], b: ends[i + 1], stepped }));
  if (side < 0) {
    ends.reverse();
    decks.reverse();
    for (const deck of decks) [deck.a, deck.b] = [deck.b, deck.a];
  }
  const bend = [center + side * (corridor - r), low, front];
  const plan = { low, height, riser, lowZ, highZ, side, faces, flights };
  return { center, y, z, ends, decks, flights: giants, rows: faces, join, bend, plan };
}

export function buildGiantStair({ box }, link) {
  const { plan, center, halfSpan: r, key } = link;
  const { low, height, riser, lowZ, highZ, side, faces, flights } = plan;
  const random = samples(0, key)("giant");
  const foot = -9, back = highZ - behind, summit = height * faces.length;
  const block = (colour, u0, u1, h0, h1, z0, z1) => box(colour,
    [center + side * (u0 + u1) / 2, low + (h0 + h1) / 2, (z0 + z1) / 2],
    [Math.abs(u1 - u0), h1 - h0, z1 - z0]);
  const pieces = (from, to, draw) => {
    const count = Math.ceil((to - from) / 1.5 - 1e-6);
    for (let i = 0; i < count; i++) draw(from + (to - from) * i / count, from + (to - from) * (i + 1) / count);
  };
  const ledge = (u0, u1, level, z0, z1, wall, lipped) => {
    block(wall, u0, u1, foot, level - 0.09, z0, z1);
    block(top, u0, u1, level - 0.09, level, z0, z1);
    if (!lipped) return;
    block(edge, u0, u1, level - 0.11, level, z1, z1 + 0.09);
    block(shade, u0, u1, level - 0.19, level - 0.11, z1 - 0.02, z1 + 0.012);
  };
  for (const [k, z1] of faces.entries()) {
    const level = height * (k + 1), z0 = faces[k + 1] ?? back, { a, d } = flights[k];
    const [n0, n1] = [a - d * apron, a + d * stepsPerGiant * tread].sort((p, q) => p - q);
    const left = Math.min(leftEnd + stagger * k - r, n0), right = r + proud;
    const veneer = Math.max(z1, plinth + 0.05 + 0.1 * (faces.length - 1 - k));
    const cuts = [...new Set([left, n0, n1, r, right])].filter(u => u >= left && u <= right).sort((p, q) => p - q);
    for (let i = 1; i < cuts.length; i++) pieces(cuts[i - 1], cuts[i], (u0, u1) => {
      if (u0 >= r - 1e-6) return ledge(u0, u1, level, Math.max(z0, plinth), veneer, face, true);
      if (u0 < n0 - 1e-6 || u1 > n1 + 1e-6) return ledge(u0, u1, level, z0, z1, face, true);
      ledge(u0, u1, level, z0, z1 - cut, shade, false);
      ledge(u0, u1, level - height, z1 - cut, z1, face, false);
    });
    block(edge, left - 0.08, left, level - 0.11, level, z0, z1 + 0.09);
    const floor = level - height;
    for (let s = 0; s < stepsPerGiant; s++) {
      const u0 = a + d * s * tread, u1 = u0 + d * tread, high = floor + (s + 1) * riser;
      const chip = u0 + d * (0.07 + 0.05 * random(k, s)), dip = 0.012 + 0.01 * random(k, s + 7);
      const low = high - riser * (0.35 + 0.3 * random(k, s + 13));
      block(stone, u0, u1, floor, high - 0.05, z1 - cut, z1 - 0.1);
      block(tred, u0, u1, high - 0.05, high, z1 - cut, z1 - 0.66);
      block(worn, u0, u1, high - 0.05, high - dip, z1 - 0.66, z1 - 0.1);
      block(stone, u0, chip, floor, low, z1 - 0.1, z1 + 0.01);
      block(stone, chip, u1, floor, high - 0.05, z1 - 0.1, z1 + 0.01);
      block(edge, chip, u1, high - 0.05, high, z1 - 0.1, z1 + 0.03);
    }
  }
  for (const [u0, u1] of [[0.9, 2.2], [2.2, 3.5]]) if (random(u0, 1) > 0.2)
    block(face, r - u1, r - u0 - 0.2, summit, summit + 0.22 + 0.16 * random(u0, 2), back + 0.05, back + 0.5);
  const front = faces[0] + out + 0.6, side0 = leftEnd - r;
  ledge(-r - 0.7, side0, 0, lowZ - behind, faces[0], face, false);
  ledge(-r - 0.7, r + 0.6, 0, faces[0], front, face, false);
  for (const [z0, z1] of [[-plinth, back], [faces.at(-1), plinth]])
    block(rock, r - 0.07, r + 0.01, foot, summit - 0.01, z0, z1);
}
