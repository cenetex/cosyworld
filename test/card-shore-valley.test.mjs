import { watershed } from "../v2/card-game/landscape/watershed.mjs";
import { scenes, shorePlace } from "../v2/card-game/shore-scenes.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import {
  advance,
  placement,
  progress,
  trailRoutes,
  groupClose,
  projectFoot,
  shoreFloor,
} from "../v2/card-game/shore-route.mjs";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import {
  grade,
  spans,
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

it("climbs through the foothills with level bridge landings and gentle woodland rises", () => {
  expect(grade(-25) - grade(11)).toBeGreaterThan(4);
  expect(grade(-14)).toBeGreaterThan(grade(11) + 1.5);
  expect(grade(18) - grade(24)).toBeGreaterThan(0.6);
  for (const { z, north } of spans) {
    if (north) continue;
    expect(grade(z - 1)).toBe(grade(z + 1));
  }
  for (const { points } of valleyPaths)
    for (const [i, [x, y, z]] of points.entries()) {
      if (!i) continue;
      const [a, h, b] = points[i - 1];
      expect(Math.abs(y - h)).toBeLessThanOrEqual(0.38 * Math.hypot(x - a, z - b));
    }
});

const id = "wilderness-mossy-crossroads";
const valley = scenes.get(id).region;

it("reserves journey and rescue scenes for the illustrated stage", () => {
  const input = { id, traveler: "vale", painting: valley.sites[id][0] };
  const world = { actors: { vale: { place: id } }, wilderness: {} };
  expect(shorePlace({ ...input, world })).toBe(true);
  world.wilderness.active = { vale: { depth: 1, stops: [{ room: id }] } };
  expect(shorePlace({ ...input, world })).toBe(false);
  world.wilderness = { rescuing: { vale: { room: id } } };
  expect(shorePlace({ ...input, world })).toBe(false);
});

it("keeps two streams continuous and hamlets dry between seeds", () => {
  const variants = new Set();
  for (const seed of [0, 1, 2, 7, 11, 23, 53, 72, 143]) {
    const { field, brook, branch, homes, climateAt } = watershed(seed);
    variants.add(JSON.stringify([brook(5), branch(-7), homes]));
    for (const site of valleySites)
      expect(climateAt(site.x, site.z).biome).toBe(site.biome);
    for (let z = -35; z < 30; z += 0.25)
      expect(field.surface(brook(z), z).y).toBeLessThan(0);
    for (let x = -19; x <= brook(branch(x)); x += 0.25)
      expect(field.surface(x, branch(x)).y).toBeLessThan(0);
    expect(homes.some((h) => h.cottage)).toBe(true);
    for (const town of [0, 1])
      expect(homes.some((h) => h.town === town)).toBe(true);
    for (const h of homes) {
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          expect(
            field.surface(h.x + i * 2.1 * h.size, h.z + j * 1.75 * h.size).y,
          ).toBeCloseTo(0.38, 2);
      for (const other of homes)
        if (h !== other)
          expect(
            Math.hypot(h.x - other.x, h.z - other.z),
          ).toBeGreaterThanOrEqual(5.8);
    }
  }
  expect(variants.size).toBe(9);
});

it("keeps the lens above hills and the party in frame on long crossings", () => {
  const fields = [0, 3, 23, 143].map((seed) => watershed(seed).field);
  for (const [width, height] of [
    [390, 844],
    [1280, 760],
  ]) {
    const floor = shoreFloor(height),
      close = groupClose(width, height, floor);
    for (const [leg, path] of valley.paths.entries()) {
      expect(path.follow).toBe(true);
      for (let i = 0; i <= 30; i++) {
        const u = i / 30;
        const camera = valley.camera({ leg, u }, width, height, floor);
        const [x, y, z] = camera;
        for (const f of fields)
          expect(y - f.surface(x, z).y).toBeGreaterThan(0.8);
        for (const actor of ["vale", "moth", "keeper"]) {
          const foot = projectFoot(
            valley.mark(actor, leg, u, close),
            camera,
            width,
            height,
            floor,
          );
          expect(foot.left / width).toBeGreaterThan(0.1);
          expect(foot.left / width).toBeLessThan(0.9);
        }
      }
    }
  }
});

it("reproduces a valley mesh and stays inside the WebGL upload limits", async () => {
  const build = await valley.load();
  const render = (seed, night = false) => {
    const style = valley.describe(
      { world: { run: { seed } }, night, id },
      () => false,
    );
    const hash = createHash("sha256");
    const batches = buildTerrain(build, style);
    expect(batches.length).toBeLessThanOrEqual(16);
    const trees = batches.find(({ material }) => !material).vertices;
    const surfaces = new Set();
    for (let i = 8; i < trees.length; i += 9) surfaces.add(trees[i]);
    expect(surfaces.has(25), "tree bark").toBe(true);
    expect(surfaces.has(26), "canopy").toBe(true);
    for (const { material, vertices } of batches) {
      if (material) expect(style.materials[material]).toBeTruthy();
      expect(vertices.length / 9).toBeLessThanOrEqual(200000);
      hash.update(vertices);
    }
    return hash.digest("hex");
  };
  expect(render(0)).toBe(render(0));
  expect(render(23)).not.toBe(render(0));
  expect(render(23, true)).not.toBe(render(23));
});

it("keeps travelling companions inside a narrow phone frame through the full walk", () => {
  const width = 320,
    height = 800,
    floor = shoreFloor(height);
  const rect = { width, height, left: 0, top: 0 };
  const cast = { children: [], getBoundingClientRect: () => rect };
  const actors = ["vale", "moth", "keeper"].map((id) => ({
    id,
    pose: "walk",
    figure: {
      dataset: {},
      hasAttribute: () => false,
      style: { setProperty() {}, removeProperty() {} },
    },
  }));
  const from = new Set(actors.map((a) => a.id));
  const state = { region: valley, traveler: "vale", actors };
  for (const leg of valley.paths.keys())
    for (const reverse of [true, false]) {
      for (let i = 0; i < 20; i++) {
        const t = i / 20;
        const camera = valley.camera(
          { leg, u: progress(t, reverse) },
          width,
          height,
          floor,
        );
        advance(state, { leg, from, reverse }, camera, floor, t, rect, cast);
        for (const { figure } of actors) {
          const foot = projectFoot(
            placement.get(figure).point,
            camera,
            width,
            height,
            floor,
          );
          expect(foot.left).toBeGreaterThan(40);
          expect(foot.left).toBeLessThan(width - 40);
        }
      }
    }
});
