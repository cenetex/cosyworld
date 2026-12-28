import { expect, it, vi } from "vitest";
import { bindStageCards, pickFrame } from "../v2/card-game/stage-pick.mjs";
import { lastTap } from "../v2/card-game/early-tap.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { joinSites } from "../v2/card-game/realm-routes.mjs";
import { actorHeight, groupClose, placement, projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { prepareRealm } from "../v2/card-game/realm-geometry.mjs";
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

it.each([
  ["pond", "greek-ship", 375, 812],
  ["greek-harbor", "greek-ship", 1280, 720],
  ["greek-ship", "greek-harbor", 1280, 720],
  ["greek-scylla", "greek-pagasae", 1280, 720],
  ["greek-lemnos", "greek-scylla", 1280, 720],
])("picks the whole gangplank from %s to %s", (from, to, w, h) => {
  const state = frame(from, ["vale"], w, h);
  state.actors = [];
  if (from === "greek-lemnos") state.camera = [0, 2, 11, 0];
  const site = routeSite(to), route = joinSites(site, state.site);
  state.terrain.neighbors = [{ site, route, offset: route.shift }];
  const { a, b } = route.link.plank;
  for (const t of [0, .13, .5, .87, 1]) {
    const [x, y, z] = a.map((n, i) => n + (b[i] - n) * t);
    const p = projectFoot({ x, y, z }, state.camera, w, h, state.level);
    expect(pickFrame(state, p.left, p.top, id => "way:" + id)).toBe("way:" + to);
    state.floorPicks = [["lamp", [x, y - .08, z], .2]];
    expect(pickFrame(state, p.left, p.top)).toBe("lamp");
    state.floorPicks = [];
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
  const route = joinSites(site, cottage.site);
  cottage.terrain.roads.push({ site, route });
  const { left, top } = projectFoot(route.mark("vale", 0, .8), cottage.camera, 1280, 720, cottage.level);
  expect(pickFrame(cottage, left, top)).toBe(site.id);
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

it("answers a tap made before the scene can be picked, unless something happened since", () => {
  const page = new EventTarget();
  const stage = Object.assign(new EventTarget(), {
    ownerDocument: page, dataset: { presentedRevision: "3" }, style: { getPropertyValue: () => "" },
    matches: () => false, contains: node => node === scene,
    querySelector: () => ({ dataset: { place: "attic" }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }),
    querySelectorAll: () => [],
  });
  page.querySelector = () => null;
  const scene = { closest: () => null }, card = {};
  const tap = target => page.dispatchEvent(Object.defineProperty(
    Object.assign(new Event("click"), { clientX: 54, clientY: 34 }), "target", { value: target }));
  const late = act => {
    const early = lastTap(stage), chosen = vi.fn();
    act();
    bindStageCards(stage, () => null, () => true, chosen, early());
    stage.dataset.presentedRevision = "3";
    return chosen.mock.calls.flat();
  };
  expect(late(() => tap(scene))).toEqual(["pond"]);
  expect(late(() => {})).toEqual([]);
  expect(late(() => { tap(scene); tap(card); })).toEqual([]);
  expect(late(() => { tap(scene); stage.dataset.presentedRevision = "4"; })).toEqual([]);
});
