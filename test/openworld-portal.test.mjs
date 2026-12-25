import { beforeAll, describe, expect, it, vi } from "vitest";
import { createShoreView } from "../v2/card-game/shore-view.mjs";
import { sharedRooms } from "../v2/card-game/realm-geometry.mjs";
import { placement } from "../v2/card-game/shore-route.mjs";
import { project } from "../v2/card-game/realms/pond-camera.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { isNight } from "../v2/card-game/daylight.mjs";
import { realmPaths } from "../v2/card-game/realm-routes.mjs";
import { cityGrade, cityOf } from "../v2/card-game/city-grades.mjs";
import { dayMist, fogAt, fogBetween } from "../v2/card-game/black-fog.mjs";
import { hourOf, lightAt, scenePalette } from "../v2/card-game/stage-light.mjs";
import { realmSite } from "../v2/card-game/realm-scenes.mjs";

vi.mock("../v2/card-game/realms/pond-paint.mjs", () => ({
  painter: gl => ({ mount: mesh => ({ ...mesh, dispose() {} }), render: gl.draw, dispose() {} }),
  prepainter() {},
}));

it("keeps the floor model anchored through detail shots and hides it during action", () => {
  const gl = { canvas: { dataset: {} }, draw: vi.fn() };
  const rooms = sharedRooms(gl);
  const item = { dataset: { item: "lamp" }, offsetWidth: 60, offsetLeft: 180, querySelector: () => null };
  const stage = { dataset: {}, clientWidth: 800, clientHeight: 600, querySelector: () => null, querySelectorAll: () => [item] };
  const state = { id: "greek-jocasta-rooms", actors: [], region: { streamed: true } };
  rooms.mount([{ current: true, part: { vertices: new Float32Array() } }]);
  const draw = (dataset, movingLens = false) => {
    stage.dataset = dataset;
    const data = new Float32Array(32);
    data.set([0, 2.16, 4.19, 0, 0, dataset.cardShot ? .96 : 1, .6], 4);
    rooms.draw({ ...state, movingLens }, stage, data, 800, 600, 0);
    return gl.draw.mock.lastCall[0];
  };
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "0" }));
  try {
    expect(draw({})[1].vertices.length).toBeGreaterThan(0);
    const anchors = gl.canvas.dataset.floorModels;
    item.dataset.cardDetail = "";
    const detail = { cardShot: "detail" };
    expect(draw(detail, true)).toHaveLength(2);
    expect(draw(detail)[1].vertices.length).toBeGreaterThan(0);
    expect(gl.canvas.dataset.floorModels).toBe(anchors);
    for (const shot of [{ combat: "" }, { shoreWalking: "" }, { shoreShot: "talk" }, { cardShot: "pair" }])
      expect(draw({ ...detail, ...shot })).toHaveLength(1);
  } finally {
    rooms.dispose();
    vi.unstubAllGlobals();
  }
});

it("places floor items beside an actor on a phone before any portrait is positioned", () => {
  const item = { dataset: { item: "greek-shovel" }, offsetWidth: 40, offsetLeft: 90, querySelector: () => null };
  const stage = { dataset: {}, clientWidth: 390, clientHeight: 844, querySelector: () => null, querySelectorAll: () => [item] };
  const camera = [0, 2.16, 4.19, 0, 1, .4, .5];
  const data = new Float32Array(32);
  data.set([0, 2.16, 4.19, 0, 0, 1, .6], 4);
  const place = actors => {
    const gl = { canvas: { dataset: {} }, draw: vi.fn() };
    const rooms = sharedRooms(gl);
    rooms.mount([{ current: true, part: { vertices: new Float32Array() } }]);
    rooms.draw({ id: "greek-gate", actors, region: { streamed: true } }, stage, data, 390, 844, 0);
    const [[, at]] = JSON.parse(gl.canvas.dataset.floorModels);
    rooms.dispose();
    return at;
  };
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "0" }));
  try {
    const [x, y, z] = place([]), figure = {};
    placement.set(figure, { point: { x, y, z }, presence: 1 });
    const u = point => project(point, camera, 390 / 844)[0];
    expect(Math.abs(u(place([{ figure }])) - u([x, y, z]))).toBeGreaterThan(.15);
  } finally {
    vi.unstubAllGlobals();
  }
});

