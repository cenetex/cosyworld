import { expect, it } from "vitest";
import { collisionProbe } from "./helpers/realm-collision.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { realmPlaces, realmPaths } from "../v2/card-game/realm-routes.mjs";
import { crossing, realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { landscapeCache } from "../v2/card-game/shore-terrain.mjs";
import { groupClose, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { planTrip, tripAt } from "../v2/card-game/walk-trip.mjs";
import { gateway } from "../v2/card-game/landscape/gateways.mjs";

const full = process.env.CW_FULL_REALM === "1";
const packScopes = Object.fromEntries(packDefinitions.filter(p => p.release).map(p => [p.id, "full"]));
const world = createWorld({ seed: 31, packScopes });
const cache = landscapeCache();
const closed = () => false;
function at(id) {
  world.actors.vale.place = id;
  const input = { id, world, painting: backdrop(id, world, closed), traveler: "vale" };
  const site = realmSite(input);
  return { site, id, input, local: site.region.describe(input, closed, closed), actors: [] };
}

// The harbour and Piraeus reach the pond aboard the Charybdis, a voyage no one walks.
const crossings = [
  ["greek-acropolis", "greek-athens"], ["greek-olive-press", "greek-wine-press"],
  ["greek-eleusis", "greek-eleusis-lower-precinct"], ["greek-eleusis-lower-precinct", "greek-road-descent"],
  ["greek-road-descent", "greek-underworld"],
  ["greek-greek-camp", "greek-trojan-camp-lane"], ["greek-aether", "greek-aether-asphodel"],
  ["greek-aether-asphodel", "greek-aether-bank"], ["greek-cithaeron-shrine", "greek-seven-gates"],
  ["greek-argive-jury", "greek-mycenae-palace"],
  ["greek-palace", "greek-well"], ["greek-palace", "greek-road-theban-stair"],
  ["greek-heracles-altar", "greek-road-theban-stair"],
  ["pond", "greek-ship"], ["greek-harbor", "greek-ship"], ["greek-piraeus", "greek-ship"],
  ["attic", "pond"], ["attic", "forest-cottage"], ["forest-cottage", "loft"], ["behind-station", "boardyai-parlour"],
  ["wilderness-mirror-tarn", "wilderness-whispering-glade"], ["greek-divine-heights", "solar-cloud-landing"],
  ["greek-corinth", "greek-road-isthmian-grove"], ["greek-pagasae", "greek-pherae"],
  ["greek-acharnae", "greek-acharnae-stall"], ["greek-well", "wilderness-willowbrook-bridge"],
  ["greek-north-gate", "greek-road-athens-marathon"], ["greek-assembly", "greek-demos-house"],
  ["greek-jury-house", "greek-thinkery"], ["greek-academy-gallery", "greek-academy-workshop"],
  ["greek-road-royal", "greek-troy"],
  ["greek-scylla", "greek-lemnos"], ["greek-scylla", "greek-sicily"], ["greek-scylla", "greek-egypt-tomb"],
  ["greek-scylla", "greek-aulis"], ["greek-scylla", "greek-troy-beach"], ["greek-ajax-landing", "greek-greek-camp"],
  ["greek-scylla", "greek-pagasae"], ["greek-scylla", "greek-thrace"], ["greek-scylla", "greek-tauris"],
  ["greek-ajax-landing", "greek-scylla"], ["willows-landing", "greek-ship"], ["hoppycat-signal-jetty", "greek-ship"],
  ["pavilion", "willows-bank"], ["greek-ship", "loft"],
];
// A voyage between two of the Scylla's docks is sailed, never walked.
const paths = full ? [...realmPaths.values()].filter(p => !p.voyage).map(({ from, to }) => [from, to]) : crossings;
const checks = paths.flatMap(([a, b]) => [[a, b], [b, a]]);
if (full) for (const id of realmPlaces) checks.push([null, id]);

// A gated walk is only taken once its gate is open, so check it with the gate open.
const opened = { "greek-road-descent": ["greek-eleusis-lower-precinct"] };
it.each(checks)("keeps feet supported, bodies clear and cameras open from %s to %s", async (from, to) => {
  world.opened = gateway(from, to) ? opened : undefined;
  const previous = from && at(from);
  const { site, input, local } = at(to);
  const walk = previous && crossing(previous, site, { verb: "move", actorId: "vale" }, false);
  if (previous) expect(walk).toBeTruthy();
  const { trip, neighbors, roads, views } = realmWindow(input, site, walk, closed, closed, 4);
  const mesh = await prepareRealm(site, local, trip, cache, neighbors, roads, views);
  const route = walk?.route ?? site.region, leg = walk?.leg ?? site.leg;
  const samples = Array.from({ length: walk ? 65 : 1 }, (_, i) => {
    const u = walk ? (walk.reverse ? 1 - i / 64 : i / 64) : site.u;
    return { u, t: walk ? i / 64 : 1, point: route.mark("vale", leg, u) };
  });
  for (const [w, h] of [[390, 844], [1280, 850]]) {
    const floor = shoreFloor(h), close = groupClose(w, h, floor);
    const slots = { departureSlot: 0, lastSlot: 0 };
    if (!walk) samples[0].eyes = [...samples[0].eyes ?? [], route.camera(site, w, h, floor)];
    else for (const visit of [0, 1, 2]) {
      const plan = planTrip(walk, site.region, { w, h, floor, slots }, mesh, visit);
      for (let i = 0; i <= 32; i++) {
        const { u, s, k, blend, shot } = tripAt(walk, plan, plan.ms * i / 32);
        const point = route.mark("vale", leg, u, close);
        samples.push({ u, t: blend, point, eyes: [shot.camera(k, point, s)] });
      }
    }
  }
  const depths = samples.map(s => s.point.z);
  const hit = collisionProbe(mesh, Math.min(...depths) - 20, Math.max(...depths) + 28);
  for (const { u, t, point, eyes = [] } of samples) {
    const { x, y, z, climb } = point;
    if (climb?.weight === 1 && climb.height > .14) {
      const rung = y - climb.height + climb.pitch * Math.round(climb.height / climb.pitch);
      expect(hit([x - .1, rung, z], [x + .4, rung, z], t), "rung " + u).toBeDefined();
    }
    expect(hit([x, y + .16, z], [x, y - .16, z], t), "floor " + u).toBeDefined();
    for (const eye of eyes) expect(hit([x, y + 1.55, z], eye, t), "camera at " + u).toBeUndefined();
    if (walk && eyes.length) continue;
    expect(hit([x, y + .19, z], [x, y + 1.57, z], t), "body " + u).toBeUndefined();
    for (const [dx, dz] of [[.15, 0], [-.15, 0], [0, .15], [0, -.15]]) {
      const betweenShins = dx > 0 && climb?.weight > .85;
      const base = betweenShins ? .72 : .24;
      expect(hit([x + dx, y + base, z + dz], [x + dx, y + 1.73, z + dz], t), "torso " + u).toBeUndefined();
    }
  }
});
