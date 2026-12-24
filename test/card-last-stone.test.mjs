import { expect, it } from "vitest";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { lastStone, seesLastStone } from "../v2/card-game/landscape/last-stone.mjs";
import { mapOrigin as worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { routeSite as site } from "../v2/card-game/realm-scenes.mjs";

const bounds = fixed => {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const { vertices } of buildTerrain(kit => lastStone(kit, fixed, false)))
    for (let i = 0; i < vertices.length; i += 9) for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], vertices[i + k] + fixed[k]);
      high[k] = Math.max(high[k], vertices[i + k] + fixed[k]);
    }
  return [...low, ...high];
};

it("keeps the last stone in one place in the world, whichever Theban street looks at it", () => {
  const streets = ["greek-well", "greek-palace", "greek-road-theban-stair", "greek-heracles-altar"].map(site);
  expect(streets.every(seesLastStone)).toBe(true);
  expect(seesLastStone(site("greek-athens"))).toBe(false);
  const [first, ...rest] = streets.map(place => bounds(worldOrigin(place)));
  for (const other of rest) other.forEach((v, i) => expect(v).toBeCloseTo(first[i], 3));
});

it("stands the last stone behind every place that sees it", () => {
  const front = bounds([0, 0, 0])[5];
  for (const id of ["greek-heracles-altar", "greek-road-theban-stair"]) expect(front).toBeLessThan(worldOrigin(site(id))[2] - 4);
});
