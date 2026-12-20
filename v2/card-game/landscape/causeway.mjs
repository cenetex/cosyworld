import { samples } from "./relief.mjs";

const solar = { deck: "#efc396", edge: "#d79a77", under: "#b9806f", rail: "#fae3ae", post: "#e8a477", railHeight: 0.7 };
// A harbour mole: grey-gold dressed stone on piers in the sea, with a low parapet.
export const harbourStone = { deck: "#d2b993", edge: "#ad9273", under: "#7f6f63", rail: "#e2cfa6", post: "#b6956f", railHeight: 0.46 };
const half = 1.3, thick = 0.36;

// A stone walk between two Solar terraces: a paved deck at path height with a
// balustrade on both sides and piers dropping into the cloud sea. Over a
// terrace floor only the deck is laid, just under the pavers, so the walk stays
// supported where the room is trimmed at a crossing.
export function causeway({ quad, beam, cylinder, box }, road, seed, overFloor, level, ground, stone = solar) {
  const { deck, edge, under, rail, post, railHeight } = stone;
  const { points } = road;
  const roll = samples(seed, road.key)("causeway");
  let last = null, run = 0;
  for (const [i, p] of points.entries()) {
    const a = points[i - 1] ?? p, b = points[i + 1] ?? p;
    const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz) || 1;
    const nx = -dz / length, nz = dx / length;
    const at = (d, h) => [p[0] + nx * d, p[1] + h, p[2] + nz * d];
    const here = {
      p, over: overFloor(p),
      top: [at(-half, -0.012), at(-half * 0.35, -0.01), at(half * 0.35, -0.01), at(half, -0.012)],
      low: [at(-half, -thick), at(half, -thick)],
      keel: at(0, -thick - 0.55),
      rails: [at(-half + 0.1, 0), at(half - 0.1, 0)],
    };
    if (last) {
      const shade = 0.9 + 0.12 * roll(i);
      for (let k = 0; k < 3; k++)
        quad(deck, [last.top[k], last.top[k + 1], here.top[k + 1], here.top[k]], undefined, k === 1 ? shade : shade * 0.94);
    }
    if (last && !(here.over && last.over)) {
      quad(edge, [last.low[0], last.top[0], here.top[0], here.low[0]], undefined, 0.82);
      quad(edge, [last.top[3], last.low[1], here.low[1], here.top[3]], undefined, 0.74);
      quad(under, [last.low[0], here.low[0], here.keel, last.keel], undefined, 0.6);
      quad(under, [here.low[1], last.low[1], last.keel, here.keel], undefined, 0.52);
      for (const s of [0, 1]) {
        const from = last.rails[s], to = here.rails[s];
        beam(rail, [from[0], from[1] + railHeight, from[2]], [to[0], to[1] + railHeight, to[2]], 0.15);
        beam(post, [from[0], from[1] + 0.1, from[2]], [to[0], to[1] + 0.1, to[2]], 0.12);
      }
      run += Math.hypot(p[0] - last.p[0], p[2] - last.p[2]);
      if (run > 0.55) {
        run = 0;
        for (const r of here.rails) box(post, [r[0], r[1] + railHeight / 2, r[2]], [0.13, railHeight - 0.1, 0.13]);
      }
      if (i % 9 === 4) {
        const foot = Math.min(level - 4, ground(p) - 0.5), top = p[1] - thick - 0.3;
        if (foot < top - 0.5) {
          cylinder(under, [p[0], foot, p[2]], top - foot, 0.62, 0.42, undefined, 0.7, 8);
          cylinder(edge, [p[0], top - 0.2, p[2]], 0.5, 0.42, 0.9, undefined, 0.85, 8);
        }
      }
    }
    last = here;
  }
}
