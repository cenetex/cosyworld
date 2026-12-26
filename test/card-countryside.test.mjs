import { expect, it } from "vitest";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31 });
const input = id => ({ id, world, painting: backdrop(id, world) });
const style = site => site.region.describe(input(site.id), () => false);

it("ends the cottage boards before the garden, above the grass in both directions", async () => {
  const cottage = realmSite(input("forest-cottage")), garden = realmSite(input("forest-garden"));
  for (const [a, b] of [[cottage, garden], [garden, cottage]]) {
    const route = joinSites(a, b);
    const { rooms, batches } = await prepareRealm(b, style(b), { route, source: style(a) });
    const boards = rooms[0].part.vertices;
    const p = route.mark("vale", 0, a === cottage ? 0 : 1);
    let edge = -Infinity, gap = Infinity;
    for (let i = 0; i < boards.length; i += 7) {
      edge = Math.max(edge, boards[i] - p.x);
      gap = Math.min(gap, Math.abs(boards[i + 1] - p.y));
    }
    expect(edge).toBeLessThan(5);
    expect(gap).toBeGreaterThan(0.001);
    expect(batches.length).toBeLessThanOrEqual(16);
    expect(batches.every(b => b.vertices.length <= 200000 * 9)).toBe(true);
  }
});

it("grades the Thetis branch at the Pherae approach in either walking direction", async () => {
  const [town, port, shrine] = ["greek-pherae", "greek-pagasae", "greek-thetis"].map(id => realmSite(input(id)));
  const branch = joinSites(shrine, town);
  for (const [a, b] of [[port, town], [town, port]]) {
    const route = joinSites(a, b);
    const offset = branch.shift.map((n, i) => n + (a === town ? route.shift[i] : 0));
    const neighbors = [{ site: shrine, style: style(shrine), route: branch, offset }];
    const { batches } = await prepareRealm(b, style(b), { route, source: style(a) }, undefined, neighbors);
    const p = route.mark("vale", 0, 0.5);
    let highest = -Infinity;
    for (const { vertices } of batches) {
      for (let i = 0; i < vertices.length; i += 9)
        if (Math.hypot(vertices[i] - p.x, vertices[i + 2] - p.z) < 0.55)
          highest = Math.max(highest, vertices[i + 1]);
    }
    expect(Math.abs(highest - p.y)).toBeLessThan(0.11);
  }
});

it("keeps the Swede's tent and pot standing by day beside the open walks", async () => {
  const day = createWorld({ seed: 31 });
  day.actors.vale.place = "willows-camp";
  day.items["willows-tarp"].holder = "willows-camp";
  const view = id => ({ id, world: day, painting: backdrop(id, day), traveler: "vale" });
  const camp = realmSite(view("willows-camp"));
  const local = camp.region.describe(view("willows-camp"), () => false, () => false);
  const { neighbors, roads, views } = realmWindow(view("willows-camp"), camp, false, () => false, () => false);
  expect(roads.some(road => !road.unseen)).toBe(true);
  const { rooms } = await prepareRealm(camp, local, null, undefined, neighbors, roads, views);
  const { vertices } = rooms[0].part;
  for (const [x, y, z] of [[-.65, 3.18, -1.8], [1.9, 1.42, -2.25]]) {
    let near = Infinity;
    for (let i = 0; i < vertices.length; i += 7)
      near = Math.min(near, Math.hypot(vertices[i] - x, vertices[i + 1] - y, vertices[i + 2] - z));
    expect(near).toBeLessThan(.05);
  }
});

it("lights every open Willows stage at night with a source of its own", async () => {
  for (const id of ["willows-landing", "willows-thicket", "willows-bank"]) {
    const site = realmSite({ id, world, painting: backdrop(id, world), traveler: "vale" });
    for (const night of [false, true]) {
      const local = { ...site.region.describe(input(id), () => false), night };
      const { sampleLights } = await prepareRealm(site, local);
      expect(sampleLights([0, 2, 6], 1, 0, 0).length > 0, `${id} ${night}`).toBe(night);
    }
  }
});

it("puts the camp's canvas up only while the Tarp lies there", async () => {
  const bare = createWorld({ seed: 31 });
  const site = realmSite({ id: "willows-camp", world: bare, painting: backdrop("willows-camp", bare), traveler: "vale" });
  const sizes = [];
  for (const holder of ["willows-thicket", "willows-camp"]) {
    bare.items["willows-tarp"].holder = holder;
    const local = site.region.describe({ id: site.id, world: bare, painting: "" }, () => false);
    expect(local.tent).toBe(holder === "willows-camp");
    const { rooms } = await prepareRealm(site, local);
    sizes.push(rooms[0].part.vertices.length);
  }
  expect(sizes[1]).not.toBe(sizes[0]);
});

it("lights the camp's own walls from the fire after dark", async () => {
  const site = realmSite({ id: "willows-camp", world, painting: backdrop("willows-camp", world), traveler: "vale" });
  for (const night of [false, true]) {
    const local = { ...site.region.describe(input(site.id), () => false), night };
    const { rooms } = await prepareRealm(site, local);
    expect(rooms[0].part.lights.length > 0, `night ${night}`).toBe(night);
  }
});
