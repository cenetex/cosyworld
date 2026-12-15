import { expect, it } from "vitest";
import { exits } from "../v2/card-game/rules.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { realmPlaces, realmPaths, joinSites, previewSign } from "../v2/card-game/realm-routes.mjs";
import { sceneLink } from "../v2/card-game/shore-scenes.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { walkMs, travelMs } from "../v2/card-game/shore-route.mjs";

const world = createWorld({ opening: true, seed: 143 });
const site = id => realmSite({ id, world, painting: backdrop(id, world), traveler: "vale" });
const shared = (a, b) => a.region === b.region && !a.region.streamed && sceneLink(a.id, b.id);

it("gives different destinations different walks from the same junction", () => {
  let checked = 0;
  for (const id of realmPlaces) {
    const a = site(id);
    if (!a || !entityActive(world, id)) continue;
    const ways = exits(world, id, "vale").map(site).filter(Boolean);
    if (ways.length < 2) continue;
    const walks = ways.map(b => {
      const local = shared(a, b);
      const path = local ? a.region : joinSites(a, b);
      const leg = local?.leg ?? 0;
      const at = t => path.mark("vale", leg, local?.reverse ? 1 - t : t);
      const start = at(0);
      return JSON.stringify([.25, .5, .75, 1].map(t => {
        const p = at(t);
        return [p.x - start.x, p.y - start.y, p.z - start.z].map(n => Math.round(n * 100));
      }));
    });
    expect(new Set(walks).size, id).toBe(ways.length);
    checked++;
  }
  expect(checked).toBeGreaterThanOrEqual(77);
});

it("uses the walking direction for previews both ways at the harbor, valley, cottage and city fork", () => {
  for (const [a, b, facing] of [
    ["greek-harbor", "greek-road-thebes", -1],
    ["wilderness-mossy-crossroads", "wilderness-ferns-hollow", -1],
    ["wilderness-mossy-crossroads", "wilderness-willowbrook-bridge", 1],
    ["forest-garden", "forest-cottage", -1],
    ["greek-city-road-fork", "greek-civic-avenue", -1],
    ["greek-city-road-fork", "greek-north-gate", 1],
  ]) {
    expect(previewSign(site(a), b, sceneLink(a, b))).toBe(facing);
    expect(previewSign(site(b), a, sceneLink(b, a))).toBe(-facing);
  }
});

it("keeps the party on the sloping stones at Delphi", () => {
  const from = site("greek-delphi");
  for (const to of ["greek-ion-court", "greek-oeta", "greek-road-sacred-way"]) {
    const route = joinSites(from, site(to));
    expect(route.link.rise).not.toBe(0);
    for (let step = 0; step <= 20; step++) {
      for (const actor of ["vale", "keeper"]) {
        const { x, y, z } = route.mark(actor, 0, step / 20);
        const deck = route.link.decks.find(({ a, b }) => x >= a[0] && x <= b[0]);
        if (!deck) continue;
        const { a, b } = deck;
        const t = (x - a[0]) / (b[0] - a[0]);
        expect(y).toBeCloseTo(a[1] + (b[1] - a[1]) * t, 6);
        expect(Math.abs(z - a[2] - (b[2] - a[2]) * t)).toBeLessThan(1.8);
      }
    }
  }
});

it("limits pace differences across short and long crossings", () => {
  const speeds = [...realmPaths.values()].map(({ from, to }) => {
    const a = site(from), b = site(to), local = shared(a, b);
    const path = local ? a.region : joinSites(a, b);
    const leg = local?.leg ?? 0;
    const ms = walkMs(path, leg);
    expect(ms).toBeGreaterThanOrEqual(1600);
    expect(ms).toBeLessThanOrEqual(travelMs);
    return path.mark("vale", leg, 0).length / ms;
  });
  expect(Math.max(...speeds) / Math.min(...speeds)).toBeLessThan(1.5);
});
