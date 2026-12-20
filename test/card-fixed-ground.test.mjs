import { expect, it } from "vitest";
import { gateway } from "../v2/card-game/landscape/gateways.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { joinSites, worldTrails } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { countryside } from "../v2/card-game/landscape/countryside.mjs";
import { theban, effects } from "../v2/card-game/shore-materials.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";

function survey(pairs) {
  const joins = pairs.map(([a, b]) => ({ route: joinSites(routeSite(a), routeSite(b)) }));
  const origin = joins[0].route.origin;
  const ground = countryside(joins, origin, 17);
  const quads = new Set();
  for (const { material, vertices } of buildTerrain(ground.draw)) {
    const data = Buffer.from(vertices.buffer, vertices.byteOffset, vertices.byteLength);
    for (let i = 0; i < data.length; i += 216)
      quads.add(material + "/" + data.toString("base64", i, i + 216));
  }
  const blocked = ([x, y, z]) => {
    const [a, b, c] = origin;
    return ground.blocked(x - a, x - a, y - b, y - b + 1.7, z - c, z - c);
  };
  return { quads, blocked };
}

it.each([
  ["greek-pherae", "greek-pagasae", "greek-thetis"],
  ["greek-argive-jury", "greek-mycenae-palace", "greek-argive-farm"],
  ["greek-delphi", "greek-ion-court", "greek-oeta"],
])("keeps all world vertices, colors, plants and clearance at %s when switching roads", (hub, a, b) => {
  const single = survey([[a, hub]]);
  const both = survey([[a, hub], [b, hub]]);
  const reverse = survey([[hub, b], [hub, a]]);
  expect(single.quads.size).toBeGreaterThan(500);
  expect(both.quads.size).toBe(reverse.quads.size);
  expect([...single.quads].every(q => both.quads.has(q))).toBe(true);
  expect([...reverse.quads].every(q => both.quads.has(q))).toBe(true);
  const branch = [...worldTrails()].find(r => [r.from, r.to].includes(hub) && [r.from, r.to].includes(b));
  expect(branch.points.every(single.blocked)).toBe(true);
  expect(branch.points.every(reverse.blocked)).toBe(true);
});

it.each(["argos-palace", "argos-tomb", "mycenae-palace", "argive-farm", "argive-jury"])(
  "preserves the rear facade at %s when a distant trail passes behind it", async name => {
    const site = routeSite("greek-" + name);
    const style = { id: site.id, seed: 17 };
    const count = ({ rooms }, deepest = -Infinity) => {
      const data = rooms.find(room => room.current).part.vertices;
      let vertices = 0;
      for (let i = 0; i < data.length; i += 7)
        if (Math.abs(data[i]) <= 3 && data[i + 1] > 1 && data[i + 2] <= -2.6 && data[i + 2] >= deepest) vertices++;
      return vertices;
    };
    const plain = await prepareRealm(site, style);
    const expected = count(plain);
    expect(expected).toBeGreaterThan(0);
    for (const { from, to } of worldTrails()) {
      if (from !== site.id && to !== site.id) continue;
      const other = routeSite(from === site.id ? to : from);
      const walk = { route: joinSites(other, site), source: { id: other.id, seed: 17 } };
      // A road out through the place's gate runs on behind it, so only the gate's own building must stand.
      const gate = gateway(from, to)?.z;
      const deepest = gate === undefined ? -Infinity : gate - 1.4;
      expect(count(await prepareRealm(site, style, walk), deepest)).toBe(gate === undefined ? expected : count(plain, deepest));
    }
  },
);

it("lays no road between two places that are not roads and keeps the surrounding meadow and trees in place", () => {
  const route = joinSites(routeSite("greek-argive-jury"), routeSite("greek-argive-farm"));
  const { points } = [...worldTrails()].find(({ from, to }) =>
    [from, to].includes(route.a.id) && [from, to].includes(route.b.id));
  const { draw } = countryside([{ route, phase: 2 }], route.origin, 17, [points[0]]);
  const seen = new Map();
  buildTerrain(kit => {
    let phase = 0;
    draw({
      ...kit,
      phase(value) { phase = value; },
      quad(material, vertices, uv, ...rest) {
        if (material.effect === theban.meadow.effect && (uv[0] >= 0 || uv[2] >= 0))
          throw Error("Meadow is missing its world tint");
        if (!seen.has(material.effect)) seen.set(material.effect, new Set());
        seen.get(material.effect).add(phase);
        kit.quad(material, vertices, uv, ...rest);
      },
    });
  });
  // Neither place is a road, so no road with kerbs is laid between them: the walk crosses the
  // field, paved only where it runs over a stage's own ground.
  expect(seen.get(theban.masonry.effect)).toBeUndefined();
  expect(seen.get(theban.meadow.effect)).toEqual(new Set([0, 2]));
  expect(seen.get(effects.foliage)).toEqual(new Set([0, 2]));
});
