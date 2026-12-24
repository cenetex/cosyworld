import { expect, it } from "vitest";
import { fogView } from "../v2/card-game/black-fog.mjs";
import { giantLamp, giantsSeen, skylineGiant } from "../v2/card-game/landscape/skyline-giants.mjs";
import { mapOrigin as worldOrigin, realmPlaces } from "../v2/card-game/realm-routes.mjs";
import { routeSite as site } from "../v2/card-game/realm-scenes.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";

const count = id => giantsSeen(site(id)).length;

it("shows the two giants from the city and never from the far shores or below the ground", () => {
  for (const id of ["greek-assembly", "greek-troezen", "greek-corinth"]) expect(count(id), id).toBe(2);
  for (const id of ["greek-troy", "greek-lemnos", "greek-underworld", "greek-jocasta-rooms"]) expect(count(id), id).toBe(0);
});

it("stands every giant behind every place that sees it, with its lamp above the roofs", () => {
  for (const id of realmPlaces) for (const giant of giantsSeen(site(id))) {
    const fixed = worldOrigin(site(id)), at = site(id).region.mark("vale", site(id).leg, site(id).u);
    let front = -Infinity;
    for (const { vertices } of buildTerrain(kit => skylineGiant(kit, giant, fixed, false)))
      for (let i = 2; i < vertices.length; i += 9) front = Math.max(front, vertices[i]);
    expect(front, id).toBeLessThan(at.z - 20);
    expect(giantLamp(giant, fixed)[1] + fixed[1]).toBeGreaterThan(35);
  }
});

it("lights the lamps from dusk until dawn and draws them where they stand", () => {
  const lamp = hour => [...fogView({ hour, camera: [0, 2, 9, 0], projection: [1, 1.5, .7], beacons: [[10, 42, -91, 1]] }).beacons];
  expect(lamp(12)[3]).toBe(0);
  for (const hour of [17, 18, 0, 4]) expect(lamp(hour)[3], hour).toBeGreaterThan(.9);
  expect(lamp(0)[0]).toBeCloseTo(.6);
  expect(lamp(0)[1]).toBeCloseTo(1.3);
  expect(lamp(0)[2]).toBeCloseTo(100);
});
