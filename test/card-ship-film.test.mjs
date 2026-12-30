import { expect, it } from "vitest";
import { packDefinitions, transports } from "../v2/card-game/pack-registry.mjs";
import { berth } from "../v2/card-game/landscape/gangplank.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { wideFrame } from "../v2/card-game/realms/pond-camera.mjs";
import { effects, theban } from "../v2/card-game/shore-materials.mjs";
import { shoreFloor } from "../v2/card-game/shore-route.mjs";
import { filmVoyage, voyageFor } from "../v2/card-game/voyage-shots.mjs";
import { walkSight } from "../v2/card-game/walk-sight.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const packScopes = Object.fromEntries(packDefinitions.filter(p => p.release).map(p => [p.id, "full"]));
const berths = ["greek-ship", "greek-scylla"].flatMap(ship => transports[ship].docks.map(dock => [ship, dock]));
const boarded = [...berths, ["greek-ship", "willows-landing"], ["greek-ship", "loft"]];
const no = () => false;
const inHull = (x, z) => Math.abs(x) < 5.12 && Math.abs(z) < 1.97 * Math.sqrt(1 - Math.abs(x / 5.12) ** 2.8);

async function moor(ship, dock, seed) {
  const world = createWorld({ seed, packScopes });
  world.actors.vale.place = ship;
  Object.assign(world.transports[ship], { dock, phase: "arrived", riders: ["vale"] });
  const input = { id: ship, world, painting: backdrop(ship, world), traveler: "vale" };
  const site = realmSite(input);
  const plan = realmWindow(input, site, null, no, no);
  const set = await prepareRealm(site, site.region.describe(input, no, no), null, undefined, plan.neighbors, plan.roads);
  return { site, ...set };
}

async function scenery(ship, dock, seed) {
  const { batches, rooms } = await moor(ship, dock, seed);
  const points = [];
  const face = corners => {
    if (Math.max(...corners.map(c => c[1])) < .62) return;
    const [a, b, c] = corners;
    const longest = Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[2] - q[2])));
    if (longest > 60) return;
    const n = Math.min(40, Math.max(1, Math.ceil(longest / .5)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const [x, y, z] = [0, 1, 2].map(k => a[k] + i / n * (b[k] - a[k]) + j / n * (c[k] - a[k]));
      if (y > .62 && y < 6 && !inHull(x, z)) points.push([x, z]);
    }
  };
  const faces = (v, stride, skip = no) => {
    for (let i = 0; i < v.length; i += 3 * stride)
      if (!skip(v[i + 8])) face([0, 1, 2].map(k => v.slice(i + k * stride, i + k * stride + 3)));
  };
  for (const room of rooms) if (room.id !== ship) faces(room.part.vertices, 7);
  for (const batch of batches) faces(batch.vertices, 9, effect =>
    effect >= 100 && effect < 192 || [effects.sky, theban.hills.effect].includes(effect % 64));
  return points;
}

it.each(berths)("keeps open water between the %s's berth at %s and the sea", async (ship, dock) => {
  const [east, south] = berth(ship, dock).fairway;
  for (const seed of [31, 2, 4, 6]) {
    const points = await scenery(ship, dock, seed);
    for (let s = 0; s <= 1; s += .125)
      expect(points.filter(([x, z]) => inHull(x - east * s, z - south * s)).length, `world ${seed} at ${s}`).toBeLessThan(12);
  }
}, 60000);

it.each(boarded)("keeps the traveller in sight as the %s sails from %s", async (ship, dock) => {
  for (const seed of [31, 4]) {
    const { site, batches, rooms } = await moor(ship, dock, seed), { x, y, z } = site.region.mark("vale", site.leg, site.u);
    const sight = walkSight({ batches, rooms: rooms.filter(room => room.id !== ship) }, [{ x, z }], 24);
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const still = wideFrame(site.region.camera({ leg: site.leg, u: site.u }, w, h, shoreFloor(h)), y, w, h);
      for (let at = 0; at <= 4600; at += 230) {
        const { drift, camera } = filmVoyage({ kind: "out", dock, start: 0 }, ship, at);
        const hidden = [.3, 1, 1.6].filter(up => sight.blocks(camera(still), [x + drift[0], y + up, z + drift[2]], 0));
        expect(hidden, `world ${seed}, ${w} wide, ${at} ms`).toEqual([]);
      }
    }
  }
}, 60000);

it("sails out when a course is set and in when she arrives, once each", () => {
  const at = (id, sea) => ({ id, sea, dock: "pond", terrain: { neighbors: [{ route: { link: { form: "gangway" } } }] } });
  expect(voyageFor(at("greek-ship", false), at("greek-ship", true))?.kind).toBe("out");
  expect(voyageFor(at("greek-ship", true), at("greek-ship", false))?.kind).toBe("in");
  expect(voyageFor(at("greek-ship", true), at("greek-ship", true))).toBeFalsy();
  expect(voyageFor(at("greek-ship", false), at("greek-ship", true), true)).toBeFalsy();
});

it("beaches the boat clear of the gangplank at Ajax's landing", async () => {
  const { offset } = berth("greek-scylla", "greek-ajax-landing"), { site, rooms } = await moor("greek-scylla", "greek-ajax-landing", 31);
  const { x, y, z } = site.region.mark("vale", site.leg, site.u), sight = [];
  for (const { part: { vertices } } of rooms) for (let i = 0; i < vertices.length; i += 7) {
    const [u, v, w] = [vertices[i] - x, vertices[i + 1] - y, vertices[i + 2] - z];
    if (Math.abs(u - 1.2) < .6 && v > .3 && v < 2.2 && w > 3.2 && w < 4.6) sight.push([u, v, w]);
  }
  expect(offset[0]).toBe(4);
  expect(sight).toEqual([]);
});

it.each(berths)("moors the %s at %s with her plank down and draws it in before she moves", (ship, dock) => {
  const film = (kind, at, skip) => filmVoyage({ kind, dock, start: 0, skip }, ship, at);
  const still = [1, 2, 3, 0, 0];
  for (const shot of [film("out", 0), film("in", 1e5), film("in", 0, true)]) {
    expect(Math.hypot(...shot.drift)).toBe(0);
    expect(shot.plank).toBe(1);
    shot.camera(still).forEach((n, i) => expect(n).toBeCloseTo(still[i]));
  }
  for (const kind of ["out", "in"]) for (let at = 0; at < 6000; at += 100) {
    const { drift, plank } = film(kind, at);
    if (plank > .05) expect(Math.hypot(...drift)).toBeLessThan(.05);
  }
  expect(film("out", 1e5).done && film("in", 1e5).done && film("sea", 1e5).done).toBe(true);
});
