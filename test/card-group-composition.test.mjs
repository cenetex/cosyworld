import { afterEach, expect, it, vi } from "vitest";
import { createPreferredLocationsView } from "../v2/card-game/preferred-locations-view.mjs";
import { preferredLocations } from "../v2/card-game/preferred-locations.mjs";
import greek from "../v2/card-game/assets/staging/greek.json" with { type: "json" };
import core from "../v2/card-game/assets/staging/core.json" with { type: "json" };

afterEach(() => vi.unstubAllGlobals());

it.each([[390, 844], [320, 568]])("separates three faces at %i × %i and clears the raised hand", (width, height) => {
  let draw;
  vi.stubGlobal("requestAnimationFrame", (fn) => { draw = fn; return 1; });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} });
  const box = { top: 0, bottom: height, height, left: 0, right: width, width };
  const element = (rect) => ({ getBoundingClientRect: () => rect });
  const dock = element({ ...box, top: height * 0.78 });
  const dialogue = { hidden: true };
  vi.stubGlobal("document", {
    body: { dataset: {} }, querySelector: s => s === ".dialogue" ? dialogue : dock,
  });
  const stage = { ...element(box), dataset: {}, style: { setProperty() {} } };
  // Two painted marks project off the left edge in reverse DOM order.
  const painting = element({ ...box, left: -height, width: height * 1.78 });
  const cast = { ...element(box), dataset: { shared: "false" }, addEventListener() {} };
  const show = createPreferredLocationsView(stage, painting, cast);
  function group(place, ids) {
    const marks = preferredLocations(place, null, ids, { ...core.places, ...greek.places });
    cast.children = ids.map(avatar => ({
      style: {}, dataset: { avatar, depth: avatar === "vale" ? "foreground" : "back" },
      querySelector: () => place === "pond" ? {} : null,
      getBoundingClientRect() {
        const h = parseFloat(this.style.maxHeight);
        return { width: h * 2 / 3, height: h };
      },
    }));
    show(ids.map(id => ({ id, paintedSpot: marks[id] })), { x: 70 });
    draw();
    return cast.children.map(el => parseFloat(el.style.left));
  }
  const [antigone, visitor, guard] = group("greek-gate", ["greek-antigone", "vale", "greek-guard"]);
  expect(antigone - visitor).toBeGreaterThan(width / 4);
  expect(guard - antigone).toBeGreaterThan(width / 4);
  const [keeper, vale, moth] = group("pond", ["keeper", "vale", "moth"]);
  expect(keeper - moth).toBeGreaterThan(width / 5);
  expect(vale - keeper).toBeGreaterThan(width / 3);
  document.body.dataset.handExpanded = "true";
  group("pond", ["keeper", "vale", "moth"]);
  for (const el of cast.children) {
    const x = parseFloat(el.style.left), half = el.getBoundingClientRect().width / 2;
    expect(x - half).toBeGreaterThanOrEqual(0);
    expect(x + half).toBeLessThanOrEqual(width);
    expect(height - parseFloat(el.style.bottom)).toBeLessThan(dock.getBoundingClientRect().top);
  }
});
