import { expect, it, vi } from "vitest";
import { createShoreView } from "../v2/card-game/shore-view.mjs";
import { sharedRooms } from "../v2/card-game/realm-geometry.mjs";
import { placement } from "../v2/card-game/shore-route.mjs";
import { project } from "../v2/card-game/realms/pond-camera.mjs";

vi.mock("../v2/card-game/realms/pond-paint.mjs", () => ({
  painter: gl => ({ mount: mesh => ({ ...mesh, dispose() {} }), render: gl.draw, dispose() {} }),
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
const frames = [];
const gpu = {
  _init: () => 1, _add_batch: () => 1, _clear_terrain: vi.fn(),
  _frame() { frames.push(this.sceneData[4]); return 1; },
};
vi.mock("../v2/card-game/shore-gpu.mjs", () => ({ default: async () => gpu }));
vi.mock("../v2/card-game/shore-actors.mjs", () => ({ createShoreActors: () => ({ step() {}, update: updateCast, render() {} }) }));
vi.mock("../v2/card-game/stage-ink.mjs", () => ({ stageInk: () => Object.assign(() => {}, { dispose() {} }) }));
vi.mock("../v2/card-game/depth-parallax-view.mjs", () => ({ renderDepth() {} }));
vi.mock("../v2/card-game/stage-light-view.mjs", async original => ({
  ...await original(), stageLight: () => ({ outside: { water: [0, 0, 0, 0], air: [0, 0, 0, 0], shade: [1, 1, 1], sky: 1 } }),
}));
vi.mock("../v2/card-game/realm-scenes.mjs", () => ({
  realmSite: input => input.site, offeredRoute() {}, crossing: () => false, realmWindow: () => ({ neighbors: [], roads: [] }),
  isCompany: () => false, belowWaterline: () => false,
}));

const build = ({ box }) => box("#ffffff", [0, 0, 0], [1, 1, 1]);
function next(x, loading) {
  const id = String(x);
  const region = {
    id, load: async () => loading, describe: () => ({ id, lights: [] }), paths: [{ follow: true }],
    mark: () => ({ x, y: 0, z: 0 }), camera: () => [x, 2, 5, 0],
  };
  return { world: { turn: x, run: { seed: 15 } }, id, actors: () => [], site: { id, leg: 0, u: 1, region } };
}

function shoreScene() {
  let tick;
  const element = () => ({
    dataset: {}, style: { setProperty() {}, removeProperty() {} }, getContext: () => ({}),
    getBoundingClientRect: () => ({ width: 960, height: 640, left: 0, top: 0 }),
    children: [], matches: () => false, hasAttribute: () => false, querySelector() {}, querySelectorAll: () => [],
    addEventListener() {}, toggleAttribute() {}, setAttribute() {}, removeAttribute() {},
  });
  const stage = element(), canvas = element(), cast = element();
  const globals = {
    document: { ...element(), body: element(), getElementById: id => id === "shore-canvas" ? canvas : element() },
    location: { search: "?shore=3d&ink=0" }, window: {}, addEventListener() {}, devicePixelRatio: 1,
    requestAnimationFrame(cb) { tick = cb; return 1; }, cancelAnimationFrame() {}, ResizeObserver: class { observe() {} },
  };
  for (const [key, value] of Object.entries(globals)) vi.stubGlobal(key, value);
  const renderScene = vi.fn();
  const view = createShoreView({ stage, cast, renderScene, reducedMotion: { ...element(), matches: false }, getSelected: () => [] });
  return { stage, canvas, view, renderScene, tick: now => tick(now) };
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
  const state = { id: "greek-jocasta-rooms", actors: [], departureHaze: 1 };
  const data = new Float32Array(140);
  const draw = t => {
    data[139] = t;
    rooms.draw(state, stage, data, 800, 600, 0);
    return gl.draw.mock.lastCall[4];
  };
  const target = { part: {}, current: true, realm: 1, phase: 2 };
  rooms.mount([{ departing: true, realm: 4, part: {}, phase: 1 }, target]);
  expect(draw(0)).toMatchObject({ skyFrom: 4, skyTo: 1, skyMix: 0, haze: 1 });
  expect(draw(.5)).toMatchObject({ skyMix: .5, haze: .5 });
  expect(draw(1)).toMatchObject({ skyTo: 1, skyMix: 1, haze: 0 });
  rooms.mount([target]);
  expect(draw(1)).toMatchObject({ skyTo: 1, skyMix: 1, haze: 0 });
  expect(draw(0)).toMatchObject({ skyFrom: -1, skyMix: 0 });
  rooms.dispose();
});
