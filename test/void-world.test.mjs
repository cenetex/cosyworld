import { expect, it } from "vitest";
import { voidWorld } from "../v2/card-game/black-pond/ink/void-world.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";

const { places } = packDefinition("elysium");
function build(id, options) {
  const faces = [], paths = [];
  voidWorld({
    triangle: (...args) => faces.push(args),
    stroke: (...args) => paths.push(args),
  }, { id, seed: 121, painting: "./" + places[id].backdrop, ...options });
  return { faces, paths };
}
const point = (v) => v.length === 3 && v.every(Number.isFinite) && v[1] >= 0;
const paint = /^#[0-9a-f]{6}$/;

it("builds bounded above-water meshes and attached paths throughout Elysium", () => {
  for (const id of Object.keys(places)) {
    const { faces, paths } = build(id);
    expect(faces.length, id).toBeGreaterThan(1000);
    expect(faces.length, id).toBeLessThan(8000);
    expect(paths.length, id).toBeGreaterThan(200);
    expect(faces.every(([a, b, c, color]) =>
      point(a) && point(b) && point(c) && paint.test(color)), id).toBe(true);
    expect(paths.every(([points, color, width]) =>
      points.length > 1 && points.every(point) && width > 0 && paint.test(color)), id).toBe(true);
  }
});

it("rebuilds the same node on return without repeating nearby rooms", () => {
  const id = "elysium-void-008";
  const { paths } = build(id);
  expect(build(id).paths).toEqual(paths);
  expect(build(id, { seed: 47 }).paths).not.toEqual(paths);
  expect(build("elysium-void-011").paths).not.toEqual(paths);
  expect(build(id, { scenery: 1 }).paths.length).toBeGreaterThan(paths.length);
});

it("extends the spiral filament only with the active crossing", () => {
  const id = "elysium-gold-spiral";
  const bridge = (painting) => build(id, { painting }).paths.some(
    ([points]) => points.at(-1)[0] === 6 && points[0][0] === 0,
  );
  expect(bridge(places[id].backdrop)).toBe(false);
  expect(bridge(places[id].backdrops[0].backdrop)).toBe(true);
});
