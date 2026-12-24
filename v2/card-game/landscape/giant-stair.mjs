import { theban } from "../shore-materials.mjs";
import { samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

const giantRise = 0.96, stepsPerGiant = 6, giantsPerLanding = 2;
const tread = 0.32, landing = 1.2, rowGap = 3;
const turnReach = 0.8, inset = turnReach + 0.05, gate = 1.4;
const half = 0.6, front = 0.8, back = 1, rearDeep = 4;
const tones = ["#b08473", "#bd927c", "#c59d81", "#a97c70"];
const seam = "#755460";

export function giantStair(link, center, y, z) {
  const { halfSpan: r, sign } = link;
  const rise = sign * link.rise, depth = sign * link.depth;
  const side = rise > 0 ? 1 : -1;
  const low = y - Math.abs(rise) / 2, lowZ = z - side * depth / 2, highZ = z + side * depth / 2;
  const giants = Math.max(4, Math.round(Math.abs(rise) / giantRise));
  const height = Math.abs(rise) / giants, riser = height / stepsPerGiant;
  const outer = Math.floor(giants / 4), shape = [outer, giants - 2 * outer, outer];
  const lengths = shape.map(n => tread / 2 + n * stepsPerGiant * tread + Math.floor((n - 1) / giantsPerLanding) * landing);
  const rows = shape.map((_, k) => highZ + (shape.length - 1 - k) * rowGap);
  const plan = { low, height, riser, soffit: height * (giants - outer - 2), rows, lowZ, highZ, side, treads: [], spans: [], turns: [] };
  const points = [[-r, 0, lowZ]], steps = [];
  const add = (u, h, d, stepped = false) => {
    points.push([u, h, d]);
    steps.push(stepped);
  };
  const to = (u, h, d) => {
    const [a, b, c] = points.at(-1);
    if (Math.hypot(u - a, h - b, d - c) < 1e-6) return;
    const count = Math.max(1, Math.ceil(Math.abs(u - a) / 0.8));
    for (let i = 1; i <= count; i++) add(a + (u - a) * i / count, b + (h - b) * i / count, c + (d - c) * i / count);
  };
  const top = r - inset, foot = top - lengths[0];
  const join = 10, clear = 2 * gate;
  for (let i = 1; i <= join; i++) {
    const t = i / join;
    add(-r + clear * t, 0, lowZ + (rows[0] - lowZ) * smoothStep(Math.min(1, 1.25 * t)));
  }
  to(foot, 0, rows[0]);
  let level = 0, u = foot;
  for (const [k, count] of shape.entries()) {
    const d = k % 2 ? -1 : 1, row = rows[k];
    let at = u + d * tread / 2;
    plan.spans.push({ k, u0: u, u1: at, floor: level, flat: true });
    for (let j = 0; j < count; j++) {
      if (j && j % giantsPerLanding === 0) {
        plan.spans.push({ k, u0: at, u1: at + d * landing, floor: level, flat: true });
        at += d * landing;
      }
      plan.spans.push({ k, u0: at, u1: at + d * stepsPerGiant * tread, floor: level });
      to(at - d * tread / 2, level, row);
      for (let s = 1; s <= stepsPerGiant; s++) {
        add(at - d * tread / 2 + d * s * tread, level + s * riser, row, true);
        plan.treads.push({ k, u0: at + d * (s - 1) * tread, d, floor: level, top: level + s * riser });
      }
      at += d * stepsPerGiant * tread;
      level += height;
    }
    u += d * lengths[k];
    if (k === shape.length - 1) break;
    to(u, level, row);
    const mid = (row + rows[k + 1]) / 2;
    for (let i = 1; i <= 7; i++) {
      const a = Math.PI * i / 7;
      add(u + d * turnReach * Math.sin(a), level, mid + (row - mid) * Math.cos(a));
    }
    plan.turns.push({ u, d, level, near: row, far: rows[k + 1] });
  }
  to(r, level, highZ);
  const ends = points.map(([u, h, d]) => [center + side * u, low + h, d]);
  const decks = steps.map((stepped, i) => ({ a: ends[i], b: ends[i + 1], stepped }));
  if (side < 0) {
    ends.reverse();
    decks.reverse();
    for (const deck of decks) [deck.a, deck.b] = [deck.b, deck.a];
  }
  const bend = [center - side * r, low, rows[0]];
  return { center, y, z, ends, decks, flights: shape.length, rows, join, bend, plan };
}

export function buildGiantStair({ box }, link) {
  const { plan, center, halfSpan: r, key } = link;
  const { low, height, rows, side, riser } = plan;
  const random = samples(0, key)("giant");
  const foot = -9;
  const block = (material, u0, u1, h0, h1, z0, z1, light) => box(material,
    [center + side * (u0 + u1) / 2, low + (h0 + h1) / 2, (z0 + z1) / 2],
    [Math.abs(u1 - u0), h1 - h0, z1 - z0], undefined, light);
  const giant = (u0, u1, top, z0, z1, n, bottom = foot) => {
    const [a, b] = u0 < u1 ? [u0, u1] : [u1, u0];
    const over = z0 < rows[0] - half - 0.01 && top > plan.soffit + 0.01;
    if (over && a < gate - r && b > gate - r) {
      giant(a, gate - r, top, z0, z1, n, bottom);
      giant(gate - r, b, top, z0, z1, n, bottom);
      return;
    }
    const under = over && b <= gate - r ? Math.max(bottom, plan.soffit) : bottom;
    for (let h = top, course = 0; h > under + 0.01; h -= height, course++) {
      const floor = course > 2 ? under : Math.max(under, h - height);
      const proud = course ? 0 : 0.05;
      block(tones[(n + course) % tones.length], a + 0.012, b - 0.012, floor, h, z0, z1 + proud);
      if (course < 3) block(seam, a, b, h - 0.05, h - 0.02, z1 - 0.02, z1 + proud + 0.006);
      if (course > 2) break;
    }
  };
  for (const [n, { k, u0, u1, floor, flat }] of plan.spans.entries()) {
    const row = rows[k], rear = k === rows.length - 1 ? rearDeep : back;
    giant(u0, u1, floor, row - half, row + half + front, n);
    giant(u0, u1, flat ? floor : floor + height, row - half - rear, row - half, n + 1);
    giant(u0, u1, floor, row - half, row + half, n + 2);
    if (flat) block(theban.paving, u0, u1, floor, floor + 0.004, row - half, row + half);
  }
  for (const [i, { k, u0, d, floor, top }] of plan.treads.entries()) {
    const row = rows[k], u1 = u0 + d * tread, nose = 0.06 + 0.07 * random(i);
    for (const s of [-1, 1])
      block(theban.marble, u0, u1, floor, top, row + (s < 0 ? -half : 0.3), row + (s < 0 ? -0.3 : half));
    const worn = top - 0.012 - 0.012 * random(i, 1);
    block(theban.paving, u0, u0 + d * nose, floor, worn - riser / 4, row - 0.3, row + 0.3);
    block(theban.paving, u0 + d * nose, u1, floor, worn, row - 0.3, row + 0.3);
  }
  for (const [n, { u, d, level, near, far }] of plan.turns.entries()) {
    giant(u, u + d * (turnReach + 0.25), level, far - half - (n ? rearDeep : back), near + half + front, n + 2);
    block(theban.paving, u, u + d * (turnReach + 0.2), level - 0.03, level + 0.004, far - half, near + half);
  }
  const start = plan.spans[0].u1, level = plan.treads.at(-1).top;
  giant(-r - 0.7, start, 0, plan.lowZ - half - back, rows[0] + half + front, 1);
  for (let z = plan.lowZ, i = 0; z < rows[0]; z += 0.9, i++)
    block(theban.paving, -r - 0.6, -r + 1.5, -0.05, 0.004 + 0.001 * (i % 2), z - 0.43, z + 0.43);
  for (let a = -r + 1.5; a < start - 0.1; a += 1.1)
    block(theban.paving, a, Math.min(start, a + 1.07), -0.05, 0.004, rows[0] - half, rows[0] + half);
  const last = plan.spans.at(-1).u1, summit = rows.at(-1);
  giant(last, r, level, summit - half - rearDeep, summit + half + front, 0);
  for (let a = last, i = 0; a < r - 0.1; a += 1.1, i++) {
    block(theban.paving, a, Math.min(r, a + 1.07), level - 0.05, level + 0.004, summit - half, summit + half);
    if (random(i, 3) > 0.3)
      block(tones[i % tones.length], a + 0.1, a + 0.8, level, level + 0.22 + 0.16 * random(i, 4), summit - half - 1.3, summit - half - 0.85);
  }
}
