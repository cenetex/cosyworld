import { expect, it } from "vitest";
import { countryside } from "../v2/card-game/landscape/countryside.mjs";
import { worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { buildThebes } from "../v2/card-game/shore-thebes.mjs";
import { theban } from "../v2/card-game/shore-materials.mjs";

it("keeps the mountain shrine and battlefield structures out of both trail cuts", () => {
  const site = routeSite("greek-cithaeron");
  const cut = countryside([], worldOrigin(site), 31).clearance(site);
  const solids = [theban.pillar, theban.frieze, theban.banner, theban.masonry, theban.lime];
  const faces = new Set();
  for (const { vertices: v } of buildTerrain(buildThebes, { seed: 31 })) {
    for (let i = 0; i < v.length; i += 54) {
      if (!solids.some(m => m.effect === v[i + 8])) continue;
      const span = axis => {
        const row = Array.from({ length: 6 }, (_, k) => v[i + k*9 + axis]);
        return [Math.min(...row), Math.max(...row)];
      };
      const [left, right] = span(0), [back, front] = span(2);
      if (left < 4 || right > 36 || front > -12) continue;
      faces.add(v[i + 8]);
      expect(cut(left, right, ...span(1), back, front), [left, back].join(",")).toBe(false);
    }
  }
  for (const m of [theban.pillar, theban.frieze, theban.banner]) expect(faces.has(m.effect)).toBe(true);
});

it("keeps both banks continuous under the battlefield camera and the Hollow path", () => {
  const site = routeSite("greek-battlefield");
  const cut = countryside([], worldOrigin(site), 31).clearance(site);
  const { vertices } = buildTerrain(buildThebes, { seed: 31 }).find(b => !b.material);
  const banks = new Set();
  for (let i = 0; i < vertices.length; i += 54) {
    if (vertices[i+8] !== theban.meadow.effect) continue;
    const bounds = [0,1,2].flatMap(axis => {
      const values = Array.from({ length: 6 }, (_, k) => vertices[i+k*9+axis]);
      return [Math.min(...values), Math.max(...values)];
    });
    const [left, right,,,back, front] = bounds;
    if (left < 7 || right > 14 || back < -25 || front > -4) continue;
    banks.add(back < -12 ? "rear" : "front");
    expect(cut(...bounds), bounds.join(",")).toBe(false);
  }
  expect(banks.size).toBe(2);
});

it("keeps Scythia's foreground plaza paved beside the downhill road", () => {
  const site = routeSite("greek-road-scythia");
  const cut = countryside([], worldOrigin(site), 31).clearance(site);
  for (const z of [.27,1.18,2.09,3]) {
    for (let x = -3; x <= 3; x++) {
      expect(cut(x-.595,x+.595,.45,.65,z-.455,z+.455)).toBe(false);
    }
  }
});
