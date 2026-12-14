import { expect, it } from "vitest";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { hasRelic, relicModel } from "../v2/card-game/black-pond/ink/relics.mjs";

const point = p => p.length === 3 && p.every(Number.isFinite);
const paint = /^#[0-9a-f]{6}$/u;
for (const pack of ["greek-drama", "elysium"]) {
  const ids = Object.keys(packThings).filter(id => packThings[id].packId === pack);
  it("models every " + pack + " item with a solid, strokes and a local grip", () => {
    expect(ids.length).toBeGreaterThan(0);
    const seen = new Set();
    for (const id of ids) {
      expect(hasRelic(id), id).toBe(true);
      const { triangles, paths, grip } = relicModel(id);
      expect(point(grip), id).toBe(true);
      expect(paths.length, id).toBeGreaterThan(1);
      expect(paths.every(({ points, color, width }) =>
        points.length > 1 && points.every(point) && paint.test(color) && width > 0), id).toBe(true);
      const points = triangles.flatMap(t => t.slice(0, 3));
      expect(points.every(point), id).toBe(true);
      for (const i of [0, 1, 2]) {
        const values = points.map(p => p[i]);
        const lo = Math.min(...values), hi = Math.max(...values);
        expect(lo, id).toBeGreaterThanOrEqual(i === 1 ? -1e-6 : -.53);
        expect(hi, id).toBeLessThanOrEqual(i === 1 ? 1.04 : .53);
        expect(grip[i], id).toBeGreaterThanOrEqual(lo - 1e-6);
        expect(grip[i], id).toBeLessThanOrEqual(hi + 1e-6);
      }
      if (seen.has(packThings[id].art)) continue;
      seen.add(packThings[id].art);
      const edges = new Map();
      for (const [a, b, c, color] of triangles) {
        if (!paint.test(color)) throw Error(id + " pigment");
        const [x, y, z] = b.map((v, i) => v - a[i]);
        const [r, s, t] = c.map((v, i) => v - a[i]);
        if (Math.hypot(y*t-z*s, z*r-x*t, x*s-y*r) < 1e-10) throw Error(id + " collapsed face");
        for (const [p,q] of [[a,b],[b,c],[c,a]]) {
          const sign = String(p) < String(q) ? 1 : -1;
          const key = (sign === 1 ? [p,q] : [q,p]).join("|");
          edges.set(key, (edges.get(key) ?? 0) + sign);
        }
      }
      expect([...edges.values()].every(count => count === 0), id).toBe(true);
    }
  });
}

it("matches generated frontier models to their authored originals", () => {
  const originals = new Map(Object.entries(packThings).filter(([id]) =>
    /^elysium-\w+-token$/u.test(id)).map(([id, thing]) => [thing.art, id]));
  const checked = new Set();
  for (const [id, thing] of Object.entries(packThings)) {
    if (!id.startsWith("elysium-frontier-relic-")) continue;
    checked.add(thing.art);
    expect(relicModel(id)).toEqual(relicModel(originals.get(thing.art)));
  }
  expect(checked.size).toBe(4);
  for (const id of ["lamp", "elysium-frontier-relic-999", "greek-unknown", "constructor"]) {
    expect(hasRelic(id)).toBe(false);
    expect(relicModel(id)).toBeNull();
  }
});

it("keeps the hems and ink attached to the folds on the linen and bronze star chart", () => {
  for (const id of ["greek-shelter-blanket", "greek-ion-weaving", "elysium-star-chart"]) {
    const { paths, triangles } = relicModel(id);
    const vertices = new Set(triangles.flatMap(t => t.slice(0, 3).map(String)));
    const hem = paths[0].points;
    expect(hem.every(p => vertices.has(String(p))), id).toBe(true);
    const z = hem.map(p => p[2]);
    expect(Math.max(...z) - Math.min(...z), id).toBeGreaterThan(.12);
  }
});
