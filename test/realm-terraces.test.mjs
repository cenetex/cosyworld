import { collisionProbe } from "./helpers/realm-collision.mjs";
import { expect, it } from "vitest";
import { terrace } from "../v2/card-game/landscape/terraces.mjs";
import { joinSites, realmPaths, worldOrigin } from "../v2/card-game/realm-routes.mjs";
import { crossing, realmSite, realmWindow } from "../v2/card-game/realm-scenes.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { gatedPlace } from "../v2/card-game/landscape/gateways.mjs";

const world = createWorld({ seed: 31 });
// A gated place is walked through only once its gate is open: draw it open.
const unbarred = createWorld({ seed: 31 });
for (const id of gateGuardIds()) if (unbarred.actors[id]) unbarred.actors[id].place = "greek-harbor";
unbarred.opened = { "greek-road-descent": ["greek-eleusis-lower-precinct"] };
const input = (id) => {
  const state = gatedPlace(id) ? unbarred : world;
  return { id, world: state, painting: backdrop(id, state) };
};
const site = (id) => realmSite(input(id));
function style({ region, id }) {
  const local = region.describe(input(id), () => false);
  if (id === "ratiradio-listening-room") local.painting = "listening-room-booth-open";
  return local;
}

const routes = [...realmPaths.values()].filter(r => terrace(r.from, r.to));
it("only builds stair treads for rooms on distinct floors", () => {
  const stairs = [];
  for (const { from, to } of routes) {
    const { link } = joinSites(site(from), site(to));
    if (!link.decks.some(d => d.stepped)) continue;
    expect(Math.abs(link.rise)).toBeGreaterThan(2);
    stairs.push(link.form);
  }
  // The Acropolis stairs (from the agora, the festival ground and down to the Areopagus), the Assembly stair and the carved Theban one.
  expect(stairs.sort()).toEqual(["cliff", "cliff", "cliff", "cliff", "cliff", "garret", "spiral", "stair"]);
});

it("keeps both chimney caps and the glass gable visible on arrival at school", async () => {
  const school = site("ruby-high-courtyard");
  const mesh = await prepareRealm(school, style(school));
  const hit = collisionProbe(mesh);
  const points = [[-.66, 6.15, -5.02], [.66, 5.85, -4.58], [3.54, 4.04, -2.8]];
  for (const [w, h] of [[390, 844], [1152, 720]]) {
    const floor = shoreFloor(h), eye = school.region.camera(school, w, h, floor);
    for (const [u, y, v] of points) {
      const x = u * .67, z = v * .67;
      const frame = projectFoot({ x, y, z }, eye, w, h, floor);
      expect(frame.left).toBeGreaterThan(0);
      expect(frame.left).toBeLessThan(w);
      expect(frame.top).toBeGreaterThan(.06 * h);
      expect(hit(eye, [x, y, z])).toBeUndefined();
      expect(hit([x, y, z], [x, y, z - .2])).toBeDefined();
    }
  }
});

