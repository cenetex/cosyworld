import { expect, it } from "vitest";
import { cutLink, joinSites, mapOrigin, realmPaths, realmPlaces, routeSign, worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { gather, placeSets } from "../v2/card-game/landscape/sets.mjs";

const links = [...realmPaths.values()].filter(p => cutLink(p.from, p.to) && !p.voyage);
const trips = links.flatMap(({ from, to }) => [[from, to], [to, from]]);
const setOf = id => worldOrigin(routeSite(id)).map((v, i) => Math.round((v - mapOrigin(routeSite(id))[i]) + .137)).join();

it("keeps every pair of sets out of each other's sight", () => {
  const ids = [...realmPlaces].map(id => {
    const site = routeSite(id), at = site.region.mark("vale", site.leg, site.u), o = worldOrigin(site);
    return { set: setOf(id), id, x: at.x + o[0], z: at.z + o[2] };
  });
  for (const a of ids) for (const b of ids)
    if (a.set !== b.set) expect(Math.max(Math.abs(a.x - b.x) - 18, Math.abs(a.z - b.z) - 14), a.id + "/" + b.id).toBeGreaterThan(75);
});

it("places any world's sets with room to grow", () => {
  const spots = new Map([["a", [[0, 0, 0]]], ["b", [[1, 0, 0]]], ["c", [[90, 0, 4]]], ["d", [[2, 0, 1], [40, 0, 9]]]]);
  const sets = gather(spots.keys(), [["a", "c"]]);
  expect(sets.map(s => s.length).sort()).toEqual([1, 1, 2]);
  const shift = placeSets(sets, k => spots.get(k), keys => keys[0] === "d" ? 2 : 1);
  expect(shift.get("a")).toEqual(shift.get("c"));
  const box = keys => {
    const at = keys.flatMap(k => spots.get(k).map(p => p.map((v, i) => v + shift.get(k)[i])));
    return [0, 2].map(i => [Math.min(...at.map(p => p[i])) - 30, Math.max(...at.map(p => p[i])) + 30]);
  };
  for (const s of sets) for (const t of sets) if (s !== t) {
    const [[l, r], [b, f]] = box(s), [[L, R], [B, F]] = box(t);
    expect(r < L || R < l || f < B || F < b).toBe(true);
  }
});

it("leaves by one side and comes in by the other, on every cut", () => {
  for (const [a, b] of trips) {
    const route = joinSites(routeSite(a), routeSite(b)), sign = routeSign(a, b);
    expect(sign, a + "/" + b).toBe(-routeSign(b, a));
    if (!routeSite(a).region.streamed || !routeSite(b).region.streamed) continue;
    const at = u => route.mark("vale", 0, u).x;
    expect(Math.sign(at(route.cuts[0] - 1e-6) - at(0)), a + "/" + b).toBe(sign);
    expect(Math.sign(at(1) - at(route.cuts.at(-1) + 1e-6)), a + "/" + b).toBe(sign);
  }
});

it("films the traveller in every shot, on a phone and a wide screen", () => {
  for (const [a, b] of trips) {
    const route = joinSites(routeSite(a), routeSite(b)), edges = [0, ...route.cuts, 1];
    for (const [w, h] of [[390, 844], [1280, 850]]) for (let i = 1; i < edges.length; i++) {
      const seen = Array.from({ length: 21 }, (_, k) => {
        const u = edges[i - 1] + (edges[i] - edges[i - 1]) * (k + .01) / 20.02, floor = shoreFloor(h);
        const { left, depth } = projectFoot(route.mark("vale", 0, u), route.camera({ leg: 0, u }, w, h, floor), w, h, floor);
        return depth > 0 && left > 0 && left < w;
      }).filter(Boolean).length;
      expect(seen, a + "/" + b + " shot " + i + " at " + w).toBeGreaterThanOrEqual(11);
    }
  }
});