const updateCast = vi.hoisted(() => vi.fn());
const clock = vi.hoisted(() => ({}));
const frames = [], shots = [];
const gpu = {
  _init: () => 1, _add_batch: () => 1, _clear_terrain: vi.fn(), _release_scene: vi.fn(),
  _frame(w, h) {
    frames.push(this.sceneData[4]);
    shots.push({ fog: this.fog, grade: this.grade, lamps: this.sceneData.slice(64, 96) });
    if (this.gl) paintScene(this.gl, w, h);
    return 1;
  },
};
vi.mock("../v2/card-game/shore-gpu.mjs", () => ({ default: async () => gpu }));
vi.mock("../v2/card-game/shore-actors.mjs", () => ({ createShoreActors: () => ({ step() {}, update: updateCast, render() {}, hasModel: () => true }) }));
vi.mock("../v2/card-game/stage-ink.mjs", () => ({ stageInk: () => Object.assign(() => {}, { dispose() {} }) }));
vi.mock("../v2/card-game/depth-parallax-view.mjs", () => ({ renderDepth() {} }));
vi.mock("../v2/card-game/stage-light-view.mjs", async original => ({
  ...await original(), stageLight: () => clock.light ?? ({ hour: 12, outside: { water: [0, 0, 0, 0], air: [0, 0, 0, 0], shade: [1, 1, 1], sky: 1 } }),
}));
vi.mock("../v2/card-game/realm-scenes.mjs", async original => {
  const real = await original();
  return {
    ...real, realmSite: input => input.site ?? real.realmSite(input),
    realmWindow: (input, ...rest) => input.site ? { neighbors: [], roads: [] } : real.realmWindow(input, ...rest),
  };
});

const build = ({ box }) => box("#ffffff", [0, 0, 0], [1, 1, 1]);
function next(x, loading) {
  const id = String(x);
  const region = {
    id, load: async () => loading, describe: () => ({ id, lights: [] }), paths: [{ follow: true }],
    mark: () => ({ x, y: 0, z: 0 }), camera: () => [x, 2, 5, 0],
  };
  return { world: { turn: x, run: { seed: 15 } }, id, actors: () => [], site: { id, leg: 0, u: 1, region } };
}

function shoreScene(search = "?shore=3d&ink=0", gl = {}) {
  let tick;
  const element = (marks = new Set()) => ({
    dataset: {}, style: { setProperty() {}, removeProperty() {} }, getContext: () => gl,
    getBoundingClientRect: () => ({ width: 960, height: 640, left: 0, top: 0 }),
    children: [], matches: () => false, hasAttribute: name => marks.has(name), querySelector() {}, querySelectorAll: () => [],
    addEventListener() {}, dispatchEvent() {}, toggleAttribute: (name, on) => { marks[on ? "add" : "delete"](name); },
    setAttribute: name => { marks.add(name); }, removeAttribute: name => { marks.delete(name); },
  });
  const stage = element(), canvas = element(), cast = element(), button = element();
  const globals = {
    document: { ...element(), body: element(), getElementById: id => id === "shore-canvas" ? canvas : id === "shore-toggle" ? button : element() },
    location: { search }, window: {}, addEventListener() {}, devicePixelRatio: 1,
    requestAnimationFrame(cb) { tick = cb; return 1; }, cancelAnimationFrame() {}, ResizeObserver: class { observe() {} },
  };
  for (const [key, value] of Object.entries(globals)) vi.stubGlobal(key, value);
  const renderScene = vi.fn();
  const view = createShoreView({ stage, cast, renderScene, reducedMotion: { ...element(), matches: false }, getSelected: () => [], cardIsCovered: open, cardIsClosed: open });
  return { stage, canvas, view, renderScene, button, tick: now => tick(now) };
}

