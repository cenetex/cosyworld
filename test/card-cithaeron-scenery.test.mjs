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
