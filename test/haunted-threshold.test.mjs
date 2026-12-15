import { it, expect } from "vitest";
import { collisionProbe } from "./helpers/realm-collision.mjs";
import { effects } from "../v2/card-game/shore-materials.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { lookingGlass } from "../v2/card-game/landscape/looking-glass.mjs";

import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { crossing, realmSite } from "../v2/card-game/realm-scenes.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";

function geometry(night) {
  const batches = buildTerrain(lookingGlass, { x: -13, y: 2, z: 7, night });
  expect(batches).toHaveLength(1);
  expect(batches[0].material).toBe("");
  return batches[0].vertices;
}

it("keeps the entire mirror assembly behind the Attic crossing", () => {
  const vertices = geometry(false);
  expect(vertices.length / 9).toBeLessThan(30000);
  const axis = n => vertices.filter((_, i) => i % 9 === n);
  expect(Math.min(...axis(0))).toBeGreaterThan(-13 - 3.2);
  expect(Math.max(...axis(0))).toBeLessThan(-13 + 3.2);
  expect(Math.min(...axis(1))).toBeLessThanOrEqual(2);
  expect(Math.max(...axis(1))).toBeGreaterThan(2 + 3.5);
  expect(Math.max(...axis(2))).toBeLessThanOrEqual(7 - .8);
  expect(Math.max(...axis(2)) - Math.min(...axis(2))).toBeGreaterThan(1);
});

it("relights the glass at night without moving the geometry", () => {
  const day = geometry(false), night = geometry(true);
  expect(day.length).toBe(night.length);
  expect(day.every((v, i) => i % 9 > 2 || v === night[i])).toBe(true);
  expect(day.some((v, i) => i % 9 === 6 && night[i] > 1.4 * v)).toBe(true);
});

function place(id, covered = false) {
  const world = createWorld({ seed: 31 });
  const input = { world, id, painting: backdrop(id, world) };
  const site = realmSite(input), region = site.region;
  return { site, id, region, local: region.describe(input, () => covered), actors: [] };
}

function materials({ batches }) {
  const tags = new Set();
  for (const { vertices } of batches)
    for (let j = 8; j < vertices.length; j += 9) tags.add(vertices[j]);
  return tags;
}

it("keeps the attic in the water reflection and respects a covered attic", async () => {
  for (const covered of [true, false]) {
    const { site, local } = place("pond", covered);
    const tags = materials(await prepareRealm(site, local));
    expect(tags.has(effects.reflection)).toBe(!covered);
    expect(tags.has(effects.glass)).toBe(false);
    expect(tags.has(effects.crossing)).toBe(false);
  }
  const attic = place("attic");
  expect(materials(await prepareRealm(attic.site, attic.local))).toEqual(new Set([effects.glass]));
});

it("crosses the water at the frame centre both ways and skips travel with reduced motion", async () => {
  const pond = place("pond"), attic = place("attic");
  for (const [a, b] of [[attic, pond], [pond, attic]]) {
    const move = { verb: "move", actorId: "vale" };
    expect(crossing(a, b.site, move, true)).toBe(false);
    const walk = crossing(a, b.site, move, false);
    const mesh = await prepareRealm(b.site, b.local, walk);
    const tags = materials(mesh);
    expect(tags.has(effects.reflection)).toBe(true);
    expect(tags.has(effects.crossing)).toBe(true);
    expect(tags.has(effects.glass)).toBe(false);
    const hit = collisionProbe(mesh);
    const [dx, dy, dz] = a === attic ? walk.route.shift : [0, 0, 0];
    const x = dx - .9, y = dy + .65, z = dz - 1.68;
    const center = [x, y + 1.84, z];
    const left = hit(center, [x - 2, center[1], z]);
    const right = hit(center, [x + 2, center[1], z]);
    expect(right[0] - left[0]).toBeGreaterThan(2.5);
    expect(right[0] - left[0]).toBeLessThan(2.7);
    for (const h of [.3, 1, 1.86]) {
      expect(hit([x, y + h, dz - 3.6], [x, y + h, dz])).toBeUndefined();
    }
    let last, crossings = 0;
    for (let i = 0; i <= 200; i++) {
      const p = walk.route.mark("vale", 0, i / 200);
      if (last && (p.z < z) !== (last.z < z)) {
        expect(Math.abs(p.x - (left[0] + right[0]) / 2)).toBeLessThan(.02);
        expect(p.y).toBeCloseTo(y);
        crossings++;
      }
      last = p;
    }
    expect(crossings).toBe(1);
  }
});
