import { watershed } from "../v2/card-game/landscape/watershed.mjs";
import { scenes, shorePlace, sceneLink, valleyJourney } from "../v2/card-game/shore-scenes.mjs";
import { crossing, realmSite, travelEvent } from "../v2/card-game/realm-scenes.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import {
  advance,
  placement,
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

it("uses the valley for visible expedition and rescue rooms and respects covered scenes", () => {
  const input = { id, traveler: "vale", painting: valley.sites[id][0] };
  const world = { actors: { vale: { place: id } }, wilderness: {} };
  for (const state of [
    { active: { vale: { depth: 1, stops: [{ room: id }] } } },
    { rescuing: { vale: { room: id } } },
  ]) {
    world.wilderness = state;
    expect(shorePlace({ ...input, world })).toBe(true);
    expect(realmSite({ ...input, world }).region).toBe(valley);
    expect(realmSite({ ...input, world, blocked: true })).toBeNull();
    expect(valley.describe({ id, world }, () => true).seen).toEqual([id]);
  }
});

it("follows the committed Earth Door destination even when the card points elsewhere", () => {
  const before = createWorld({ seed: 1 });
  const from = "forest-trail";
  const orb = "wilderness-earth-orb";
  before.actors.vale.place = from;
  before.usedUp = before.usedUp.filter(item => item !== orb);
  before.items[orb].holder = from;
  const action = legalActions(before, "vale").find(a => a.kind === "expedition" && a.phase === "enter");
  const { state: world, ok } = play(before, action, before.revision);
  expect(ok).toBe(true);
  const to = world.actors.vale.place;
  const event = travelEvent(world, "vale", from, to);
  expect(event.targetId).not.toBe(to);
  expect(travelEvent(world, "vale", from, event.targetId)).toBeUndefined();
  expect(travelEvent({ ...world, turn: world.turn + 1 }, "vale", from, to)).toBeUndefined();
  expect(travelEvent({ ...world, log: [{ ...event, accepted: false }] }, "vale", from, to)).toBeUndefined();
  const previous = { id: from, site: scenes.get(from), actors: [] };
  const target = realmSite({ id: to, world, traveler: "vale", painting: backdrop(to, world) });
  const saved = JSON.stringify(world);
  expect(crossing(previous, target, event, true)).toBe(false);
  const trip = crossing(previous, target, event, false);
  expect(trip.route).toBeUndefined();
  expect(trip.trail.id).toBe(valley.id);
  const next = world.wilderness.active.vale.stops[1].room;
  const arrived = { id: to, site: target, region: trip.trail, actors: [] };
  const second = crossing(arrived, scenes.get(next), { verb: "expedition" }, false);
  expect(second).toMatchObject(sceneLink(to, next));
  expect(second.route).toBeUndefined();
  expect(JSON.stringify(world)).toBe(saved);
  expect(crossing(previous, scenes.get("greek-well"), event, false)).toBe(false);
});

it("walks only connected valley trails in either direction, with matching rest cameras", () => {
  const sites = valleySites.map(s => s.id).filter(key => key !== "forest-cottage");
  const dist = sites.map(a => sites.map(b => {
    const edge = sceneLink(a, b);
    return a === b ? 0 : edge ? valley.mark("vale", edge.leg, 0).length : Infinity;
  }));
  for (const k of sites.keys())
    for (const i of sites.keys())
      for (const j of sites.keys()) dist[i][j] = Math.min(dist[i][j], dist[i][k] + dist[k][j]);
  for (const [i, a] of sites.entries()) for (const [j, b] of sites.entries()) {
    if (i >= j) continue;
    const trip = valleyJourney(a, b), back = valleyJourney(b, a);
    const route = trip.trail ?? valley;
    expect(trip.reverse).toBe(!back.reverse);
    expect(route.mark("vale", trip.leg, 0).length).toBeCloseTo(dist[i][j], 5);
    for (const [at, u] of [[a, +trip.reverse], [b, +!trip.reverse]]) {
      const camera = route.camera({ leg: trip.leg, u }, 390, 844, shoreFloor(844));
      const rest = valley.camera(scenes.get(at), 390, 844, shoreFloor(844));
      camera.forEach((v, k) => expect(v).toBeCloseTo(rest[k], 5));
    }
    for (let n = 0; n <= 20; n++) {
      const p = route.mark("vale", trip.leg, n / 20);
      expect(trailDistance(p.x, p.z)).toBeCloseTo(0, 6);
      expect(p.y).toBeCloseTo(grade(p.z), 6);
    }
  }
  expect(sceneLink("forest-trail", "wilderness-frostpine-ridge")).toBeNull();
  expect(valley.paths).toHaveLength(valleyPaths.length);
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
        const t = i / 20, u = reverse ? 1 - t : t;
        const camera = valley.camera(
          { leg, u },
          width,
          height,
          floor,
        );
        advance(state, { leg, from, reverse, step: { s: t, u, gait: 1, done: false } }, camera, floor, t, rect, cast);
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

it("frames the cottage window from the garden and the slate cap from Willowbrook", () => {
  for (const [id, x, y, z] of [
    ["forest-garden", -18.04, 2.5, 23.52],
    ["wilderness-willowbrook-bridge", 13.96, 1.37, 2.5],
  ]) {
    for (const [width, height] of [[390, 844], [1280, 850]]) {
      const floor = shoreFloor(height);
      const camera = valley.camera(scenes.get(id), width, height, floor);
      const p = projectFoot({ x, y, z }, camera, width, height, floor);
      expect(p.left / width).toBeGreaterThan(.06);
      expect(p.left / width).toBeLessThan(.94);
      expect(p.top / height).toBeGreaterThan(.1);
      expect(p.top / height).toBeLessThan(.7);
    }
  }
});

it("rebuilds the garden when its drain starts to run", () => {
  const style = (flags) => valley.describe(
    { id: "forest-garden", world: { packs: { "lonely-forest": { flags } } } },
    () => false,
  );
  const blocked = style({}), running = style({ "forest-path-cleared": true });
  expect([blocked.drained, running.drained]).toEqual([false, true]);
});

it("lights the trail at night", () => {
  const trail = valleySites.find((s) => s.id === "forest-trail");
  const { lights } = valley.describe({ id: trail.id, night: true }, () => false);
  expect(lights.some(([x, , z, power]) =>
    Math.hypot(x - trail.x, z - trail.z) < 4 && power > 1)).toBe(true);
});
