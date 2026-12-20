import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { worldTrails } from "../v2/card-game/realm-routes.mjs";
import { crossing, realmSite } from "../v2/card-game/realm-scenes.mjs";

const packScopes = Object.fromEntries(packDefinitions.filter(p => p.release).map(p => [p.id, "full"]));
const world = createWorld({ seed: 31, packScopes });
const closed = () => false;
function at(id) {
  world.actors.vale.place = id;
  const input = { id, world, painting: backdrop(id, world, closed), traveler: "vale" };
  const site = realmSite(input);
  return { site, id, input, local: site.region.describe(input, closed, closed), actors: [] };
}

it.each([["greek-harbor"], ["greek-piraeus"], ["hoppycat-signal-jetty"], ["pond"], ["willows-landing"], ["loft"]])("boards the Charybdis from %s by a gangplank, not a road", dock => {
  expect([...worldTrails()].some(({ from, to }) => [from, to].includes(dock) && [from, to].includes("greek-ship"))).toBe(false);
  for (const [from, to] of [[dock, "greek-ship"], ["greek-ship", dock]]) {
    const walk = crossing(at(from), at(to).site, { verb: "move", actorId: "vale" }, false);
    expect(walk.route.kind).toBe("gangway");
    expect(walk.route.link.form).toBe("gangway");
    expect(walk.route.mark("vale", walk.leg, 0).length).toBeLessThan(dock === "hoppycat-signal-jetty" ? 20 : 12);
  }
});

it("keeps the harbour in view for the whole gangplank", () => {
  const walk = crossing(at("greek-harbor"), at("greek-ship").site, { verb: "move", actorId: "vale" }, false);
  expect(walk.route.continuous).toBe(true);
});

it.each([["greek-pagasae"], ["greek-thrace"], ["greek-tauris"], ["greek-ajax-landing"], ["greek-troy-beach"],
  ["greek-aulis"], ["greek-lemnos"], ["greek-sicily"], ["greek-egypt-tomb"]])("boards the Scylla from %s by a gangplank, not a road", dock => {
  expect([...worldTrails()].some(({ from, to }) => [from, to].includes(dock) && [from, to].includes("greek-scylla"))).toBe(false);
  for (const [from, to] of [[dock, "greek-scylla"], ["greek-scylla", dock]]) {
    const walk = crossing(at(from), at(to).site, { verb: "move", actorId: "vale" }, false);
    expect(walk.route.link.form).toBe("gangway");
    expect(walk.route.mark("vale", walk.leg, 0).length).toBeLessThan(16);
  }
});

it("sails the Scylla's voyages between her docks instead of laying a walk over the sea", () => {
  const voyages = [...worldTrails()].filter(trail => trail.voyage);
  expect(voyages.length).toBeGreaterThan(5);
  for (const { from, to } of voyages) {
    expect(from).not.toBe("greek-scylla");
    expect(to).not.toBe("greek-scylla");
    for (const dock of [from, to]) {
      const walk = crossing(at(dock), at("greek-scylla").site, { verb: "move", actorId: "vale" }, false);
      expect(walk.route.link.form, dock).toBe("gangway");
    }
  }
});

it.each([["greek-lemnos"], ["greek-sicily"], ["greek-egypt-tomb"]])("lays a timber jetty out of %s to the Scylla's plank", dock => {
  const walk = crossing(at("greek-scylla"), at(dock).site, { verb: "move", actorId: "vale" }, false);
  expect(walk.route.link.pier.length).toBeGreaterThan(2);
});
