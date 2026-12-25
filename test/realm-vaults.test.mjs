import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { expect, it } from "vitest";
import { realmPaths, joinSites } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { greekWorld } from "../v2/card-game/realms/greek-world.mjs";
import { collisionProbe } from "./helpers/realm-collision.mjs";
import { geometry } from "../v2/card-game/realms/pond-world.mjs";
import { isVault } from "../v2/card-game/landscape/portals.mjs";

const destinations = ["lemnos", "sicily", "argos-tomb", "egypt-tomb", "scythian-crag"].map(v => "greek-" + v);

it.each(destinations)("walks through the mouth of %s on every land or ship approach", id => {
  expect(isVault(id)).toBe(true);
  const links = [...realmPaths.values()].filter(({ from, to }) => from === id || to === id);
  expect(links.length).toBeGreaterThan(0);
  for (const { from, to } of links) {
    const site = routeSite(id), outside = routeSite(id === from ? to : from);
    const out = joinSites(site, outside), back = joinSites(outside, site);
    const start = out.mark("vale", 0, 0);
    if (!out.road) expect(start.length, outside.id).toBeLessThanOrEqual(20.7);
    const t = 2.75 / start.length, gate = out.mark("vale", 0, t);
    expect(gate.z - start.z).toBeGreaterThan(2.6);
    expect(Math.abs(gate.x - start.x)).toBeLessThan(.55);
    // Both walks pass the same spot: the outward one, carried into the vault's own frame.
    const returning = back.mark("vale", 0, 1 - t);
    expect(returning.x).toBeCloseTo(gate.x - out.shift[0], 7);
    expect(returning.z).toBeCloseTo(gate.z - out.shift[2], 7);
  }
});

it.each(destinations)("keeps a physical roof above the walking lane at %s", id => {
  for (const seed of [17, 31]) {
    const mesh = geometry();
    greekWorld(mesh, { id, seed });
    const hit = collisionProbe({ rooms: [{ part: mesh.pack() }], batches: [] });
    expect(hit([-.9, .85, 2.54], [-.9, 2.65, 2.54])).toBeUndefined();
    expect(hit([-.9, 2.65, 2.54], [-.9, 6.2, 2.54])).toBeDefined();
  }
});

it.each(["greek-sicily", "greek-egypt-tomb"])("keeps Pagasae sails and coastal rock outside %s", async id => {
  const port = routeSite("greek-pagasae"), site = routeSite(id);
  const route = joinSites(port, site);
  const { rooms } = await prepareRealm(site, { id, seed: 31 }, { route, source: { id: port.id, seed: 31 } });
  const { vertices } = rooms.find(r => r.departing).part;
  expect(vertices.length).toBeGreaterThan(0);
  let inside = 0;
  for (let i = 0; i < vertices.length; i += 7) {
    const x = vertices[i], y = vertices[i + 1], z = vertices[i + 2];
    if (Math.abs(x) < 3.3 && z > -3.95 && z < 3 && y > .75 && y < 4.7) inside++;
  }
  expect(inside).toBe(0);
});
