import { afterEach, expect, it, vi } from "vitest";
import { createPreferredLocationsView } from "../v2/card-game/preferred-locations-view.mjs";

afterEach(() => vi.unstubAllGlobals());
it("reclamps an expanding awake portrait and releases departed figures", () => {
  let pending, resize, loaded;
  const observed = new Set();
  vi.stubGlobal("requestAnimationFrame", (fn) => {
    pending = fn;
    return 1;
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(fn) {
        resize = fn;
      }
      observe(el) {
        observed.add(el);
      }
      unobserve(el) {
        observed.delete(el);
      }
    },
  );
  const box = {
    top: 0,
    bottom: 900,
    left: 0,
    right: 1000,
    width: 1000,
    height: 900,
  };
  const element = (rect) => ({
    dataset: {},
    style: { setProperty() {}, getPropertyValue: () => "0.5" },
    addEventListener: (name, fn) => { if (name === "load") loaded = fn; },
    getBoundingClientRect: () => rect,
  });
  const stage = element(box),
    art = element(box),
    cast = element(box);
  const dockBox = { top: 800, left: 0, right: 1000 };
  const dialogueBox = { top: 750, left: 0, right: 1000 };
  const dock = element(dockBox), dialogue = element(dialogueBox);
  vi.stubGlobal("document", {
    body: { dataset: {} },
    querySelector: (selector) => selector === ".dialogue" ? dialogue : dock,
  });
  let height = 200;
  const figure = {
    parentElement: cast,
    dataset: { avatar: "greek-baker" },
    style: {},
    getBoundingClientRect: () => ({ height, width: (height * 2) / 3 }),
  };
  cast.children = [figure];
  const show = createPreferredLocationsView(stage, art, cast);
  show([{ id: "greek-baker", paintedSpot: [50, 40, 1] }]);
  pending();
  const desktopMax = figure.style.maxHeight;
  show([{ id: "greek-baker", paintedSpot: [50, 40, 1] }], null, "resident");
  pending();
  expect(figure.style.maxHeight).toBe(desktopMax);
  const oldBottom = parseFloat(figure.style.bottom);
  height = 600;
  expect(box.bottom - oldBottom - height).toBeLessThan(0);
  expect(observed.has(figure)).toBe(true);
  resize();
  pending();
  expect(
    box.bottom - parseFloat(figure.style.bottom) - height,
  ).toBeGreaterThanOrEqual(14);
  document.body.dataset.handExpanded = "true";
  cast.getBoundingClientRect = () => ({ ...box, top: 64 });
  resize();
  pending();
  expect(box.bottom - parseFloat(figure.style.bottom) - height).toBeGreaterThanOrEqual(64);
  document.body.dataset.handExpanded = "false";
  cast.getBoundingClientRect = () => box;
  box.width = box.right = 390;
  resize();
  pending();
  const homeMax = parseFloat(figure.style.maxHeight);
  expect(homeMax).toBeGreaterThanOrEqual(box.width);
  expect(homeMax).toBeLessThan(box.width * 1.1);
  show([{ id: "greek-baker", paintedSpot: [50, 40, 1] }]);
  pending();
  expect(parseFloat(figure.style.maxHeight)).toBeGreaterThan(homeMax);
  height = 400;
  const group = [figure, ...["vale", "moth"].map((avatar) => ({
    ...figure, dataset: { avatar }, style: {},
  }))];
  cast.children = group;
  show(group.map((el, i) => ({
    id: el.dataset.avatar, paintedSpot: [10 + i * 40, 80, 1],
  })));
  pending();
  for (const el of group) {
    const left = parseFloat(el.style.left);
    expect(left - height / 3).toBeGreaterThanOrEqual(0);
    expect(left + height / 3).toBeLessThanOrEqual(box.width);
  }
  box.height = box.bottom = 640;
  dockBox.top = 500;
  dialogueBox.top = 416;
  height = 195;
  const crowd = ["vale", "nell", "mara", "ash", "keeper", "boardyai"].map((avatar) => ({
    ...figure, dataset: { avatar }, style: {},
  }));
  cast.children = crowd;
  show(crowd.map((el, i) => ({
    id: el.dataset.avatar, paintedSpot: [10 + i * 16, 98, 1],
  })));
  pending();
  const headsClear = () => {
    for (const el of crowd) {
      const top = box.bottom - parseFloat(el.style.bottom) - height;
      expect(top).toBeGreaterThanOrEqual(box.top);
      expect(top + height * 0.25).toBeLessThan(dialogueBox.top);
    }
  };
  headsClear();
  expect(observed.has(dialogue)).toBe(true);
  dialogueBox.top = 340;
  resize();
  pending();
  headsClear();
  box.width = box.right = 844;
  box.height = box.bottom = 390;
  dockBox.top = dialogueBox.top = 255;
  height = 310;
  let opaqueTop = 0;
  figure.dataset.pose = "sleep";
  figure.querySelector = () => ({
    naturalWidth: 1024, naturalHeight: 1536,
    style: { getPropertyValue: () => String(opaqueTop) },
  });
  cast.children = [figure];
  const sleepSpot = () => show([{ id: figure.dataset.avatar, paintedSpot: [50, 98, 1] }]);
  sleepSpot();
  pending();
  expect(box.bottom - parseFloat(figure.style.bottom)).toBeGreaterThan(dialogueBox.top);
  opaqueTop = 0.39;
  loaded();
  pending();
  const canvasTop = box.bottom - parseFloat(figure.style.bottom) - height;
  expect(canvasTop).toBeLessThan(0);
  expect(canvasTop + opaqueTop * height).toBeGreaterThanOrEqual(box.top);
  expect(box.bottom - parseFloat(figure.style.bottom)).toBeLessThan(dialogueBox.top);
  const fullMax = parseFloat(figure.style.maxHeight), fullMin = parseFloat(figure.style.minHeight);
  figure.dataset.avatar = "fate-blind";
  height /= 2;
  sleepSpot();
  pending();
  expect(parseFloat(figure.style.maxHeight)).toBe(fullMax / 2);
  expect(parseFloat(figure.style.minHeight)).toBe(fullMin / 2);
  figure.parentElement = null;
  cast.children = [];
  show([]);
  expect(observed.has(figure)).toBe(false);
});

it("keeps an authored landmark in view while still centering unframed cast", () => {
  let pending;
  vi.stubGlobal("requestAnimationFrame", (fn) => { pending = fn; return 1; });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} });
  vi.stubGlobal("document", { body: { dataset: {} }, querySelector: () => null });
  const focus = new Map([["--focus-x", "0.5"]]);
  const rect = { top: 0, bottom: 844, left: 0, right: 390, width: 390, height: 844 };
  const stage = {
    dataset: {},
    style: { setProperty: (k, v) => focus.set(k, v), getPropertyValue: (k) => focus.get(k) },
    getBoundingClientRect: () => rect,
  };
  const art = { getBoundingClientRect: () => ({ ...rect, width: 1500 }) };
  const cast = { children: [], addEventListener() {}, getBoundingClientRect: () => rect };
  const show = createPreferredLocationsView(stage, art, cast);
  const actors = [{ id: "vale", paintedSpot: [30, 80, 1] }];
  show(actors, { x: 70, y: 50 });
  pending();
  expect(focus.get("--focus-x")).toBe("0.7");
  focus.set("--focus-x", "0.5");
  show(actors);
  pending();
  expect(Number(focus.get("--focus-x"))).toBeCloseTo((195 - 450) / (390 - 1500));
});