const junctions = [
  { from: "greek-road-theban-stair", to: "greek-heracles-altar" },
  { from: "greek-road-theban-stair", to: "greek-palace" },
  { from: "greek-cithaeron-shrine", to: "greek-road-cithaeron-eleusis" },
  { from: "greek-battlefield", to: "greek-polynices-hollow" },
  { from: "solar-cloud-landing", to: "wilderness-cairn-pass" },
  { from: "behind-station", to: "ruby-high-courtyard" },
  { from: "station", to: "pavilion" },
  { from: "clearing", to: "theatre" },
  { from: "hoppycat-halfway-tea-garden", to: "hoppycat-prism-foundry" },
  ...["greek-road-sacred-way", "greek-ion-court", "greek-oeta"].map(to => ({ from: "greek-delphi", to })),
  ...["greek-north-gate", "greek-civic-avenue"].map(to => ({ from: "greek-city-road-fork", to })),
];
it.each([...routes, ...junctions])("keeps the walk between $from and $to visible and supported", async ({ from, to }) => {
  for (const [a, b] of [[site(from), site(to)], [site(to), site(from)]]) {
    const route = joinSites(a, b);
    const minZ = Math.min(...route.paths[0].points.map(point => point[2])) - 20;
    const hit = collisionProbe(await prepareRealm(b, style(b), { route, source: style(a) }), minZ);
    if (!route.cuts) expect(route.link.decks.length).toBeGreaterThan(1);
    for (let i = 0; i <= 60; i++) {
      const u = i / 60;
      const { x, y, z, climb } = route.mark("vale", 0, u);
      const label = a.id + " at " + u;
      if (climb?.weight === 1) {
        expect(hit([x, y + .16, z], [x, y - .16, z]), label).toBeDefined();
        const rung = y - climb.height + climb.pitch * Math.round(climb.height / climb.pitch);
        if (climb.height > 0.14)
          expect(hit([x - 0.1, rung, z], [x + 0.4, rung, z]), label).toBeDefined();
      } else expect(hit([x, y + 0.11, z], [x, y - 0.11, z]), label).toBeDefined();
      expect(hit([x, y + 0.16, z], [x, y + 1.86, z]), label).toBeUndefined();
      for (const [w, h] of [[390, 844], [1080, 684]]) {
        const eye = route.camera({ u }, w, h, shoreFloor(h));
        for (const height of [1.05, 1.67])
          expect(hit(eye, [x, y + height, z]), label + " at " + w).toBeUndefined();
      }
    }
  }
});

it.each(["boardyai-parlour", "ratiradio-staff-kitchen"])("files companions through the %s doorway", (id) => {
  const yard = site("behind-station"), room = site(id);
  for (const [a, b] of [[yard, room], [room, yard]]) {
    const route = joinSites(a, b);
    const x = id === "boardyai-parlour" ? -10.94 : -9.35;
    const [dx, dy, dz] = a === yard ? route.shift : [0, 0, 0];
    for (const actor of ["vale", "keeper", "moth"]) {
      let steps = 0;
      for (let i = 0; i <= 100; i++) {
        const point = route.mark(actor, 0, i / 100);
        if (Math.abs(point.z - dz + 7.68) > 0.35) continue;
        expect(point.x - dx).toBeCloseTo(x);
        expect(point.y - dy).toBeCloseTo(0.452);
        steps++;
      }
      expect(steps).toBeGreaterThan(5);
    }
  }
});

it("frames the same kitchen light across the ratiradio court from both directions", async () => {
  const kitchen = site("ratiradio-staff-kitchen");
  const dispatch = site("ratiradio-dispatch-window"), listening = site("ratiradio-listening-room");
  for (const [a, b, u] of [[dispatch, listening, .6], [listening, dispatch, .4]]) {
    const route = joinSites(a, b);
    const mesh = await prepareRealm(b, style(b), { route, source: style(a) });
    const hit = collisionProbe(mesh);
    const lamp = [-1.47, 2.79, -3.14].map((n, i) => n * (i === 1 ? 1 : route.link.scale) + worldOrigin(kitchen)[i] - worldOrigin(b)[i]);
    for (const [w, h] of [[390, 844], [1280, 850]]) {
      const eye = route.camera({ u }, w, h, shoreFloor(h));
      const [x, y, z] = lamp;
      const view = projectFoot({ x, y, z }, eye, w, h, shoreFloor(h));
      expect(view.pixels).toBeGreaterThan(0);
      expect(view.left).toBeGreaterThan(0);
      expect(view.left).toBeLessThan(w);
      expect(mesh.sampleLights(eye, u).some(p => lamp.every((v, i) => Math.abs(v - p[i]) < .001))).toBe(true);
      expect(hit(eye, lamp.map((v, i) => v + .025 * (eye[i] - v)))).toBeUndefined();
    }
  }
});

