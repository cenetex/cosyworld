import { expect, it } from "vitest";
import { exits } from "../v2/card-game/rules.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { realmPlaces, realmPaths, joinSites, previewSign, worldOrigin, worldTrails } from "../v2/card-game/realm-routes.mjs";
import { sceneLink } from "../v2/card-game/shore-scenes.mjs";
import { realmSite, crossing } from "../v2/card-game/realm-scenes.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { berth } from "../v2/card-game/landscape/gangplank.mjs";
import { cameraBeat, projectFoot, shoreFloor, walkMs, travelMs } from "../v2/card-game/shore-route.mjs";

const world = createWorld({ opening: true, seed: 143 });
const site = id => realmSite({ id, world, painting: backdrop(id, world), traveler: "vale" });
const shared = (a, b) => a.region === b.region && !a.region.streamed && sceneLink(a.id, b.id);

it("gives different destinations different walks from the same junction", () => {
  let checked = 0;
  for (const id of realmPlaces) {
    const a = site(id);
    if (!a || !entityActive(world, id)) continue;
    const ways = exits(world, id, "vale").map(site).filter(Boolean);
    if (ways.length < 2) continue;
    const walks = ways.map(b => {
      const local = shared(a, b);
      const path = local ? a.region : joinSites(a, b);
      const leg = local?.leg ?? 0;
      const at = t => path.mark("vale", leg, local?.reverse ? 1 - t : t);
      const start = at(0);
      return JSON.stringify([.25, .5, .75, 1].map(t => {
        const p = at(t);
        return [p.x - start.x, p.y - start.y, p.z - start.z].map(n => Math.round(n * 100));
      }));
    });
    expect(new Set(walks).size, id).toBe(ways.length);
    checked++;
  }
  expect(checked).toBeGreaterThanOrEqual(77);
});

it("uses the walking direction for previews both ways at the harbor, valley, cottage and city fork", () => {
  for (const [a, b, facing] of [
    ["greek-harbor", "greek-road-thebes", -1],
    ["wilderness-mossy-crossroads", "wilderness-ferns-hollow", -1],
    ["wilderness-mossy-crossroads", "wilderness-willowbrook-bridge", 1],
    ["forest-garden", "forest-cottage", -1],
    ["greek-city-road-fork", "greek-civic-avenue", -1],
    ["greek-city-road-fork", "greek-north-gate", 1],
  ]) {
    expect(previewSign(site(a), b, sceneLink(a, b))).toBe(facing);
    expect(previewSign(site(b), a, sceneLink(b, a))).toBe(-facing);
  }
});

it("keeps the party on the sloping stones at Delphi", () => {
  const from = site("greek-delphi");
  for (const to of ["greek-ion-court", "greek-oeta", "greek-road-sacred-way"]) {
    const route = joinSites(from, site(to));
    expect(route.link.rise).not.toBe(0);
    for (let step = 0; step <= 20; step++) {
      for (const actor of ["vale", "keeper"]) {
        const { x, y, z } = route.mark(actor, 0, step / 20);
        const deck = route.link.decks.find(({ a, b }) => x >= a[0] && x <= b[0]);
        if (!deck) continue;
        const { a, b } = deck;
        const t = (x - a[0]) / (b[0] - a[0]);
        expect(y).toBeCloseTo(a[1] + (b[1] - a[1]) * t, 6);
        expect(Math.abs(z - a[2] - (b[2] - a[2]) * t)).toBeLessThan(1.8);
      }
    }
  }
});

it("matches walking pace across local spans and eases longer journeys into a bounded travelling shot", () => {
  const speeds = [...realmPaths.values()].map(({ from, to }) => {
    const a = site(from), b = site(to), local = shared(a, b);
    const path = local ? a.region : joinSites(a, b);
    const leg = local?.leg ?? 0;
    const ms = walkMs(path, leg);
    expect(ms).toBeGreaterThanOrEqual(1600);
    expect(ms).toBeLessThanOrEqual(travelMs);
    const length = path.mark("vale", leg, 0).length;
    if (length > 29) {
      expect(ms).toBeGreaterThanOrEqual(5600);
      return null;
    }
    return length / ms;
  }).filter(Boolean);
  expect(speeds.length).toBeGreaterThan(100);
  expect(Math.max(...speeds) / Math.min(...speeds)).toBeLessThan(1.5);
});

