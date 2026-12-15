import { createHash } from "node:crypto";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { expect, it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { belowWaterline, crossing, realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";

function landscape(world = createWorld({ seed: 31, packScopes: { "greek-drama": "full" } })) {
  const hidden = new Set();
  const closed = id => hidden.has(id);
  return { hidden, at(id) {
    world.actors.vale.place = id;
    const input = { id, world, painting: backdrop(id, world), traveler: "vale" };
    const site = realmSite(input);
    const style = site.region.describe(input, closed, closed);
    const view = ({ walk, limit } = {}) =>
      realmWindow(input, site, walk, closed, closed, limit);
    return { site, style, view };
  } };
}

const cells = plan => plan.neighbors.map(n => n.site.id);

it.each([
  ["forest-cottage", "forest-garden"],
  ["elysium-void-001", "elysium-void-002"],
  ["greek-delphi", "greek-oeta"],
  ["greek-cithaeron-shrine", "greek-road-cithaeron-eleusis"],
  ["greek-seven-gates", "greek-road-oeta-pass"],
])("retains incoming roads through walk and arrival from %s to %s", (start, end) => {
  const { at, hidden } = landscape();
  const source = at(start);
  const rest = source.view();
  expect(cells(rest)).toContain(end);
  const destination = at(end);
  const route = joinSites(source.site, destination.site);
  const walk = { route, source: source.style };
  const crossing = destination.view({ walk });
  const arrival = destination.view();
  expect(crossing.trip.route).toBe(route);
  expect(arrival.trip).toBeNull();
  const entry = arrival.roads.find(r => r.site.id === start);
  expect(entry.route.paths[0].points).toEqual(route.paths[0].points);
  expect(entry.offset).toEqual(route.shift);
  expect(cells(arrival)).toContain(start);
  expect(cells(arrival)).not.toContain(end);
  expect(cells(arrival).length).toBeLessThanOrEqual(4);
  for (const neighbor of rest.neighbors) {
    const next = crossing.neighbors.find(n => n.site.id === neighbor.site.id);
    if (neighbor.site.id === end) continue;
    expect(next).toBeDefined();
    next.offset.forEach((v, i) => expect(v).toBeCloseTo(neighbor.offset[i] + route.shift[i]));
  }
  hidden.add(start);
  expect(destination.view().roads.some(r => r.site.id === start)).toBe(false);
  expect(cells(destination.view())).not.toContain(start);
});

it("keeps all revealed roads on smaller devices while limiting detailed neighbors", async () => {
  const { at, hidden } = landscape();
  const { view, site, style } = at("greek-delphi");
  const full = view(), small = view({ limit: 2 });
  const options = cells(full);
  expect(options.length).toBeGreaterThan(2);
  expect(cells(small)).toEqual(options.slice(0, 2));
  expect(small.roads.map(r => r.site.id)).toEqual(options);
  expect(belowWaterline(small)).toBe(belowWaterline(full));
  async function ground({ neighbors, roads }) {
    const { batches } = await prepareRealm(site, style, null, undefined, neighbors, roads);
    const hash = createHash("sha256");
    for (const { vertices } of batches) hash.update(vertices);
    return hash.digest("hex");
  }
  expect(await ground(small)).toEqual(await ground(full));
  hidden.add(options.at(-1));
  expect(view().roads.map(r => r.site.id)).toEqual(options.slice(0, -1));
  expect(cells(at("forest-cottage").view())).toEqual(["forest-garden"]);
  expect(cells(at("greek-harbor").view())).toEqual([]);
});

it("shows a known one-way approach even after reloading at the destination", () => {
  const { at, hidden } = landscape();
  const { view } = at("greek-north-gate");
  expect(cells(view())).toContain("greek-city-road-fork");
  hidden.add("greek-city-road-fork");
  expect(cells(view())).not.toContain("greek-city-road-fork");
});

it("keeps the sea clear of paths below the destination's local origin", () => {
  const { at } = landscape();
  const source = at("greek-delphi");
  const destination = at("greek-oeta");
  const route = joinSites(source.site, destination.site);
  const crossing = destination.view({ walk: { route, source: source.style } });
  route.paths[0].points[0][1] = -.1;
  expect(belowWaterline(crossing)).toBe(true);
  expect(belowWaterline(at("pond").view())).toBe(false);
});

it("uses the existing valley terrain for a regular move beyond one trail segment", () => {
  const { at } = landscape();
  const { site } = at("forest-trail");
  const previous = { id: site.id, site, actors: [] };
  const destination = at("wilderness-frostpine-ridge").site;
  const walk = crossing(previous, destination, { verb: "move" }, false);
  expect(walk.trail.id).toBe(site.region.id);
  expect(walk.route).toBeUndefined();
  expect(crossing(previous, destination, { verb: "move" }, true)).toBe(false);
});

it("keeps a discovered ship at the same harbor anchor through the coast walk", () => {
  const { at, hidden } = landscape(createLandingWorld(packDefinition("greek-drama"), 17));
  const harbor = at("greek-harbor").view();
  expect(cells(harbor)).toContain("greek-ship");
  const berth = plan => plan.neighbors.map(({ style, offset, route }) => [style, offset, route.b.id]);
  for (const id of ["greek-road-thebes", "greek-courtyard"])
    expect(berth(at(id).view())).toEqual(berth(harbor));
  for (const id of ["greek-ship", "greek-harbor"]) {
    hidden.add(id);
    expect(cells(at("greek-road-thebes").view())).not.toContain("greek-ship");
    hidden.delete(id);
  }
});

it("keeps the North Gate plaza identical across road, cliff and standing views", async () => {
  const { at } = landscape();
  async function plaza(from) {
    const prior = from && at(from);
    const { site, style, view } = at("greek-north-gate");
    const walk = prior && { route: joinSites(prior.site, site), source: prior.style };
    const { trip, neighbors, roads } = view({ walk });
    const { rooms } = await prepareRealm(site, style, trip, undefined, neighbors, roads);
    const { vertices, strokes } = rooms.find(room => room.current).part;
    expect(vertices.length).toBeGreaterThan(0);
    return createHash("sha256").update(vertices).update(strokes).digest("hex");
  }
  const resting = await plaza();
  expect(await plaza("greek-city-road-fork")).toBe(resting);
  expect(await plaza("greek-assembly")).toBe(resting);
});
