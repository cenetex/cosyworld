import forest from "../v2/card-game/forest.json" with { type: "json" };
import { it, expect } from "vitest";
import { places, crossings, transports } from "../v2/card-game/rules.mjs";
import { canonicalPlace, packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { cutLink, realmPlaces, realmPaths, passage, joinSites } from "../v2/card-game/realm-routes.mjs";

import { offeredRoute, realmSite, crossing, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { shoreFloor, sceneRig, groupClose, projectFoot } from "../v2/card-game/shore-route.mjs";
import { companyHome } from "../v2/card-game/shore-company.mjs";

import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31, packScopes: { "greek-drama": "full" } });
const input = (id) => ({ id, world, painting: backdrop(id, world) });
const site = (id) => realmSite(input(id));
const xyz = (p) => [p.x, p.y, p.z];
const mark = (s) => xyz(s.region.mark("vale", s.leg, s.u));

it.each([[1152,720], [390,844], [844,390]])("fits a four-person group in a close room at %i x %i", (w,h) => {
  const floor = shoreFloor(h);
  const views = new Set();
  for (const id of ["forest-cottage", "greek-argive-jury", "greek-ion-court", "greek-delphi"]) {
    const room = site(id);
    const lens = room.region.camera({lastSlot:3},w,h,floor);
    views.add(lens[3]);
    for (const slot of [0,1,2,3]) {
      const p = companyHome(room,{slot},groupClose(w,h,floor));
      const head = projectFoot({...p,y:p.y+1.91},lens,w,h,floor);
      expect(head.left / w).toBeGreaterThan(.08);
      expect(head.left / w).toBeLessThan(.92);
      expect(head.top / h).toBeGreaterThan(.08);
    }
  }
  expect(views.size).toBe(4);
});

it("maps active locations, exits, crossings and berths without reviving retired roads", () => {
  expect(realmPlaces.size).toBe(244);
  const known = (id) => canonicalPlace(id) === id && Object.hasOwn(places, id);
  for (const id of Object.keys(places)) expect(realmPlaces.has(id)).toBe(known(id));
  const check = (a, b) => {
    if (!known(a) || !known(b) || a === b) return;
    expect(realmPaths.has([a, b].sort().join("/"))).toBe(true);
    expect(passage(a, b)).toBe(passage(b, a));
  };
  for (const [id, place] of Object.entries(places)) for (const to of place.exits) check(id, to);
  for (const pack of packDefinitions) for (const route of pack.routes ?? []) check(route.from, route.to);
  for (const gate of crossings) if (!gate.retired) check(gate.from, gate.to);
  for (const { from, to } of forest.reflectionRoutes) check(from, to);
  for (const { place, docks } of Object.values(transports)) for (const to of docks) check(place, to);
  expect(passage("pond", "pond")).toBeNull();
  expect(passage("pond", "missing")).toBeNull();
  expect(passage("behind-station", "boardyai-parlour")).toBe("door");
});

it("walks every registered link both ways, including the reflection when open", () => {
  expect(realmPaths.get("attic/pond")?.kind).toBe("mirror");
  for (const { from, to } of realmPaths.values()) {
    for (const [a, b] of [[from, to], [to, from]]) {
      const previous = { id: a, site: site(a), actors: [] };
      const walk = crossing(previous, site(b), { verb: "move", actorId: "vale" }, false);
      expect(walk, a + " → " + b).toBeTruthy();
      if (passage(a, b) === "mirror") expect(walk.route.link.form).toBe("mirror");
    }
  }
});

it("keeps both ends, roads, and scenery opaque through depth portals in either direction", () => {
  const open = () => false;
  const doors = ["door", "mirror", "garret", "ladder", "campus", "spiral", "threshold"];
  const vaults = ["greek-lemnos", "greek-sicily", "greek-egypt-tomb", "greek-argos-tomb", "greek-scythian-crag"];
  for (const { from, to, kind } of realmPaths.values()) {
    if (cutLink(from, to)) continue;
    if (!doors.includes(kind) && !vaults.includes(from) && !vaults.includes(to)) continue;
    for (const [a, b] of [[from, to], [to, from]]) {
      const previous = { id: a, site: site(a), actors: [] };
      const walk = crossing(previous, site(b), { verb: "move", actorId: "vale" }, false);
      const { trip, roads, neighbors } = realmWindow({ ...input(b), traveler: "vale" }, site(b), walk, open, open);
      expect([trip.leaving, trip.entering], a + " → " + b).toEqual([0, 0]);
      expect(roads.some(r => r.phase)).toBe(false);
      expect(neighbors.some(n => n.scenery)).toBe(false);
    }
  }
});

it("keeps the returned bell walkable while its resident stays covered", () => {
  const world = createWorld({ seed: 31 });
  const id = "solar-bell-court", resident = "solar-samael";
  world.actors.vale.place = world.actors[resident].place = world.items.bell.holder = id;
  const covered = key => key === resident;
  const painting = backdrop(id, world, covered);
  const input = { id, world, painting };
  expect(painting).toMatch(/bell-court-returned[.]webp$/);
  expect(backdrop(id, world)).toMatch(/bell-court-returned-home[.]webp$/);
  const scene = realmSite(input);
  expect(scene.region.describe(input, covered, covered).painting).toBe(painting);
  expect(realmSite({ ...input, blocked: true })).toBeNull();
  expect(realmSite({ ...input, painting: "./assets/pond.png" })).toBeNull();
  world.items.bell.holder = "vale";
  expect(realmSite(input)).toBeNull();
});

