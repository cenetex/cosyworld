import { expect, it } from "vitest";
import { atticaLink, cliffWalk, buildAttica } from "../v2/card-game/landscape/attica.mjs";
import { realmPaths } from "../v2/card-game/realm-routes.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { collisionProbe } from "./helpers/realm-collision.mjs";

const climb = atticaLink("greek-athens", "greek-acropolis");
const down = { ...climb, key: "test/descent", rise: -climb.rise };
const stairs = [["climbing", climb], ["descending", down]];
const run = ({ a, b }) => Math.hypot(b[0] - a[0], b[2] - a[2]);

function built(link) {
  const walk = cliffWalk(link, 0, 0, 0), pieces = [];
  const [...batches] = buildTerrain(kit => {
    const record = shape => (material, center, size, ...rest) => {
      pieces.push({ shape, center, size });
      kit[shape](material, center, size, ...rest);
    };
    buildAttica({ ...kit, box: record("box"), rock: record("rock") }, { ...link, ...walk }, false);
  });
  return { walk, pieces, hit: collisionProbe({ rooms: [], batches }) };
}

function runs(decks) {
  const out = [];
  for (const deck of decks) {
    if (out.at(-1)?.stepped !== deck.stepped) out.push({ stepped: deck.stepped, decks: [] });
    out.at(-1).decks.push(deck);
  }
  return out;
}

const grounded = boxes => {
  const span = ({ center, size }) => center.map((c, i) => [c - size[i] / 2, c + size[i] / 2]);
  const all = boxes.map(span), floor = Math.min(...all.map(s => s[1][0]));
  const reached = new Set(all.keys().filter(i => all[i][1][0] < floor + 0.5));
  for (const i of reached) all.forEach((other, j) => {
    if (!reached.has(j) && other.every(([lo, hi], k) => lo <= all[i][k][1] + 0.02 && hi >= all[i][k][0] - 0.02)) reached.add(j);
  });
  return boxes.filter((_, i) => !reached.has(i));
};

it("cuts a giant stair only where the data asks for one", () => {
  const giant = [...realmPaths.values()].filter(({ from, to }) => atticaLink(from, to)?.giant);
  expect(giant.map(({ from, to }) => [from, to].sort().join("/"))).toEqual(["greek-acropolis/greek-athens"]);
  expect(atticaLink("greek-festival", "greek-acropolis").via.giant).toBe(true);
});

it.each(stairs)("steps a %s giant stair six to a giant step, with landings to stand on", (_, link) => {
  const { walk } = built(link);
  const steps = walk.decks.filter(d => d.stepped);
  const riser = Math.abs(link.rise) / steps.length;
  expect(riser).toBeGreaterThan(0.14);
  expect(riser).toBeLessThan(0.18);
  for (const step of steps) {
    expect(Math.abs(step.b[1] - step.a[1])).toBeCloseTo(riser);
    expect(run(step)).toBeGreaterThanOrEqual(0.32 - 1e-9);
  }
  expect(riser * 6).toBeGreaterThan(0.85);
  expect(riser * 6).toBeLessThan(1.1);
  const parts = runs(walk.decks);
  for (const [i, part] of parts.entries()) {
    if (part.stepped) {
      expect(part.decks.length % 6).toBe(0);
      expect(part.decks.length).toBeLessThanOrEqual(12);
    } else if (i && i < parts.length - 1)
      expect(part.decks.reduce((sum, d) => sum + run(d), 0)).toBeGreaterThan(1.2);
  }
});

it.each(stairs)("keeps the walker's feet on the %s giant stair, with giant steps beside it", (_, link) => {
  const { walk, hit } = built(link);
  const riser = Math.abs(link.rise) / walk.decks.filter(d => d.stepped).length;
  for (const { a, b } of walk.decks) for (const t of [0.25, 0.5, 0.75]) {
    const [x, y, z] = a.map((n, i) => n + (b[i] - n) * t);
    expect(hit([x, y + riser / 2 + 0.06, z], [x, y - riser / 2 - 0.06, z]), `floor at ${[x, y, z]}`).toBeDefined();
    expect(hit([x, y + riser / 2 + 0.08, z], [x, y + 1.7, z]), `headroom at ${[x, y, z]}`).toBeUndefined();
  }
  const steps = walk.decks.filter(d => d.stepped), { a, b } = steps[8];
  const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
  const height = z => hit([x, y + 2, z], [x, y - 2, z])?.[1];
  expect(height(a[2] - 1.2) - height(a[2] + 1.2)).toBeGreaterThan(0.8);
});

it.each(stairs)("runs every giant step of the %s stair as one ledge, eight metres or more", (_, link) => {
  const { walk, pieces } = built(link);
  const { faces, low, height } = walk.plan;
  for (const [k, face] of faces.entries()) {
    const spans = pieces
      .filter(({ center, size }) => Math.abs(center[1] + size[1] / 2 - low - height * (k + 1)) < 1e-6 && center[2] + size[2] / 2 >= face - 0.8)
      .map(({ center, size }) => [center[0] - size[0] / 2, center[0] + size[0] / 2])
      .sort((a, b) => a[0] - b[0]);
    let longest = 0, from = spans[0][0], to = from;
    for (const [a, b] of spans) {
      if (a > to + 0.02) from = a;
      to = Math.max(to, b);
      longest = Math.max(longest, to - from);
    }
    expect(longest, `giant step ${k + 1}`).toBeGreaterThanOrEqual(8);
  }
});

it.each(stairs)("leaves nothing hanging on the %s giant stair", (_, link) => {
  expect(grounded(built(link).pieces)).toEqual([]);
});

const reach = ({ center, size }, across, below, above) =>
  center.map((c, i) => i === 1 ? [c - size[1] * below, c + size[1] * above] : [c - size[i] * across, c + size[i] * across]);

it("rests every rock of a terraced stair against solid stone, not on a tapered rock", () => {
  const { pieces } = built(atticaLink("greek-acropolis", "greek-areopagus"));
  const masses = pieces.filter(p => p.shape === "box").map(p => reach(p, 0.5, 0.5, 0.5));
  const rocks = pieces.filter(p => p.shape === "rock");
  expect(rocks.length).toBeGreaterThan(0);
  for (const rock of rocks) {
    const core = reach(rock, 0.34, 0.56, 0.26);
    expect(masses.some(mass => mass.every(([lo, hi], k) => lo <= core[k][1] && hi >= core[k][0])), `rock at ${rock.center}`).toBe(true);
  }
});