it("keeps covered crossings within one flight of the original radio stairs", () => {
  const indoor = routes.filter(({ from, to }) => !from.startsWith("greek-") && !to.startsWith("greek-"));
  expect(indoor).toHaveLength(12);
  for (const { from, to } of indoor) {
    const a = joinSites(site(from), site(to)), b = joinSites(site(to), site(from));
    const length = a.mark("vale", 0, 0).length;
    expect(length, from + " to " + to).toBeLessThanOrEqual(20.726);
    expect(b.mark("vale", 0, 0).length).toBeCloseTo(length);
  }
});

it("places each district on consistent streets even when the upper route doubles back", () => {
  const route = (a, b) => joinSites(site(a), site(b));
  const turns = ["staff-kitchen", "dispatch-window", "listening-room", "broadcast-booth"].map(s => "ratiradio-" + s);
  const radio = turns.slice(1).map((s, i) => route(turns[i], s));
  expect(radio.map(r => r.sign)).toEqual([1, -1, -1]);
  expect(radio.map(r => r.link.form)).toEqual(["threshold", "threshold", "spiral"]);
  for (const r of radio.slice(0, 2)) expect(r.link.decks.every(d => !d.stepped)).toBe(true);
  for (const { link } of radio.slice(0, 2)) {
    expect(link.halfSpan).toBeLessThan(.7);
    expect(link.rise).toBe(0);
  }
  expect(radio[1].link.depth).toBeCloseTo(-10.4);
  expect(radio[1].link.wing).toBe(1);
  expect(radio[1].link.width).toBe(0);
  expect(radio.reduce((sum, r) => sum + r.shift[0], 0)).toBeCloseTo(4.615);
  expect(radio[2].link.decks.some(d => d.stepped)).toBe(true);
  expect(radio.reduce((sum, r) => sum + r.link.rise, 0)).toBeCloseTo(2.04);
  const campus = ["courtyard", "greenhouse", "science-lab", "homeroom", "cafeteria", "courtyard"].map(s => "ruby-high-" + s);
  const loop = campus.slice(1).map((s, i) => route(campus[i], s));
  for (let j = 0; j < 3; j++) expect(loop.reduce((sum, r) => sum + r.shift[j], 0)).toBeCloseTo(0);
  for (const leg of loop) {
    expect(leg.link.rise).toBe(0);
    expect(leg.link.decks.every(d => !d.stepped)).toBe(true);
  }
  expect(loop[1].shift[0]).toBe(0);
  expect(loop[1].shift[2]).toBeCloseTo(-7.772);
  expect(loop[3].shift[0]).toBe(0);
  expect(loop[3].shift[2]).toBeCloseTo(-loop[1].shift[2]);
  expect(loop[2].link.overlook).toBe(campus[0]);
  const library = route(campus[3], "ruby-high-library");
  expect(library.link.overlook).toBe(campus[2]);
  expect(library.shift[0]).toBeCloseTo(-loop[2].shift[0]);
  expect(library.shift[2]).toBe(0);
  expect(library.link.decks.filter(d => d.stepped)).toHaveLength(28);
  expect(library.link.rise).toBeCloseTo(5.04);
  const mid = link => link.ends[Math.floor(link.ends.length / 2)];
  const landing = mid(library.link), coveredWalk = mid(loop[2].link);
  expect(landing[2] - coveredWalk[2]).toBeGreaterThan((1.32 + 1.45) * library.link.scale);
  expect(new Set(loop.map(r => r.link.form)).size).toBe(loop.length);
});

