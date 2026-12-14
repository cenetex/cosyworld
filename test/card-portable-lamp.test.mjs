import { beforeAll, describe, expect, it, vi } from "vitest";
let portableLampPool, renderStageLight, stageLight;
beforeAll(async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("getComputedStyle", (el) => ({
    visibility: el.visibility || "visible",
  }));
  ({ portableLampPool, renderStageLight, stageLight } = await import(
    "../v2/card-game/stage-light-view.mjs"
  ));
});
const rect = (left, top, width, height) => ({ left, top, width, height });
function stage({
  lit = "true",
  covered = "false",
  hidden = false,
  blind = false,
  placeCovered = "false",
  width = 20,
  visibility = "visible",
} = {}) {
  const attributes = new Set(blind ? ["data-blind"] : []);
  return {
    dataset: { placeCovered },
    hasAttribute: (name) => attributes.has(name),
    toggleAttribute: (name, force) =>
      force ? attributes.add(name) : attributes.delete(name),
    querySelector: (selector) => {
      if (selector === "#backdrop") return null;
      expect(selector).toBe(".stage-figures");
      return { getBoundingClientRect: () => rect(10, 20, 400, 200) };
    },
    querySelectorAll: (selector) => selector === "#cast > .portrait" ? [] : [
      {
        dataset: { lit, covered },
        visibility,
        closest: () => hidden,
        getBoundingClientRect: () => rect(200, 110, width, 20),
      },
    ],
  };
}
describe("portable lamp pool", () => {
  it("centers on the visible prop in painting coordinates", () => {
    expect(portableLampPool(stage())).toMatchObject({
      x: 50,
      y: 50,
      on: true,
      tint: "lamp",
    });
  });
  it("uses the cropped painting frame rather than the viewport-sized backdrop", () => {
    const shown = stage();
    shown.querySelector = (selector) => ({
      getBoundingClientRect: () =>
        selector === ".stage-figures"
          ? rect(-200, 0, 800, 400)
          : rect(0, 0, 400, 200),
    });
    expect(portableLampPool(shown)).toMatchObject({ x: 51.25, y: 30 });
  });
  it("follows the floor wick through a cropped painting and releases it on pickup", () => {
    const shown = stage();
    const lamp = shown.querySelectorAll()[0];
    const query = shown.querySelector;
    const canvas = {
      dataset: { inkWick: "0.2,0.7" },
      getBoundingClientRect: () => rect(30, 40, 300, 100),
    };
    shown.querySelectorAll = () => [lamp];
    shown.querySelector = s => s.includes("data-ink-wick") ? canvas : query(s);
    lamp.dataset.inkFloor = "";
    expect(portableLampPool(shown)).toMatchObject({ x: 20, y: 45 });
    canvas.dataset.inkWick = "0.6,0.5";
    expect(portableLampPool(shown)).toMatchObject({ x: 50, y: 35 });
    lamp.dataset.covered = "true";
    expect(portableLampPool(shown)).toBeNull();
    lamp.dataset.covered = "false";
    delete lamp.dataset.inkFloor;
    expect(portableLampPool(shown)).toMatchObject({ x: 50, y: 50 });
    lamp.dataset.inkFloor = "";
    canvas.getBoundingClientRect = () => rect(0, 0, 0, 0);
    expect(portableLampPool(shown)).toMatchObject({ x: 50, y: 50 });
  });
  it.each([
    { lit: "false" },
    { covered: "true" },
    { hidden: true },
    { blind: true },
    { placeCovered: "true" },
    { width: 0 },
    { visibility: "hidden" },
  ])("does not disclose or light hidden/unlit props %j", (options) => {
    expect(portableLampPool(stage(options))).toBeNull();
  });
});