it("closes every world loop, including shore, valley, Theban and streamed crossings", () => {
  const paths = new Map([...realmPlaces].map(id => [id, []]));
  for (const { from, to } of realmPaths.values()) {
    // A moored ship lies alongside its berth, not where its scene is kept.
    if (berth(from, to)) continue;
    const a = site(from), b = site(to);
    const trip = crossing({ id: from, site: a, actors: [] }, b, { verb: "move" }, false);
    expect(trip).toBeTruthy();
    const shift = trip.route?.shift ?? [0, 0, 0];
    const position = (site, i) => worldOrigin(site)[i];
    shift.forEach((delta, i) => expect(delta).toBeCloseTo(position(a, i) - position(b, i), 8));
    paths.get(from).push([to, shift]);
    paths.get(to).push([from, shift.map(n => -n)]);
  }
  const placed = new Map();
  let components = 0;
  // A ship moored at every one of its docks lies at whichever berth it is boarded
  // from, so its own scene is kept nowhere on the map.
  const moored = id => [...realmPaths.values()].filter(({ from, to }) => from === id || to === id)
    .every(({ from, to }) => berth(from, to)) || (!paths.get(id).length &&
    [...realmPaths.values()].some(({ from, to }) => [from, to].includes(id) && berth(from, to)));
  for (const id of paths.keys()) {
    if (placed.has(id) || moored(id)) continue;
    components++;
    placed.set(id, [0, 0, 0]);
    const pending = [id];
    while (pending.length) {
      const here = pending.pop();
      for (const [next, shift] of paths.get(here)) {
        const position = placed.get(here).map((v, i) => v - shift[i]);
        if (!placed.has(next)) {
          placed.set(next, position);
          pending.push(next);
        } else position.forEach((v, i) => expect(v, here + "/" + next).toBeCloseTo(placed.get(next)[i], 8));
      }
    }
  }
  expect(components).toBe(1);
  expect(realmPaths.size - placed.size + components).toBeGreaterThanOrEqual(38);
});

it("aligns traversed and distant trails, including the Void seats", () => {
  for (const { from, to, points, at } of worldTrails()) {
    if (at) {
      const route = joinSites(site(at), site(at === from ? to : from));
      const walked = route.link.ends.slice(0, points.length).map(p => p.map((v, i) => v + route.origin[i]));
      const exit = Math.hypot(...walked[0].map((v, i) => v - points[0][i])) < 1e-6 ? points : [...points].reverse();
      exit.forEach((p, i) => p.forEach((v, j) => expect(walked[i][j], at).toBeCloseTo(v, 8)));
      continue;
    }
    for (const [a, b] of [[from, to], [to, from]]) {
      const { origin, link } = joinSites(site(a), site(b));
      expect(link.ends.length).toBe(points.length);
      let worst = 0;
      for (const [i, p] of points.entries()) for (let j = 0; j < 3; j++)
        worst = Math.max(worst, Math.abs(link.ends[i][j] + origin[j] - p[j]));
      expect(worst, a + "/" + b).toBeLessThan(1e-8);
    }
  }
});

it("keeps a passing lane for the escort across every regional join", () => {
  for (const { from, to } of realmPaths.values()) {
    const a = site(from), b = site(to);
    if (shared(a, b)) continue;
    for (const route of [joinSites(a, b), joinSites(b, a)]) {
      let gap = Infinity;
      for (const close of [0, 1]) for (let i = 0; i <= 100; i++) {
        const lead = route.mark("vale", 0, i / 100, close);
        const escort = route.mark("keeper", 0, i / 100, close);
        gap = Math.min(gap, Math.hypot(lead.x - escort.x, lead.y - escort.y, lead.z - escort.z));
      }
      expect(gap, route.a.id + "/" + route.b.id).toBeGreaterThan(.49);
    }
  }
});

it("follows Vale out of the harbor in portrait without losing the first steps", () => {
  const { region, leg } = site("greek-harbor");
  for (let i = 0; i <= 64; i++) {
    const t = i / 64, floor = shoreFloor(844);
    const u = region.paths[leg].follow ? t : cameraBeat(leg, t);
    const camera = region.camera({ leg, u }, 390, 844, floor);
    const foot = projectFoot(region.mark("vale", leg, t), camera, 390, 844, floor);
    expect(foot.left).toBeGreaterThan(40);
    expect(foot.left).toBeLessThan(350);
  }
});

it("keeps the 84 internal Elysium walks short and every chamber distinct", () => {
  const stars = id => id.startsWith("elysium-");
  const rooms = [...realmPlaces].filter(stars).map(id => worldOrigin(site(id)));
  for (const [i, a] of rooms.entries()) {
    for (const b of rooms.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(10);
  }
  const links = [...realmPaths.values()].filter(({ from, to }) => stars(from) && stars(to));
  expect(links).toHaveLength(84);
  for (const { from, to } of links) {
    const route = joinSites(site(from), site(to));
    expect(route.mark("vale", 0, 0).length, from + "/" + to).toBeLessThanOrEqual(20.726);
  }
});
