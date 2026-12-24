import { expect, it } from "vitest";
import { buildAttica } from "../v2/card-game/landscape/attica.mjs";
import { carvedStair } from "../v2/card-game/landscape/carved-stair.mjs";
import { authoredLink } from "../v2/card-game/landscape/terraces.mjs";
import { worldOrigin } from "../v2/card-game/landscape/bearings.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { collisionProbe } from "./helpers/realm-collision.mjs";

const link = authoredLink(carvedStair.site, carvedStair.top);
const walk = carvedStair.way(link, 0, 0, 0);
const flights = walk.decks.reduce((all, deck, i) => {
  if (!deck.stepped) return all;
  if (!walk.decks[i - 1].stepped) all.push([]);
  all.at(-1).push(deck);
  return all;
}, []);

it("climbs the carved stair by human steps with a landing each dozen", () => {
  expect(flights).toHaveLength(3);
  for (const flight of flights) {
    expect(flight.length).toBeGreaterThanOrEqual(10);
    expect(flight.length).toBeLessThanOrEqual(12);
    for (const { a, b } of flight) {
      expect(b[1] - a[1]).toBeGreaterThan(0.15);
      expect(b[1] - a[1]).toBeLessThan(0.17);
      expect(Math.abs(b[0] - a[0])).toBeGreaterThanOrEqual(0.3);
    }
  }
});

it("sets the altar at the head of the stair, well above its foot", () => {
  const at = id => worldOrigin({ id, region: { streamed: true } });
  const [from, to] = ["greek-road-theban-stair", "greek-heracles-altar"].map(at);
  expect(to[1] - from[1]).toBeCloseTo(carvedStair.rise);
  expect(walk.ends.at(-1)[1] - walk.ends[0][1]).toBeCloseTo(carvedStair.rise);
});

it("lays stone under the way from the wall to the altar", () => {
  const batches = [...buildTerrain(kit => buildAttica(kit, { ...link, ...walk }, false))];
  const hit = collisionProbe({ rooms: [], batches });
  for (const [x, y, z] of walk.ends.filter(([x, y]) => y === walk.ends.at(-1)[1] && x > -1.5))
    expect(hit([x, y + 0.1, z], [x, y - 0.3, z])).toBeDefined();
});