it.each(["boardyai-parlour", "ratiradio-staff-kitchen"])("keeps the yard outside %s and Vale in frame", async (id) => {
  const yard = site("behind-station"), room = site(id);
  for (const [a, b] of [[yard, room], [room, yard]]) {
    const route = joinSites(a, b);
    const source = style(a), target = style(b);
    (a === yard ? source : target).doors = { parlour: id === "boardyai-parlour", kitchen: id === "ratiradio-staff-kitchen" };
    const scene = await prepareRealm(b, target, { route, source });
    const dz = a === yard ? route.shift[2] : 0;
    const hit = collisionProbe(scene, dz - 13);
    for (const batch of scene.batches) {
      if (batch.material !== "station") continue;
      let back = Infinity;
      for (let j = 2; j < batch.vertices.length; j += 9) back = Math.min(back, batch.vertices[j]);
      expect(back - dz).toBeGreaterThan(-8.501);
    }
    for (const [w, h] of [[390, 844], [1080, 684]]) {
      const floor = shoreFloor(h);
      for (let i = 0; i <= 50; i++) {
        const u = i / 50, p = route.mark("vale", 0, u);
        const eye = route.camera({ u }, w, h, floor);
        const foot = projectFoot(p, eye, w, h, floor);
        expect(foot.left / w).toBeGreaterThan(0.18);
        expect(foot.left / w).toBeLessThan(0.82);
        expect(hit(eye, [p.x, p.y + 1.63, p.z]), a.id + " at " + u).toBeUndefined();
      }
    }
  }
});

it("opens the forecourt onto Jocasta's actual room only when accessible", async () => {
  const yard = site("greek-oedipus-court"), room = site("greek-jocasta-rooms");
  const locked = yard.region.describe(input(yard.id), () => false, id => id === room.id);
  const shut = await prepareRealm(yard, locked);
  expect(shut.rooms).toHaveLength(0);
  const open = await prepareRealm(yard, style(yard));
  const inside = await prepareRealm(room, style(room));
  expect(open.rooms).toHaveLength(1);
  expect(open.rooms[0].current).toBe(false);
  const preview = open.rooms[0].part.vertices;
  expect(preview.length).toBeGreaterThan(0);
  expect(preview.length).toBe(inside.rooms[0].part.vertices.length);
  const later = structuredClone(world);
  later.actors["greek-story-euripides-phoenician-women-first"].fate = { state: "grave", place: room.id };
  const changed = yard.region.describe({ ...input(yard.id), world: later }, () => false);
  expect(changed.doors.jocasta).toContain("jocasta-rooms-buried");
  const memorial = await prepareRealm(yard, changed);
  expect(memorial.rooms[0].part.vertices.length).not.toBe(preview.length);
  const { x, y, z } = yard.region.mark("vale", yard.leg, yard.u);
  const ray = [[x + 1, y + 1.6, z], [x + 1, y + 1.6, z - 11]];
  expect(collisionProbe(shut, z - 12)(...ray)).toBeDefined();
  expect(collisionProbe(open, z - 12)(...ray)).toBeUndefined();
  const known = () => false;
  const { neighbors, roads } = realmWindow({ ...input(yard.id), traveler: "vale" }, yard, null, known, known);
  expect(neighbors.map(n => n.site.id)).not.toContain("greek-heracles-altar");
  expect(neighbors.some(n => n.site.id === room.id)).toBe(false);
  const loaded = await prepareRealm(yard, style(yard), null, undefined, neighbors, roads);
  const hit = collisionProbe(loaded, z - 16);
  const loom = worldOrigin(room)[2] - worldOrigin(yard)[2];
  expect(hit([x + 1, y + .7, z - 5], [x + 1, y + .7, loom - 3])).toBeUndefined();
  expect(hit([x + 1, y + .7, loom - 3], [x + 1, y + .7, loom - 6])).toBeDefined();
  for (const dx of [-2, 2])
    expect(hit([x + 1 + dx, y + 1.6, z - 4], [x + 1 + dx, y + 1.6, z - 6])).toBeDefined();
  expect(hit([x + 1, y + 4.5, z - 4], [x + 1, y + 4.5, z - 6])).toBeDefined();
});