it("keeps the Argolid paths on the map for outward and saved return journeys", () => {
  for (const [from, to] of [
    ["greek-argolid-road", "greek-argos-tomb"],
    ["greek-argos-tomb", "greek-argos-palace"],
    ["greek-argive-jury", "greek-mycenae-palace"],
    ["greek-argive-jury", "greek-argive-farm"],
  ]) {
    let state = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
    state.actors.vale.place = from;
    for (const target of [to, from]) {
      const key = [state.actors.vale.place, target].sort().join("/");
      expect(realmPaths.get(key)?.kind).toBe("path");
      const move = legalActions(state).find(a => a.kind === "move" && a.target === target);
      expect(move, key).toBeDefined();
      state = decodeSave(encodeSave(play(state, move).state));
      expect(state.actors.vale.place).toBe(target);
    }
  }
});

it("has a camera and reversible metre-scale joins for every mapped pair", () => {
  for (const id of realmPlaces) {
    expect(site(id)?.id).toBe(id);
    expect(realmSite({ ...input(id), blocked: true })).toBeNull();
  }
  for (const { from, to } of realmPaths.values()) {
    const a = site(from),
      b = site(to);
    const path = joinSites(a, b),
      back = joinSites(b, a);
    const start = mark(a).map((x, i) => x + path.shift[i]);
    const end = mark(b);
    for (const u of path.cuts ? [0, 1] : [0, 0.25, 0.5, 0.75, 1]) {
      const here = xyz(path.mark("vale", 0, u));
      const there = xyz(back.mark("vale", 0, 1 - u));
      for (const i of [0, 1, 2]) {
        expect(there[i] + path.shift[i]).toBeCloseTo(here[i], 5);
        if (u === 0 || u === 1) expect(here[i]).toBeCloseTo((u ? end : start)[i]);
      }
      for (const [w, h] of [
        [390, 844],
        [1440, 900],
      ]) {
        const lens = path.camera({ u }, w, h, shoreFloor(h));
        expect(lens.every(Number.isFinite)).toBe(true);
        if (u === 0 || u === 1) {
          const s = u ? b : a;
          const rest = s.region.camera(s, w, h, shoreFloor(h));
          lens.forEach((x, i) => expect(x).toBeCloseTo(rest[i] + (u ? 0 : (path.shift[i] ?? 0))));
        }
      }
    }
  }
});

it("only previews visible card choices and skips motion on restores and reduced motion", () => {
  const id = "ruby-high-homeroom",
    target = "ruby-high-library";
  const resolve = () => ({ actions: [{ kind: "move", target }] });
  expect(offeredRoute(id, [], () => false, resolve)).toBeNull();
  expect(offeredRoute(id, [target], (x) => x === target, resolve)).toBeNull();
  expect(
    offeredRoute(
      id,
      [target],
      () => false,
      () => ({ actions: [] }),
    ),
  ).toBeNull();
  expect(offeredRoute(id, [target], () => false, resolve)).toBe(target);
  const prev = { site: site(id), id, actors: [], local: {} };
  expect(crossing(prev, site(target), null, false)).toBe(false);
  expect(crossing(prev, site(target), { verb: "move" }, true)).toBe(false);
  expect(crossing(prev, site(target), { verb: "move" }, false).route.kind).toBe("campus");
});

it("opens real rooms beyond both doorways and keeps Boardy on the shared stage", async () => {
  const yard = site("behind-station");
  expect(sceneRig("boardyai", false)).toBe("boardyai");
  const local = yard.region.describe(input(yard.id), () => false);
  local.doors = { parlour: true, kitchen: true };
  const both = await prepareRealm(yard, local, null);
  expect(both.rooms.length).toBe(2);
  expect(both.rooms.every((r) => r.part.vertices.length > 1000)).toBe(true);
  expect(both.batches.some((b) => ["parlour", "kitchen"].includes(b.material))).toBe(false);
  for (const id of ["boardyai-parlour", "ratiradio-staff-kitchen"]) {
    const room = site(id),
      route = joinSites(yard, room);
    const style = room.region.describe(input(id));
    const trip = await prepareRealm(room, style, { source: local, route });
    expect(trip.rooms).toHaveLength(2);
    expect(trip.rooms.filter(r => r.current)).toHaveLength(1);
    expect(trip.rooms.some(r => r.phase)).toBe(false);
    for (const { vertices } of trip.batches) {
      let peak = 0;
      for (let i = 8; i < vertices.length; i += 9) peak = Math.max(peak, vertices[i]);
      expect(peak).toBeLessThan(64);
    }
    expect(trip.batches.some((b) => b.material === (id === "boardyai-parlour" ? "parlour" : "kitchen"))).toBe(
      false,
    );
  }
});

it("retains complete terrain quads at the boundary between a room and the coast", async () => {
  const a = site("greek-polynices-hollow"),
    b = site("greek-battlefield");
  const describe = (s) => s.region.describe(input(s.id), () => false);
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    const route = joinSites(from, to);
    const { batches, rooms } = await prepareRealm(to, describe(to), { route, source: describe(from) });
    expect(rooms).toHaveLength(1);
    expect(batches.every((x) => x.vertices.length > 0 && x.vertices.length % 54 === 0)).toBe(true);
  }
});

it.each([[1280,800], [390,844]])("views the school cafeteria from as far as its homeroom at %i x %i", (w,h) => {
  const reach = (id) => {
    const lens = site(id).region.camera({lastSlot:1},w,h,shoreFloor(h));
    return Math.hypot(lens[0], lens[2]);
  };
  expect(reach("ruby-high-cafeteria")).toBeGreaterThan(reach("ruby-high-homeroom") * .97);
});