it("renders the departing camera until the latest landscape is ready", async () => {
  try {
    const { stage, canvas, view, tick } = shoreScene();
    view.render(next(1, build));
    await vi.waitFor(() => expect(gpu.ready).toBe(true));
    tick(performance.now());
    const stale = Promise.withResolvers(), latest = Promise.withResolvers();
    view.render(next(2, stale.promise));
    view.render(next(3, latest.promise));
    stale.resolve(build);
    await new Promise(resolve => setImmediate(resolve));
    tick(performance.now() + 100);
    expect(canvas.hidden).toBe(false);
    expect(stage.dataset.shore).toBe("1");
    expect(gpu._clear_terrain).toHaveBeenCalledTimes(1);
    expect(frames.length).toBeGreaterThan(1);
    expect(frames.every(x => x === 1)).toBe(true);
    latest.resolve(build);
    await vi.waitFor(() => expect(gpu._clear_terrain).toHaveBeenCalledTimes(2));
    tick(performance.now() + 200);
    expect(frames.at(-1)).toBe(3);
    expect(stage.dataset.shore).toBe("3");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("drops the landscape and render targets when disabled and rebuilds on return", async () => {
  try {
    const { canvas, view, button, tick } = shoreScene();
    const input = next(5, build);
    gpu.ready = false;
    view.render(input);
    await vi.waitFor(() => expect(gpu.ready).toBe(true));
    tick(performance.now());
    expect(gpu.scenery.batches.length).toBeGreaterThan(0);
    button.onclick();
    view.render(input);
    view.render(input);
    expect(gpu._release_scene).toHaveBeenCalledTimes(1);
    expect(gpu.scenery).toBeNull();
    expect(gpu.landforms).toBeNull();
    expect(canvas.width).toBe(1);
    button.onclick();
    view.render(input);
    await vi.waitFor(() => expect(gpu.ready).toBe(true));
    tick(performance.now() + 200);
    expect(gpu.scenery.batches.length).toBeGreaterThan(0);
    expect(canvas.width).toBeGreaterThan(1);
    expect(canvas.hidden).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("puts the 3D cast away when a scene cannot be shown", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const { stage, canvas, view, renderScene, tick } = shoreScene();
    gpu.ready = false;
    view.render(next(1, build));
    await vi.waitFor(() => expect(gpu.ready).toBe(true));
    await vi.waitFor(() => expect(updateCast).toHaveBeenCalled());
    tick(performance.now() + 100);
    expect(stage.dataset.shore).toBe("1");
    const broken = next(2, build);
    broken.site.region.describe = () => { throw Error("broken scene"); };
    view.render(broken);
    expect(updateCast).toHaveBeenLastCalledWith(null);
    expect(canvas.hidden).toBe(true);
    expect(stage.dataset.shore).toBeUndefined();
    await vi.waitFor(() => expect(renderScene).toHaveBeenCalledTimes(1));
  } finally {
    warn.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("blends skies and haze from departure through the first landed frame", () => {
  const gl = { canvas: { dataset: {} }, draw: vi.fn() };
  const rooms = sharedRooms(gl);
  const stage = { dataset: { shoreWalking: "" }, querySelectorAll: () => [] };
  const night = scenePalette(lightAt(0));
  const state = { id: "greek-jocasta-rooms", actors: [], departureHaze: 1, departurePaint: night };
  const data = new Float32Array(140);
  const draw = t => {
    data[139] = t;
    rooms.draw(state, stage, data, 800, 600, 0);
    return gl.draw.mock.lastCall[4];
  };
  const target = { part: {}, current: true, realm: 1, phase: 2 };
  rooms.mount([{ departing: true, realm: 4, part: {}, phase: 1 }, target]);
  expect(draw(0)).toMatchObject({ skyFrom: 4, skyTo: 1, skyMix: 0, haze: 1, palette: night });
  expect(draw(.5)).toMatchObject({ skyMix: .5, haze: .5 });
  expect(gl.draw.mock.lastCall[4].palette.sky).toBeCloseTo((night.sky + state.paint.sky) / 2);
  expect(draw(1)).toMatchObject({ skyTo: 1, skyMix: 1, haze: 0, palette: state.paint });
  expect(state.paint.sky).toBeLessThan(night.sky);
  rooms.mount([target]);
  expect(draw(1)).toMatchObject({ skyTo: 1, skyMix: 1, haze: 0 });
  expect(draw(0)).toMatchObject({ skyFrom: -1, skyMix: 0 });
  rooms.dispose();
});

it("keeps the open sky and the tide of the place being left until halfway", () => {
  const cave = { hour: 9, mist: 0, sky: false, tidal: true }, shore = { ...cave, sky: true };
  expect(fogBetween(cave, shore, 0)).toMatchObject({ sky: false, tidal: false });
  expect(fogBetween(cave, shore, 1)).toMatchObject({ sky: true, tidal: true });
  expect(fogBetween(shore, cave, .4)).toMatchObject({ sky: true, tidal: true });
});

function paintScene(gl, w, h) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl);
  for (const slot of [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]) {
    const texture = {};
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, 0, w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, texture);
  }
  gl.drawArrays();
}

function stubGL(uniforms) {
  const set = (at, value) => { uniforms[at] = value; };
  return new Proxy({ canvas: { dataset: {} },
    getError: () => "NO_ERROR", checkFramebufferStatus: () => "FRAMEBUFFER_COMPLETE", getExtension: () => null,
    getUniformLocation: (_, name) => name, uniform4fv: set, uniform3fv: set,
  }, { get: (gl, name) => gl[name] ??= /^[A-Z]/.test(name) ? name : () => ({}) });
}

const open = () => false;
const viewOf = (world, id) => ({
  id, world, traveler: "vale", painting: backdrop(id, world, open), night: isNight(world), residents: () => [],
});

function litWalk(world) {
  const walks = [];
  for (const { from: a, to: b, kind } of realmPaths.values()) for (const [from, to] of [[a, b], [b, a]]) {
    const view = viewOf(world, from), site = realmSite(view), end = realmSite(viewOf(world, to));
    if (kind !== "path" || !site || !end || site.region === end.region || cityOf(from) === cityOf(to)) continue;
    const { x, z } = site.region.mark("vale", site.leg, site.u);
    const lamps = site.region.describe(view, open, open).dusk ?? [];
    if (lamps.length) walks.push({ from, to, far: Math.min(...lamps.map(lamp => Math.hypot(lamp[0] - x, lamp[2] - z))) });
  }
  return walks.sort((a, b) => a.far - b.far)[0];
}

async function filmWalk(turn) {
  const world = createWorld({ seed: 31 }), { from, to } = litWalk(world), uniforms = {}, gl = stubGL(uniforms);
  vi.stubGlobal("Image", class { async decode() {} });
  Object.assign(gpu, { ready: false, region: null, settled: null, gl });
  const { stage, canvas, view, tick } = shoreScene("?shore=3d&ink=1", gl);
  const figure = { dataset: {}, style: { setProperty() {} }, hasAttribute: () => false, getAttribute() {}, classList: { contains: () => false } };
  const show = (id, exposure) => {
    const hour = hourOf(world.turn);
    clock.light = { hour, outside: scenePalette(lightAt(hour), { place: id }) };
    stage.dataset.exposure = exposure;
    view.render({ ...viewOf(world, id), actors: () => [{ id: "vale", figure }] });
  };
  let now = performance.now();
  const time = vi.spyOn(performance, "now").mockImplementation(() => now);
  const ready = async () => {
    await vi.waitFor(() => expect(gpu.ready && !gpu.request && updateCast.mock.calls.length).toBeTruthy(), { timeout: 9000 });
    const drawn = shots.length;
    tick(now += 500);
    return drawn;
  };
  try {
    updateCast.mockClear();
    world.turn = turn;
    show(from, "coast");
    await ready();
    const before = shots.at(-1);
    world.turn++;
    world.log.push({ turn: world.turn, actorId: "vale", verb: "move", fromLocationId: from, locationId: to });
    show(to, "court");
    const started = stage.hasAttribute("data-shore-walking"), first = started ? await ready() : shots.length;
    for (let i = 0; i < 40 && stage.hasAttribute("data-shore-walking"); i++) tick(now += 500);
    const landed = !stage.hasAttribute("data-shore-walking") && !canvas.hidden && stage.dataset.shore === to;
    return { from, to, before, walk: shots.slice(first), uniforms, hours: [hourOf(turn), hourOf(turn + 1)], started, landed };
  } finally {
    clock.light = gpu.gl = null;
    time.mockRestore();
    vi.unstubAllGlobals();
  }
}

const lit = lamps => Array.from({ length: 8 }, (_, i) => [...lamps.slice(4 * i, 4 * i + 4)]).filter(lamp => lamp[3] > 0);

const near = (got, want) => got.forEach((value, i) => expect(value).toBeCloseTo(want[i], 5));

describe("a walk between two lands at noon, dusk and night", () => {
  let films;
  beforeAll(async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    films = [await filmWalk(12), await filmWalk(22), await filmWalk(32)];
    info.mockRestore();
  });

  it("starts, plays and lands", () => {
    for (const { started, landed, walk } of films) expect([started, landed, walk.length > 3]).toEqual([true, true, true]);
  });

  it("eases fog and mist from the first step to the landing", () => {
    for (const { before, walk, hours } of films) {
      const strength = ({ fog }) => [fog.fog[0], fog.mist[3]];
      near(strength(before), [fogAt(hours[0]), dayMist.coast]);
      near(strength(walk[0]), strength(before));
      near(strength(walk.at(-1)), [fogAt(hours[1]), dayMist.court]);
    }
    expect(films.map(({ walk }) => walk[0].fog.fog[0] > 0)).toEqual([false, true, true]);
  });

  it("carries each city's grade across", () => {
    for (const { from, to, before, walk } of films) {
      near(before.grade, cityGrade(from));
      near(walk[0].grade, cityGrade(from));
      near(walk.at(-1).grade, cityGrade(to));
      expect(cityGrade(from)).not.toEqual(cityGrade(to));
    }
  });

  it("hands the painter every fog value", () => {
    for (const { walk, uniforms } of films)
      for (const [name, value] of Object.entries(walk.at(-1).fog)) expect(uniforms[name], name).toEqual(value);
  });

  it("lights lamps at dusk and keeps them at least as bright at night", () => {
    const [noon, dusk, night] = films.map(({ walk }) => ({ scene: lit(walk[0].lamps), fog: lit(walk[0].fog.lamps) }));
    expect(noon).toEqual({ scene: [], fog: [] });
    for (const { scene, fog } of [dusk, night]) expect(Math.min(scene.length, fog.length)).toBeGreaterThan(0);
    const after = ([x, , z]) => night.scene.find(lamp => lamp[0] === x && lamp[2] === z)?.[3] ?? 0;
    expect(dusk.scene.some(lamp => after(lamp) >= lamp[3])).toBe(true);
  });
});
