import { theban } from "../v2/card-game/shore-materials.mjs";
import { createHash } from "node:crypto";
import { prepareRealm, sceneryLights } from "../v2/card-game/realm-geometry.mjs";
import { sceneryVisibility } from "../v2/card-game/walk-sight.mjs";
import { expect, it } from "vitest";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop, locationOverlay } from "../v2/card-game/scene.mjs";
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

it("retains every painted horizon panel when opening roads across the Theban coast", async () => {
  const { at } = landscape(createLandingWorld(packDefinition("greek-drama"), 17));
  const { site, style, view } = at("greek-road-thebes");
  const { neighbors, roads } = view();
  const sky = ({ batches }) => batches.find(batch => batch.material === "skyline").vertices;
  const standalone = sky(await prepareRealm(site, style, null));
  const connected = sky(await prepareRealm(site, style, null, undefined, neighbors, roads));
  expect(connected).toEqual(standalone);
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

it.each([["greek-ship", "pond"], ["greek-scylla", "greek-pagasae"]])(
  "shows only the current berth aboard %s, never the course cards", (ship, dock) => {
    const world = createWorld();
    const state = world.transports[ship];
    state.dock = dock;
    const { at } = landscape(world);
    expect(cells(at(ship).view())).toEqual([dock]);
    state.phase = "sea";
    expect(cells(at(ship).view())).toEqual([]);
  },
);

it("replaces Black Pond's painted ship even before its card is turned", async () => {
  const world = createWorld();
  world.crossings["pond-greek-harbor"].discovered = true;
  world.transports["greek-ship"].dock = world.actors.vale.place = "pond";
  const input = { world, id: "pond", traveler: "vale", painting: backdrop("pond", world), overlay: locationOverlay(world, "pond") };
  const site = realmSite(input), closed = id => id === "greek-ship";
  const style = site.region.describe(input, closed, closed);
  expect(style.ship).toBe(true);
  const { neighbors, roads } = realmWindow(input, site, null, closed, closed, 1);
  const { rooms, batches } = await prepareRealm(site, style, null, undefined, neighbors, roads);
  expect(rooms.map(r => r.offset)).toContainEqual([3.65, -.39, 2.48]);
  expect(batches.some(b => b.material === "ship")).toBe(false);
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

it.each([2, 4])("retains both endpoint neighborhoods with a per-site budget of %i", limit => {
  const { at } = landscape();
  for (const [from, to] of [
    ["greek-argive-jury", "greek-argive-farm"],
    ["greek-delphi", "greek-oeta"],
    ["greek-city-road-fork", "greek-north-gate"],
  ]) {
    const a = at(from), source = a.view({ limit });
    const b = at(to), destination = b.view({ limit });
    const walk = { route: joinSites(a.site, b.site), source: a.style, surroundings: source };
    const moving = b.view({ walk, limit });
    const phases = new Map([
      [from, moving.trip.leaving],
      [to, moving.trip.entering],
      ...moving.neighbors.map(n => [n.site.id, n.scenery]),
    ]);
    expect(phases.size).toBe(2 + moving.neighbors.length);
    expect(phases.size).toBeLessThanOrEqual(2 * (limit + 1));
    const visible = t => [...phases].filter(([, phase]) => sceneryVisibility(phase, t) === 1).map(([id]) => id).sort();
    expect(visible(0)).toEqual([from, ...cells(source)].sort());
    expect(visible(1)).toEqual([to, ...cells(destination)].sort());
    expect(visible(.5)).toEqual([...phases.keys()].sort());
  }
});

// Mycenae's gate opens straight onto the jury house, so the palace stands just beyond it.
it("keeps the palace beside the jury house without disclosing a covered place or road", () => {
  const { at, hidden } = landscape();
  const farm = at("greek-argive-jury"), palace = "greek-mycenae-palace";
  const town = at("greek-argive-farm");
  const walk = { route: joinSites(town.site, farm.site), source: town.style, surroundings: town.view() };
  const crossing = farm.view({ walk });
  const stable = farm.view().neighbors.find(n => n.site.id === palace);
  const passing = crossing.neighbors.filter(n => n.site.id === palace);
  expect(passing).toHaveLength(1);
  expect(passing[0].offset).toEqual(stable.offset);
  // The farm does not see the palace, so the palace comes into view on the walk.
  expect(passing[0].scenery).toBe(2);
  expect(passing[0].phase).toBe(2);
  for (const id of [palace]) {
    hidden.add(id);
    expect(cells(farm.view())).not.toContain(palace);
    hidden.clear();
  }
});

it("eases exclusive scenery and preserves shared scenery throughout travel", () => {
  const samples = phase => [0, .13, .25, .5, .75, .87, 1].map(t => sceneryVisibility(phase, t));
  expect(samples(0)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  const incoming = samples(2), departing = samples(1).reverse();
  incoming.forEach((value, i) => expect(value).toBeCloseTo(departing[i]));
  expect(incoming[0]).toBe(0);
  expect(incoming[1]).toBeGreaterThan(0);
  expect(incoming[1]).toBeLessThan(.5);
  expect(incoming[2]).toBeCloseTo(.5);
  expect(samples(3)[0]).toBe(0);
  expect(samples(3)[3]).toBe(1);
  expect(samples(3)[6]).toBe(0);
});

it("keeps hidden lamps out of the eight lighting slots and fades their brightness with the scenery", () => {
  const lamps = [[1, 2, 0, 1, 1], [2, 2, 0, 2, 2], [3, 2, 0, 3, 0]];
  const levels = t => sceneryLights(lamps, [0, 0, 4], t).map(l => l[3]);
  expect(levels(0)).toEqual([1, 3]);
  expect(levels(.25)).toEqual([1, 1, 3]);
  expect(levels(.5)).toEqual([1, 2, 3]);
  expect(levels(1)).toEqual([2, 3]);
  const street = Array.from({ length: 12 }, (_, i) => [i, 2, 0, 1, 0]);
  expect(sceneryLights(street.reverse(), [0, 2, 1], .5).map(l => l[0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
});

it("keeps the entire docked ship and leaves no countryside above water under its berth", async () => {
  const { at } = landscape(createLandingWorld(packDefinition("greek-drama"), 17));
  const { site, style, view } = at("greek-harbor");
  const { neighbors, roads } = view();
  const size = async (docked, neighbors = [], roads = []) => {
    const { batches } = await prepareRealm(site, { ...style, docked }, null, undefined, neighbors, roads);
    return batches.reduce((sum, b) => sum + b.vertices.length, 0);
  };
  const ship = await size(true) - await size(false);
  expect(ship).toBeGreaterThan(0);
  expect(await size(true, neighbors, roads)).toBe(await size(false, neighbors, roads));
  const { batches, rooms } = await prepareRealm(site, style, null, undefined, neighbors, roads);
  const shipCell = neighbors.find(n => n.site.id === "greek-ship");
  expect(rooms.map(r => r.offset)).toContainEqual(shipCell.offset);
  // No road runs out to the ship any more, so any meadow left there lies under water.
  for (const { vertices: v } of batches) for (let j = 0; j < v.length; j += 9) {
    if (v[j + 8] !== theban.meadow.effect || v[j] < 0 || v[j] > 5 || Math.abs(v[j + 2]) > 4) continue;
    expect(v[j + 1]).toBeLessThan(0);
  }
});

it("omits the whole hull where the Willowbrook camera crosses the berth", async () => {
  const { at } = landscape();
  const well = at("greek-well");
  const bridge = at("wilderness-willowbrook-bridge");
  for (const [source, dest] of [[well, bridge], [bridge, well]]) {
    const route = joinSites(source.site, dest.site);
    const size = async docked => {
      const style = node => node === well ? { ...node.style, docked } : node.style;
      const { batches } = await prepareRealm(dest.site, style(dest), { route, source: style(source) });
      return batches.reduce((sum, b) => sum + b.vertices.length, 0);
    };
    expect(await size(true)).toBe(await size(false));
  }
});

it("clears each whole tree where an academy road crosses its trunk", async () => {
  const { site, style, view } = landscape().at("greek-academy");
  const { neighbors, roads } = view();
  const mark = (key, settings, build) => {
    const batches = build();
    if (key === "room" && settings.id === site.id) {
      const [{ vertices, trees }] = batches;
      for (const tree of trees.filter(t => t.z === -2.86)) {
        for (let i = tree.vertex + 6; i < tree.vertexEnd; i += 7) vertices[i] = tree.x < 0 ? 501 : 502;
      }
    }
    return batches;
  };
  const { rooms } = await prepareRealm(site, style, null, mark, neighbors, roads);
  const { vertices } = rooms.find(room => room.current).part;
  expect(vertices.includes(501)).toBe(false);
  expect(vertices.includes(502)).toBe(false);
});

it("keeps real town silhouettes across budgets and hides undiscovered towns", () => {
  const { at, hidden } = landscape();
  const { view } = at("greek-corinth");
  const full = view().views;
  expect(full.some(v => v.id === "greek-north-gate")).toBe(true);
  expect(view({ limit: 2 }).views).toEqual(full);
  hidden.add("greek-north-gate");
  expect(view().views.some(v => v.id === "greek-north-gate")).toBe(false);
});

it("kindles dusk lamps with the evening fog and leaves the others steady", () => {
  const lamps = [[0, 1, 0, 1, "", true], [1, 1, 0, 1, ""]];
  const at = hour => sceneryLights(lamps, [0, 1, 4], 1, hour).map(([x, , , power]) => [x, power]);
  expect(at(12)).toEqual([[1, 1]]);
  const [[, early], [, steady]] = at(18), [[, late]] = at(20);
  expect(early).toBeGreaterThan(0);
  expect(late).toBeGreaterThan(early);
  expect(steady).toBe(1);
});

it("wavers only the open flame, a little, and never puts it out", () => {
  const lamps = [[0, 1, 0, 1, "", false, true], [1, 1, 0, 1, ""]];
  const powers = Array.from({ length: 60 }, (_, i) => sceneryLights(lamps, [0, 1, 4], 1, 23, i / 6).map(light => light[3]));
  expect(new Set(powers.map(([flame]) => flame)).size).toBeGreaterThan(30);
  for (const [flame, still] of powers) {
    expect(Math.abs(flame - 1)).toBeLessThan(.07);
    expect(still).toBe(1);
  }
});
