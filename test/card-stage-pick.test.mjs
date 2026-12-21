import { expect, it, vi } from "vitest";
import { bindStageCards, pickFrame } from "../v2/card-game/stage-pick.mjs";
import { realmWindow, routeSite } from "../v2/card-game/realm-scenes.mjs";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { actorHeight, groupClose, placement, projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
import { stageCamera } from "../v2/card-game/berth-camera.mjs";
import { skyCamera } from "../v2/card-game/night-camera.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { transports, packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { learnLane, lanesFrom, summonTransport } from "../v2/card-game/pack-transport.mjs";
import { effects } from "../v2/card-game/shore-materials.mjs";

function frame(id, ids, width = 1280, height = 720) {
  const site = routeSite(id), region = site.region, level = shoreFloor(height);
  const camera = region.camera({ ...site, lastSlot: ids.length - 1 }, width, height, level);
  const actors = ids.map(id => {
    const figure = { matches: () => false };
    const point = region.mark(id, site.leg, site.u, groupClose(width, height, level));
    placement.set(figure, { point, metres: actorHeight(id), presence: 1, yaw: camera[3] });
    return { id, figure };
  });
  return { id, site, region, level, actors, width, height, camera, terrain: { roads: [] },
    style: { mirror: true, back: true, station: true } };
}

it("picks the Attic mirror at two aspect ratios and the reflection back across the pond", () => {
  expect(pickFrame(frame("attic", ["vale"]), 570, 174)).toBe("pond");
  expect(pickFrame(frame("attic", ["vale"], 375, 812), 113, 291)).toBe("pond");
  const pond = frame("pond", ["vale", "moth"]);
  expect(pickFrame(pond, 943, 357)).toBe("attic");
  pond.style.mirror = false;
  expect(pickFrame(pond, 943, 357)).toBeUndefined();
  expect(pickFrame(pond, 271, 219)).toBe("moth");
  expect(pickFrame(pond, 470, 331)).toBe("station");
});

it.each([[960, 540, 586, 48], [375, 812, 271, 256]])("picks the spiral on the moored sail at %i px", (w, h, x, y) => {
  const pond = frame("pond", ["vale"], w, h);
  const site = routeSite("greek-ship"), route = joinSites(site, pond.site);
  pond.terrain.neighbors = [{ site, route, offset: route.shift }];
  expect(pickFrame(pond, x, y)).toBe(site.id);
  pond.terrain.neighbors = [];
  expect(pickFrame(pond, x, y)).not.toBe(site.id);
});

it.each([[1280, 720], [375, 812]])("frames every live gangplank above the hand at %i × %i", (w, h) => {
  const packScopes = Object.fromEntries(packDefinitions.filter(p => p.release).map(p => [p.id, "full"]));
  const world = createWorld({ seed: 31, packScopes });
  world.crossings["pond-greek-harbor"].discovered = true;
  world.packs["greek-drama"].flags["greek-ajax-open"] = true;
  const closed = () => false;
  function at(id) {
    world.actors.vale.place = id;
    const state = frame(id, ["vale"], w, h);
    state.terrain = realmWindow({ id, world, traveler: "vale" }, state.site, null, closed, closed);
    state.camera = stageCamera(state, null, { ...state.site, lastSlot: 0 }, w, h, state.level);
    return state;
  }
  for (const [ship, t] of Object.entries(transports)) for (const dock of t.docks) {
    for (const to of lanesFrom(t, dock)) learnLane(world, "vale", dock, to);
    world.actors.vale.place = dock;
    summonTransport(world, ship, dock);
    const land = at(dock), deck = at(ship);
    for (const [state, other] of [[land, deck], [deck, land]]) {
      const { route } = state.terrain.neighbors.find(n => n.site.id === other.id);
      const { a, b } = route.link.plank;
      const label = other.id + " → " + state.id;
      const mark = placement.get(state.actors[0].figure).point;
      const eye = state.camera;
      for (const amount of [0, 1]) {
        state.camera = skyCamera(eye, mark, w, h, state.level, amount, state.id);
        for (const t of [0, .13, .5, .87, 1]) {
          const [x, y, z] = a.map((n, i) => n + (b[i] - n) * t);
          const p = projectFoot({ x, y, z }, state.camera, w, h, state.level);
          expect(p.depth, label).toBeGreaterThan(.45);
          expect(Math.min(p.left, w - p.left), label).toBeGreaterThan(15);
          expect(p.top, label).toBeLessThan(state.level * h);
          expect(p.top, label).toBeGreaterThan(0);
          expect(pickFrame(state, p.left, p.top, id => "way:" + id), label).toBe("way:" + other.id);
          state.floorPicks = [["lamp", [x, y - .08, z], .2]];
          expect(pickFrame(state, p.left, p.top)).toBe("lamp");
          state.floorPicks = [];
        }
      }
      state.camera = eye;
      for (const u of [0, 1]) {
        const walk = { route, surroundings: other.terrain };
        const shot = { u, leg: 0, departureSlot: 0, lastSlot: 0 };
        const lens = stageCamera(state, walk, shot, w, h, state.level);
        const rest = u ? eye : other.camera;
        rest.forEach((v, i) => expect(lens[i], label).toBeCloseTo(v + (u ? 0 : route.shift[i] ?? 0)));
      }
    }
  }
});

it("puts a keeper in front of the yard entrance", () => {
  const station = frame("station", ["vale", "moth", "keeper"]);
  expect(pickFrame(station, 281, 247)).toBe("keeper");
  expect(pickFrame(station, 230, 249)).toBe("behind-station");
});

it("uses the rendered hand, body, floor and road across packs", () => {
  const library = frame("ruby-high-library", ["vale"]);
  const pose = placement.get(library.actors[0].figure);
  pose.grip = ["lamp", 0, pose.metres * .63, 0];
  expect(pickFrame(library, 478, 291)).toBe("lamp");
  pose.gripOccluded = true;
  expect(pickFrame(library, 478, 291)).toBe("vale");
  library.floorPicks = [["cloth", [0, .65, 0], .2]];
  expect(pickFrame(library, 627, 471)).toBe("cloth");
  const cottage = frame("forest-cottage", ["vale"]);
  const site = routeSite("forest-garden");
  cottage.terrain.roads.push({ site, route: joinSites(site, cottage.site) });
  expect(pickFrame(cottage, 1154, 555)).toBe(site.id);
});

it("shows water in the glass only after the room goes dark", async () => {
  for (const painting of ["attic-lit.webp", "attic-doused.webp", "attic-dark.webp"]) {
    const { batches } = await prepareRealm(routeSite("attic"), { id: "attic", seed: 31, painting });
    expect(batches.some(b => b.vertices[8] === effects.glass)).toBe(!painting.includes("lit"));
  }
});

it("previews only a stable tap, even when the painted mirror is cropped", () => {
  const events = {}, preview = vi.fn(), enabled = vi.fn(() => true);
  const art = { dataset: { place: "attic" },
    getBoundingClientRect: () => ({ left: -300, top: 0, width: 1000, height: 700 }) };
  const stage = {
    dataset: { presentedRevision: "1" }, style: { getPropertyValue: () => "" },
    matches: () => false, ownerDocument: { querySelector: () => null },
    querySelector: () => art, querySelectorAll: () => [],
    addEventListener: (name, fn) => { events[name] = fn; },
  };
  bindStageCards(stage, () => null, enabled, preview);
  const e = { clientX: 240, clientY: 238, isPrimary: true, button: 0,
    target: { closest: () => null }, stopPropagation: vi.fn() };
  events.pointerdown(e);
  events.click({ ...e, clientX: 260 });
  events.pointerdown(e);
  stage.dataset.presentedRevision = "2";
  events.click(e);
  events.pointerdown(e);
  events.pointercancel();
  events.click(e);
  events.pointerdown(e);
  enabled.mockReturnValue(false);
  events.click(e);
  expect(preview).not.toHaveBeenCalled();
  enabled.mockReturnValue(true);
  events.pointerdown(e);
  events.click(e);
  expect(enabled).toHaveBeenLastCalledWith("pond", true);
  expect(preview).toHaveBeenCalledExactlyOnceWith("pond");
  expect(e.stopPropagation).toHaveBeenCalledTimes(1);
});

it("starts the Tauris gangplank at the actual paving edge", async () => {
  const site = routeSite("greek-tauris"), ship = routeSite("greek-scylla");
  const route = joinSites(ship, site);
  const style = id => ({ id, seed: 31, night: false });
  const neighbors = [{ site: ship, route, offset: route.shift, style: style(ship.id) }];
  const { rooms } = await prepareRealm(site, style(site.id), null, undefined, neighbors);
  const { vertices } = rooms.find(room => room.current).part;
  const { a, b } = route.link.plank;
  let edge = Infinity;
  for (let i = 0; i < vertices.length; i += 7) {
    if (Math.abs(vertices[i + 1] - a[1]) < .001 && Math.abs(vertices[i] - a[0]) < .55)
      edge = Math.min(edge, vertices[i + 2]);
  }
  expect(edge).toBeCloseTo(a[2]);
  expect(a[2] - b[2]).toBeLessThan(1.8);
});
