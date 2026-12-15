import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { belowWaterline, crossing, realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";

function landscape() {
  const world = createWorld({ seed: 31, packScopes: { "greek-drama": "full" } });
  const hidden = new Set();
  const closed = id => hidden.has(id);
  return { hidden, at(id) {
    world.actors.vale.place = id;
    const input = { id, world, painting: backdrop(id, world), traveler: "vale" };
    const site = realmSite(input);
    const style = site.region.describe(input, closed, closed);
    const view = ({ walk, previous, target, limit } = {}) =>
      realmWindow(input, site, walk, previous, target, closed, closed, limit);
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
])("retains terrain through preview, walk and arrival from %s to %s", (start, end) => {
  const { at, hidden } = landscape();
  const source = at(start);
  const rest = source.view();
  expect(cells(rest)).toContain(end);
  const preview = source.view({ target: end });
  expect(cells(preview)).toEqual(cells(rest));
  const destination = at(end);
  const route = joinSites(source.site, destination.site);
  const walk = { route, source: source.style };
  const crossing = destination.view({ walk });
  const arrival = destination.view({ previous: crossing });
  expect(arrival.trip.route).toBe(route);
  expect(cells(arrival)).toEqual(cells(crossing));
  expect(cells(arrival)).not.toContain(start);
  expect(cells(arrival)).not.toContain(end);
  expect(cells(arrival).length).toBeLessThanOrEqual(4);
  for (const neighbor of rest.neighbors) {
    const next = crossing.neighbors.find(n => n.site.id === neighbor.site.id);
    if (neighbor.site.id === end) continue;
    expect(next).toBeDefined();
    next.offset.forEach((v, i) => expect(v).toBeCloseTo(neighbor.offset[i] + route.shift[i]));
  }
  hidden.add(start);
  expect(destination.view({ previous: arrival }).trip).toBeNull();
  expect(cells(destination.view())).not.toContain(start);
});

it("uses visible exits, keeps the selected neighbor and honors the smaller device budget", () => {
  const { at, hidden } = landscape();
  const { view } = at("greek-delphi");
  const options = cells(view());
  expect(options.length).toBeGreaterThan(2);
  const target = options.at(-1);
  expect(cells(view({ target, limit: 2 }))).toEqual([options[0], target]);
  hidden.add(target);
  expect(cells(view({ target }))).not.toContain(target);
  expect(cells(at("forest-cottage").view())).toEqual(["forest-garden"]);
  expect(cells(at("greek-harbor").view())).toEqual([]);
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
