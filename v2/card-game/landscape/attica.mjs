import { samples } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

// Left to right along the exposed face. Gateways, shops and house interiors stay level.
const cuts = new Map();
function ridge(...places) {
  for (let i = 1; i < places.length; i++) {
    const [a, h, z] = places[i - 1], [b, y, d] = places[i];
    cuts.set("greek-" + a + "/greek-" + b, { rise: y - h, depth: d - z });
  }
}

ridge(["piraeus", 0, 0], ["road-athens-piraeus", 1.41, -1], ["city-road-fork", 3.07, -2.3]);
ridge(["road-saronic", 1.16, 1.4], ["piraeus", 0, 0]);
ridge(["north-gate", 3.22, -2.6], ["road-athens-marathon", 2.13, -1], ["marathon", 0.39, 0]);
ridge(["north-gate", 3.22, -2.6], ["assembly", 4.7, -3.8]);
ridge(["athens", 3.07, -2.3], ["acropolis", 5.4, -3.6], ["areopagus", 4.04, -2.12]);
ridge(["festival", 3.58, -2.67], ["acropolis", 5.4, -3.6]);
ridge(["road-cithaeron-eleusis", 4.16, -4], ["eleusis", 2.28, -2.5], ["road-athens-eleusis", 1.49, -1.2], ["athens", 3.07, -2.3]);
ridge(["eleusis", 2.28, -2.5], ["eleusis-lower-precinct", 0.7, -1.1], ["attic-farm", 1.78, 0.25], ["colonus", 3.25, -0.48], ["road-isthmian-grove", 2.11, -1.83]);
ridge(["attic-farm", 1.78, 0.25], ["wine-press", 2.86, 1.59], ["acharnae", 1.76, 0.09], ["bird-wilderness", 3.43, -1.55]);

export function atticaLink(a, b) {
  if (!a.startsWith("greek-") || !b.startsWith("greek-")) return;
  const sign = cuts.has(a + "/" + b) ? 1 : -1;
  const key = sign > 0 ? a + "/" + b : b + "/" + a;
  const cut = cuts.get(key);
  if (!cut) return;
  const halfSpan = 4.84 + Math.abs(cut.rise) * 0.91;
  return {
    form: "cliff", key, sign, halfSpan, width: 2 * halfSpan + 10.3,
    rise: cut.rise * sign, depth: cut.depth * sign,
  };
}

export function cliffWalk(link, center, y, z) {
  const { halfSpan, sign, key } = link;
  const random = samples(0, key)("shelf");
  const rise = sign * link.rise, depth = sign * link.depth;
  const bends = random(0) > 0.5 ? 1 : -1;
  const ends = [], decks = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, u = smoothStep(t), angle = t * Math.PI;
    const bulge = Math.sin(angle) ** 2;
    const sweep = 1.87 + bends * 1.27 * Math.sin(2 * angle);
    const b = [center + halfSpan * (2 * t - 1), y + (u - 0.5) * rise, z + (u - 0.5) * depth + bulge * sweep];
    if (i) decks.push({ a: ends.at(-1), b, stepped: false });
    ends.push(b);
  }
  return { center, y, z, ends, decks };
}

export function buildAttica({ quad }, link) {
  for (const { a, b } of link.decks) {
    const offset = ([x, y, z], height, depth) => [x, y + height, z + depth];
    const strip = (color, h, d, j, e) =>
      quad(color, [offset(a, h, d), offset(b, h, d), offset(b, j, e), offset(a, j, e)]);
    strip("#d6ab7a", 0, -1.47, 0, 1.36);
    strip("#bd8b6d", 0, -1.47, 5.8, -2.6);
    strip("#754e51", 0, 1.36, -8, 2);
  }
}
