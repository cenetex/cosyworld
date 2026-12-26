import { expect, it } from "vitest";
import { joinSites, realmPaths } from "../v2/card-game/realm-routes.mjs";
import { overland, realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const world = createWorld({ seed: 31 });
const input = id => ({ id, world, traveler: "vale", painting: backdrop(id, world) });
const nothing = () => false, everything = () => true;
const crossesLand = route => overland(route) || route.link?.form === "cliff";
const links = [...realmPaths.values()].flatMap(({ from, to }) => [[from, to], [to, from]])
  .map(([id, far]) => [realmSite(input(id)), realmSite(input(far))])
  .filter(([site, far]) => site?.region.streamed && far);

it("lays the same land around a place whether or not its roads are known", () => {
  for (const [site, far] of links) {
    if (!crossesLand(joinSites(far, site))) continue;
    const { roads, neighbors } = realmWindow(input(site.id), site, null, everything, everything);
    expect(roads.some(road => crossesLand(road.route)), site.id).toBe(true);
    expect(roads.filter(road => crossesLand(road.route)).every(road => road.unseen), site.id).toBe(true);
    expect(neighbors, site.id).toEqual([]);
  }
});

it("keeps every hidden road unseen until it is walked", async () => {
  const [site, far] = links.find(([a, b]) => a.id.startsWith("greek-road-") && overland(joinSites(b, a)));
  const style = site.region.describe(input(site.id), nothing);
  const { roads } = realmWindow(input(site.id), site, null, everything, everything);
  const size = async roads => (await prepareRealm(site, style, null, undefined, [], roads))
    .batches.reduce((sum, { vertices }) => sum + vertices.length, 0);
  const shown = roads.map(road => ({ ...road, unseen: false }));
  expect(await size(roads)).toBeLessThan(await size(shown));
  const walk = { route: joinSites(site, far), source: style, departure: site };
  const trip = realmWindow(input(far.id), far, walk, everything, everything);
  expect(trip.neighbors).toEqual([]);
});
