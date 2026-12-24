import { expect, it } from "vitest";
import { cutLink, joinSites, mapOrigin, realmPaths, realmPlaces, routeSign, worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { groupClose, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { planTrip, tripAt } from "../v2/card-game/walk-trip.mjs";
import { walkPlan } from "../v2/card-game/walk-plan.mjs";
import { viewfinder } from "../v2/card-game/walk-shots.mjs";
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

it("films the traveller in every frame and changes ground only with the shot", () => {
  for (const [a, b] of trips) {
    const route = joinSites(routeSite(a), routeSite(b)), walk = { route, leg: 0, reverse: false };
    const ground = u => route.cuts.filter(cut => u >= cut).length;
    for (const [w, h] of [[1440, 900], [390, 844], [844, 390]]) for (const visit of [0, 1, 2]) {
      const floor = shoreFloor(h), view = viewfinder(w, h, floor), close = groupClose(w, h, floor), name = [a, b, w, visit].join(" ");
      const plan = planTrip(walk, null, { w, h, floor, slots: { departureSlot: 0, lastSlot: 0 }, figures: [] }, undefined, visit);
      expect(plan.ms, name).toBeLessThan(route.road ? 7000 : 4500);
      for (const shot of plan.shots) {
        const frames = Array.from({ length: 21 }, (_, i) => tripAt(walk, plan, shot.start + shot.ms * Math.min(i / 20, .9999)));
        expect(new Set(frames.map(({ u }) => ground(u))).size, name).toBe(1);
        for (const { k, s, u, blend } of frames) {
          const point = route.mark("vale", 0, u, close);
          expect(view.seen(shot.camera(k, point, s), point), name).toBe(true);
          if (shot.name !== "road") expect(blend, name).toBe(+(ground(u) > 0));
        }
      }
    }
  }
});

it("shows the ground between only when a link asks for it", () => {
  for (const [a, b] of trips) {
    const route = joinSites(routeSite(a), routeSite(b));
    const names = walkPlan(route.mark("vale", 0, 0).length, 0, route.kind, null, route.cuts).shots.map(shot => shot.name);
    expect(names, a + "/" + b).toEqual(route.road ? ["leave", "road", "arrive"] : ["leave", "arrive"]);
  }
});
