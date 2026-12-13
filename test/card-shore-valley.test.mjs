import { expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { trailRoutes } from "../v2/card-game/shore-route.mjs";
import {
  grade,
  trailDistance,
  valleyPaths,
  valleySites,
} from "../v2/card-game/landscape/valley.mjs";

it("keeps the two pack maps connected only along existing trails", () => {
  const expected = new Set();
  const edge = (a, b) => [a, b].sort().join("/");
  const places = {
    ...packDefinition("lonely-forest").places,
    ...packDefinition("wilderness").places,
  };
  for (const [id, place] of Object.entries(places))
    for (const to of place.exits) expected.add(edge(id, to));
  expected.add(edge("forest-trail", "wilderness-mossy-crossroads"));
  expect(valleySites.map((s) => s.id).sort()).toEqual(
    Object.keys(places).sort(),
  );
  expect(new Set(valleySites.map((s) => s.biome)).size).toBe(6);
  expect(valleyPaths.map((p) => edge(p.from, p.to)).sort()).toEqual(
    [...expected].sort(),
  );
  const routes = trailRoutes(valleyPaths);
  for (const [i, path] of valleyPaths.entries()) {
    for (const u of [0, 1]) {
      const id = u ? path.to : path.from;
      const { x, z } = valleySites.find((s) => s.id === id);
      expect(routes.mark("vale", i, u)).toMatchObject({ x, y: grade(z), z });
    }
    for (let k = 0; k <= 20; k++) {
      const { x, y, z } = routes.mark("vale", i, k / 20);
      expect(y).toBeCloseTo(grade(z), 8);
      expect(trailDistance(x, z)).toBeCloseTo(0, 8);
    }
  }
});