it("keeps the palace doorway clear for the camera in both directions", async () => {
  const yard = site("greek-oedipus-court"), room = site("greek-jocasta-rooms");
  for (const [a, b] of [[yard, room], [room, yard]]) {
    const route = joinSites(a, b);
    expect(route.kind).toBe("door");
    const scene = await prepareRealm(b, style(b), { route, source: style(a) });
    expect(scene.rooms).toHaveLength(1);
    expect(scene.rooms[0].current).toBe(b === room);
    const hit = collisionProbe(scene, Math.min(...route.paths[0].points.map(p => p[2])) - 1);
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const { x, y, z } = route.mark("vale", 0, u);
      expect(hit([x, y + .12, z], [x, y - .12, z]), a.id + " floor " + u).toBeDefined();
      for (const [w, h] of [[390, 844], [1080, 684]]) {
        const eye = route.camera({ u }, w, h, shoreFloor(h));
        expect(hit(eye, [x, y + 1.6, z]), a.id + " camera " + u + " " + w).toBeUndefined();
      }
    }
  }
});

it("preserves the local gate road beneath the camera clearance of the hollow trail", async () => {
  const gate = site("greek-gate"), field = site("greek-battlefield");
  const known = () => false;
  const { neighbors, roads } = realmWindow({ ...input(field.id), traveler: "vale" }, field, null, known, known);
  expect(roads.some(c => c.site.id === "greek-polynices-hollow")).toBe(true);
  const hit = collisionProbe(await prepareRealm(field, style(field), null, undefined, neighbors, roads), -14);
  const leg = gate.region.paths.findIndex(p => [p.from, p.to].includes(field.id) && [p.from, p.to].includes(gate.id));
  for (let i = 0; i <= 16; i++) {
    const { x, y, z } = gate.region.mark("vale", leg, i / 16);
    expect(hit([x, y + .16, z], [x, y - .16, z]), String(i)).toBeDefined();
  }
});

it("keeps distant willow branches clear of the road to the bank", async () => {
  const a = site("belfry"), b = site("willows-bank"), thicket = site("willows-thicket");
  const route = joinSites(a, b), side = joinSites(thicket, b);
  const scene = await prepareRealm(b, style(b), { route, source: style(a) }, undefined,
    [{ site: thicket, route: side, offset: side.shift, style: style(thicket) }]);
  const hit = collisionProbe(scene, -1);
  for (const u of [.375, .4375, .5, .625]) {
    const { x, y, z } = route.mark("vale", 0, u);
    const eye = route.camera({ u }, 390, 844, shoreFloor(844));
    expect(hit([x, y + 1.55, z], eye), String(u)).toBeUndefined();
  }
});

it.each([
  ["greek-seven-gates", "greek-road-oeta-pass"],
  ["greek-delphi", "greek-ion-court"],
])("keeps Oeta's eastern pass open on the walk from %s to %s", async (from, to) => {
  const a = site(from), b = site(to), oeta = site("greek-oeta");
  const route = joinSites(a, b), side = joinSites(oeta, b);
  const scene = await prepareRealm(b, style(b), { route, source: style(a) }, undefined,
    [{ site: oeta, route: side, offset: side.shift, style: { ...style(oeta), seed: 17 } }]);
  const hit = collisionProbe(scene, -40);
  for (let i = 5; i <= 15; i++) {
    const u = i / 20, { x, y, z } = route.mark("vale", 0, u);
    const eye = route.camera({ u }, 960, 680, shoreFloor(680));
    expect(hit([x, y + .19, z], [x, y + 1.75, z]), String(u)).toBeUndefined();
    expect(hit([x, y + 1.55, z], eye), String(u)).toBeUndefined();
  }
});

