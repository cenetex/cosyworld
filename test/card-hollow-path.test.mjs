import { expect, it } from "vitest";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { greekWorld } from "../v2/card-game/black-pond/ink/greek-world.mjs";

const id = "greek-polynices-hollow";

it("enters the Hollow beyond the battlefield in depth, in both directions", () => {
  const a = routeSite("greek-battlefield"), b = routeSite(id);
  const outward = joinSites(a, b), home = joinSites(b, a);
  const start = outward.mark("vale", 0, 0);
  let prior = start.z;
  for (let i = 1; i <= 64; i++) {
    const point = outward.mark("vale", 0, i / 64);
    const back = home.mark("vale", 0, 1 - i / 64);
    expect(point.z).toBeLessThan(prior);
    expect(Math.abs(point.x - start.x)).toBeLessThan(1.5);
    expect(point.z + outward.origin[2]).toBeCloseTo(back.z + home.origin[2], 8);
    prior = point.z;
  }
  expect(start.z - prior).toBeGreaterThan(12);
});

it("carries the saved rites into the same world mesh at the Hollow", () => {
  const grave = state => {
    const mesh = geometry();
    greekWorld(mesh, { id, seed: 17, painting: "polynices-hollow-" + state + "-day.webp" });
    const { vertices } = mesh.pack();
    let count = 0;
    for (let i = 0; i < vertices.length; i += 7)
      if (Math.abs(vertices[i]) < 1.38 && vertices[i + 1] > .66 && Math.abs(vertices[i + 2] + 1.68) < .8)
        count++;
    return count;
  };
  const scenes = ["fallen", "anointed", "veiled", "buried"].map(grave);
  expect(new Set(scenes).size).toBe(4);
  expect(Math.min(...scenes)).toBeGreaterThan(grave("unknown") + 900);
});
