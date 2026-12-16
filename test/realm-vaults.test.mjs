import { expect, it } from "vitest";
import { realmPaths, joinSites } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { greekWorld } from "../v2/card-game/black-pond/ink/greek-world.mjs";
import { collisionProbe } from "./helpers/realm-collision.mjs";
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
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
    expect(start.length, outside.id).toBeLessThanOrEqual(20.7);
    const t = 2.75 / start.length, gate = out.mark("vale", 0, t);
    expect(gate.z - start.z).toBeGreaterThan(2.6);
    expect(Math.abs(gate.x - start.x)).toBeLessThan(.55);
    const returning = back.mark("vale", 0, 1 - t);
    expect(returning.x + back.origin[0]).toBeCloseTo(gate.x + out.origin[0], 7);
    expect(returning.z + back.origin[2]).toBeCloseTo(gate.z + out.origin[2], 7);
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