it("opens a sightline past the north gate stoa from Assembly to the Thinkery", async () => {
  const a = site("greek-assembly"), b = site("greek-thinkery");
  const route = joinSites(a, b), gate = site("greek-north-gate"), street = joinSites(gate, a);
  const offset = street.shift.map((n, i) => n + route.shift[i]);
  const scene = await prepareRealm(b, style(b), { route, source: style(a) }, undefined,
    [{ site: gate, route: street, offset, style: style(gate) }]);
  const hit = collisionProbe(scene, -5);
  for (let i = 1; i < 10; i++) {
    const u = i / 10, { x, y, z } = route.mark("vale", 0, u);
    const eye = route.camera({ u }, 960, 680, shoreFloor(680));
    expect(hit([x, y + 1.55, z], eye), String(u)).toBeUndefined();
  }
});

it.each([
  ["greek-city-road-fork", "greek-civic-avenue"],
  ["greek-eleusis", "greek-eleusis-lower-precinct"],
  ["greek-attic-farm", "greek-wine-press"],
  ["greek-cithaeron", "greek-cithaeron-shrine"],
  ["greek-harbor", "pond", [7 / 8, 57 / 64]],
  ["greek-harbor", "greek-ship", [7 / 16, 1 / 2, 25 / 32]],
  ["greek-piraeus", "pond", [1 / 8, 3 / 16]],
  ["greek-piraeus", "greek-ship", [1 / 8, 3 / 4]],
])("reserves the walking view from %s to %s against neighboring terrain", async (from, to, samples) => {
  const a = site(from), b = site(to);
  const walk = crossing({ site: a, id: a.id, local: style(a), actors: [] }, b, { verb: "move" }, false);
  const known = () => false;
  const view = { ...input(b.id), traveler: "vale" };
  const { trip, neighbors, roads } = realmWindow(view, b, walk, known, known);
  const scene = await prepareRealm(b, style(b), trip, undefined, neighbors, roads);
  const track = walk.route || b.region, leg = walk.leg;
  const hit = collisionProbe(scene, Math.min(-30, track.mark("vale", leg, 0).z - 10));
  for (const u of samples ?? [.3, .4, .5, .6, .7]) {
    const { x, y, z } = track.mark("vale", leg, u);
    const eye = track.camera({ leg, u }, 960, 680, shoreFloor(680));
    expect(hit([x, y + .19, z], [x, y + 1.55, z]), String(u)).toBeUndefined();
    expect(hit([x, y + 1.55, z], eye), String(u)).toBeUndefined();
  }
});

it.each([["pond", "attic", -3.14], ["attic", "forest-cottage", 3.68]])(
  "crosses the %s to %s doorway along its depth in either direction", (from, to, threshold) => {
    const a = site(from), b = site(to);
    const walk = joinSites(a, b), back = joinSites(b, a);
    let count = 0;
    for (let i = 0; i <= 128; i++) {
      const u = i / 128, here = walk.mark("vale", 0, u);
      if (Math.abs(here.z - threshold) > .85 || here.x < -3) continue;
      const there = back.mark("vale", 0, 1 - u);
      expect(here.x).toBeCloseTo(-.9, 0);
      expect(there.x + walk.shift[0]).toBeCloseTo(here.x);
      expect(there.z + walk.shift[2]).toBeCloseTo(here.z);
      count++;
    }
    expect(count).toBeGreaterThan(5);
    for (const path of [walk, back]) {
      for (let i = 0; i <= 200; i++) {
        const lead = path.mark("vale", 0, i / 200);
        for (const close of [0, 1]) {
          const next = path.mark("keeper", 0, i / 200, close);
          expect(Math.hypot(lead.x - next.x, lead.y - next.y, lead.z - next.z)).toBeGreaterThan(.49);
        }
      }
      for (const u of [0, 1]) {
        const side = u ? path.b : path.a;
        const rest = side.region.camera(side, 390, 844, shoreFloor(844));
        path.camera({ u }, 390, 844, shoreFloor(844)).forEach((v, j) => {
          expect(v).toBeCloseTo(rest[j] + (u ? 0 : path.shift[j] ?? 0));
        });
      }
    }
  },
);