it("moves a pool without cutting an active time-of-day ease", () => {
  let clock = 0,
    sequence = 0,
    changed;
  const frames = new Map();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("document", { hidden: false, documentElement: {} });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
    },
  );
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(callback) {
        changed = callback;
      }
      observe() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback) => {
    frames.set(++sequence, callback);
    return sequence;
  });
  vi.stubGlobal("cancelAnimationFrame", (id) => frames.delete(id));
  const tick = () => {
    clock += 16;
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback();
  };
  const shown = stage();
  const lamp = shown.querySelectorAll()[0];
  let x = 200;
  lamp.getBoundingClientRect = () => rect(x, 110, 20, 20);
  shown.querySelectorAll = (selector) =>
    selector === '[data-item="lamp"]' ? [lamp] : [];
  const style = new Map();
  shown.style = { setProperty: (name, value) => style.set(name, value) };
  shown.dataset = {};
  renderStageLight(shown, { turn: 20, lamp: true, ease: false });
  renderStageLight(shown, { turn: 24, lamp: true, ease: true });
  tick();
  const before = stageLight(shown).hour;
  const first = stageLight(shown).palette;
  x += 2;
  let running = true;
  shown.getAnimations = () =>
    running
      ? [
          {
            playState: "running",
            effect: { getComputedTiming: () => ({ endTime: 850 }) },
          },
        ]
      : [];
  changed();
  tick();
  x += 5;
  tick();
  expect(stageLight(shown).pools[0].x).toBe(portableLampPool(shown).x);
  running = false;
  expect(stageLight(shown).hour).toBeGreaterThanOrEqual(before);
  expect(stageLight(shown).hour).toBeLessThan(18);
  expect(stageLight(shown).pools[0].x).toBe(portableLampPool(shown).x);
  for (let i = 0; i < 120; i++) tick();
  const fading = stageLight(shown).palette;
  expect(fading.dusk).toBeGreaterThan(first.dusk);
  for (let i = 0; i < 140; i++) tick();
  expect(fading.dusk).toBeLessThan(stageLight(shown).palette.dusk);
  expect(stageLight(shown).hour).toBe(18);
  expect(frames.size).toBe(0);
  x = 200;
  renderStageLight(shown, { turn: 24, lamp: true, ease: false });
  tick();
  expect(stageLight(shown).pools[0].x).toBe(portableLampPool(shown).x);
  const ambient = Array.from({ length: 4 }, (_, x) => ({ x, y: 50, on: true }));
  renderStageLight(shown, {
    turn: 36,
    lamp: true,
    pools: ambient,
    ease: false,
  });
  expect(stageLight(shown).pools).toHaveLength(4);
  expect(stageLight(shown).pools[0].portable).toBe(true);
  expect(shown.dataset.portableLight).toBe("true");
  lamp.dataset.lit = "false";
  changed();
  tick();
  expect(stageLight(shown).pools.map((p) => p.x)).toEqual([0, 1, 2, 3]);

  lamp.dataset.lit = "true";
  renderStageLight(shown, { turn: 0, lamp: true, ease: false });
  expect(stageLight(shown).pools).toMatchObject([
    { x: 50, y: 50, portable: true, on: 0.15 },
  ]);
  lamp.visibility = "hidden";
  changed();
  tick();
  expect(stageLight(shown).pools).toHaveLength(0);
  renderStageLight(shown, { turn: 36, strength: 0, trailDarkness: 0.75, ease: false });
  expect(shown.dataset.portableLight).toBe("false");
  expect(shown.dataset.graded).toBe("true");
  expect(style.get("--trail-darkness")).toBe("0.75");
  renderStageLight(shown, { turn: 36, strength: 0, ease: false });
  expect(shown.dataset.graded).toBe("false");
  expect(style.get("--trail-darkness")).toBe("0");
  const panes = ["40% 10%, 60% 10%, 60% 55%, 40% 55%"];
  const interior = { windows: panes, turn: 36, strength: 0, ease: false };
  renderStageLight(shown, interior);
  expect(Number(style.get("--outside-night"))).toBeCloseTo(1);
  expect(style.get("--tod-figure")).toBe("brightness(1) saturate(1)");
  expect(decodeURIComponent(style.get("--outside-glass"))).toContain('points="40 10, 60 10, 60 55, 40 55"');
  renderStageLight(shown, { ...interior, turn: 12 });
  expect(style.get("--outside-night")).toBe("0");
  renderStageLight(shown, { turn: 12, strength: 0, ease: false });
  expect(style.get("--outside-glass")).toBe("none");
  renderStageLight(shown, { turn: 36, place: "forest-cottage", interior: true, ease: false });
  const room = stageLight(shown);
  expect(room.palette.sky).toBe(room.outside.sky);
  expect(room.palette.night).toBeLessThan(room.outside.night);
  expect(style.get("--ink-figure")).toBe(room.palette.figure);
  renderStageLight(shown, { turn: 36, place: "forest-garden", ease: false });
  expect(stageLight(shown).palette).toEqual(room.outside);
  vi.restoreAllMocks();
});
