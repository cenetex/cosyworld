import { expect, it } from "vitest";
import { cutLink, joinSites, mapOrigin, realmPaths, realmPlaces, roadOrigin, routeSign, worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { groupClose, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { planTrip, tripAt } from "../v2/card-game/walk-trip.mjs";
import { walkPlan } from "../v2/card-game/walk-plan.mjs";
import { drift, viewfinder } from "../v2/card-game/walk-shots.mjs";
import { roadLinks, roadShot } from "../v2/card-game/landscape/cuts.mjs";
import { roadSets } from "../v2/card-game/landscape/road-sets.mjs";
import { sceneBuilder } from "../v2/card-game/realms/stage-meta.mjs";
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

const tight = (a, b) => !!roadSets[roadShot(a, b)?.set]?.tight;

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
          if (!tight(a, b)) expect(view.seen(shot.camera(k, point, s), point), name).toBe(true);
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

const sizes = [[1440, 900], [390, 844], [844, 390]];

it("names a painted set only on a link that is filmed by cuts", () => {
  for (const key of roadLinks()) {
    const [a, b] = key.split("/"), named = roadShot(a, b);
    expect(cutLink(a, b), key).toBe(true);
    expect(roadSets[named.set].views[named.view ?? "main"], key).toBeTruthy();
    expect(realmPlaces.has(named.set), key).toBe(false);
  }
});

it("keeps every painted road away from every place and every other road", () => {
  const places = [...realmPlaces].map(id => {
    const site = routeSite(id), at = site.region.mark("vale", site.leg, site.u), o = worldOrigin(site);
    return { id, x: at.x + o[0], z: at.z + o[2] };
  });
  const roads = Object.entries(roadSets).map(([name, set]) => {
    const [x, , z] = roadOrigin(name), along = i => set.extent.map(p => p[i] + (i ? z : x));
    return { name, x: along(0), z: set.extent.map(p => p[2] + z) };
  });
  const gap = (a, [low, high]) => Math.max(low - a, a - high, 0);
  for (const road of roads) {
    for (const p of places) expect(Math.max(gap(p.x, road.x), gap(p.z, road.z)), road.name + "/" + p.id).toBeGreaterThan(75);
    for (const other of roads) if (other !== road)
      expect(Math.max(road.x[0] - other.x[1], other.x[0] - road.x[1], road.z[0] - other.z[1], other.z[0] - road.z[1]), road.name + "/" + other.name).toBeGreaterThan(30);
  }
});

it("shows the walker large enough on a painted road and never turns them round", () => {
  for (const key of roadLinks()) for (const [a, b] of [key.split("/"), key.split("/").reverse()]) {
    if (roadSets[roadShot(a, b).set].climb || tight(a, b)) continue;
    const route = joinSites(routeSite(a), routeSite(b)), walk = { route, leg: 0, reverse: false };
    for (const [w, h] of sizes) {
      const floor = shoreFloor(h), view = viewfinder(w, h, floor), close = groupClose(w, h, floor), name = [a, b, w].join(" ");
      const plan = planTrip(walk, null, { w, h, floor, slots: { departureSlot: 0, lastSlot: 0 }, figures: [] }, undefined, 0);
      expect(plan.shots.map(shot => shot.name), name).toEqual(["leave", "road", "arrive"]);
      const sides = plan.shots.map(shot => {
        const at = k => tripAt(walk, plan, shot.start + shot.ms * k);
        const point = k => route.mark("vale", 0, at(k).u, close);
        const camera = shot.camera(at(.5).k, point(.5), at(.5).s);
        return drift(point(.4), point(.6), camera[3]);
      });
      expect(Math.min(...sides) * Math.max(...sides), name).toBeGreaterThanOrEqual(0);
      const road = plan.shots[1];
      for (const k of [0, .5, .999]) {
        const step = tripAt(walk, plan, road.start + road.ms * k), point = route.mark("vale", 0, step.u, close);
        const tall = 1.55 * view.project(point, road.camera(step.k, point, step.s)).pixels / h;
        expect(tall, name).toBeGreaterThan(.1);
        expect(tall, name).toBeLessThan(.25);
      }
    }
  }
});

it("walks a close road from behind, then face to face, and arrives in the place's own view", () => {
  const links = roadLinks().map(key => key.split("/")).filter(([a, b]) => tight(a, b));
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) for (const [a, b] of [link, [...link].reverse()]) {
    const route = joinSites(routeSite(a), routeSite(b)), walk = { route, leg: 0, reverse: false };
    for (const [w, h] of sizes) for (const visit of [0, 1, 2]) {
      const floor = shoreFloor(h), view = viewfinder(w, h, floor), close = groupClose(w, h, floor), name = [a, b, w, visit].join(" ");
      const far = [0, 9, 40, 0, 1, 0], scenery = { rooms: [], batches: [], vistas: { w, h, shots: [{ camera: far, cost: 0 }] } };
      const plan = planTrip(walk, null, { w, h, floor, slots: { departureSlot: 0, lastSlot: 0 }, figures: [] }, scenery, visit);
      const roads = plan.shots.filter(shot => shot.name === "road"), arrive = plan.shots.at(-1);
      expect(roads.length, name).toBe(2 - visit);
      expect(arrive.vista, name).toBeFalsy();
      const facing = roads.map(shot => {
        for (const k of [0, .5, .999]) {
          const step = tripAt(walk, plan, shot.start + shot.ms * k), point = route.mark("vale", 0, step.u, close);
          const face = view.project({ ...point, y: point.y + 1.6 }, shot.camera(step.k, point, step.s));
          expect(1.78 * face.pixels / h, name).toBeGreaterThan(.4);
          expect(face.left > .1 * w && face.left < .9 * w && face.top > .05 * h && face.top < .6 * h, name).toBe(true);
        }
        const at = k => route.mark("vale", 0, tripAt(walk, plan, shot.start + shot.ms * k).u, close);
        const [p, q] = [at(.4), at(.6)], yaw = shot.camera(.5, at(.5))[3];
        return Math.sign((q.x - p.x) * Math.sin(yaw) - (q.z - p.z) * Math.cos(yaw));
      });
      if (!visit) expect(facing, name).toEqual([1, -1]);
      const blends = Array.from({ length: 200 }, (_, i) => tripAt(walk, plan, plan.ms * i / 199).blend);
      expect(blends, name).toEqual([...blends].sort((a, b) => a - b));
    }
  }
});

it("builds a walk through the wood from the same trees as the places it joins", () => {
  for (const key of roadLinks()) {
    const { scene } = roadSets[roadShot(...key.split("/")).set];
    if (scene) expect(key.split("/").map(sceneBuilder), key).toEqual([sceneBuilder(scene), sceneBuilder(scene)]);
  }
  expect(roadLinks().some(key => roadSets[roadShot(...key.split("/")).set].scene)).toBe(true);
});

const climbs = roadLinks().map(key => key.split("/")).filter(([a, b]) => roadSets[roadShot(a, b).set].climb);
const filmed = (a, b, [w, h], visit) => {
  const route = joinSites(routeSite(a), routeSite(b)), walk = { route, leg: 0, reverse: false };
  const floor = shoreFloor(h), view = viewfinder(w, h, floor), close = groupClose(w, h, floor);
  const plan = planTrip(walk, null, { w, h, floor, slots: { departureSlot: 0, lastSlot: 0 }, figures: [] }, undefined, visit);
  const at = (shot, k, id = "vale") => {
    const step = tripAt(walk, plan, shot.start + shot.ms * k), point = route.mark(id, 0, step.u, close);
    return { point, tall: 1.55 * view.project(route.mark("vale", 0, step.u, close), shot.camera(step.k, point, step.s)).pixels / h };
  };
  return { route, plan, at };
};

it("films a climb far, near and over the edge, and less of it each time", () => {
  for (const link of climbs) for (const [a, b] of [link, [...link].reverse()]) for (const size of sizes) {
    const up = b === roadShot(a, b).top, name = [a, b, size].join(" ");
    const [first, second, third] = [0, 1, 2].map(visit => filmed(a, b, size, visit));
    expect(first.plan.shots.length, name).toBe(4);
    expect(second.plan.shots.length, name).toBe(2);
    expect(third.plan.shots.length, name).toBe(1);
    expect(second.plan.ms, name).toBeLessThan(.6 * first.plan.ms);
    const shots = first.plan.shots.slice(0, 3), far = shots[up ? 0 : 2], near = shots[1], edge = shots[up ? 2 : 0];
    expect(first.at(far, .5).tall, name).toBeGreaterThan(.07);
    expect(first.at(far, .5).tall, name).toBeLessThan(.16);
    expect(first.at(near, .5).tall, name).toBeGreaterThan(.2);
    expect(first.at(near, .5).point.climb.weight, name).toBe(1);
    const ends = [0, .999].map(k => first.at(edge, k).point);
    expect(ends.filter(p => p.climb?.weight === 1).length, name).toBe(1);
    expect(ends.filter(p => !p.climb).length, name).toBe(1);
  }
});

it("climbs at a hand over hand pace, facing the wall, with a companion on holds of their own", () => {
  for (const link of climbs) for (const [a, b] of [link, [...link].reverse()]) {
    const { plan, at } = filmed(a, b, sizes[0], 0);
    for (const shot of plan.shots.slice(0, 3)) {
      const [from, to] = [.45, .55].map(k => at(shot, k).point), friend = at(shot, .5, "keeper").point;
      if (from.climb?.weight !== 1 || to.climb?.weight !== 1) continue;
      const speed = Math.abs(to.y - from.y) / (.0001 * shot.ms);
      expect(speed).toBeGreaterThan(.3);
      expect(speed).toBeLessThan(.7);
      expect(Math.cos(from.heading)).toBeCloseTo(-1);
      expect(Math.abs(friend.x - from.x)).toBeGreaterThan(.8);
    }
  }
});

it("looks from the top of a climb to where no place stands", () => {
  const far = Math.max(...[...realmPlaces].map(id => {
    const site = routeSite(id);
    return site.region.mark("vale", site.leg, site.u).z + worldOrigin(site)[2];
  }));
  for (const [a, b] of climbs) expect(roadOrigin(roadShot(a, b).set)[2]).toBeGreaterThan(far + 75);
});
