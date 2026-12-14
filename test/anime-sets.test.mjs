import { expect, it } from "vitest";
import { createSets } from "../v2/card-game/black-pond/ink/anime-sets.mjs";

function stage() {
  const surfaces = [], placements = [], marks = [];
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const brush = {
    beginPath: noop, lineTo: noop, stroke: noop, fill: noop, ellipse: noop,
    save: noop, restore: noop, translate: noop, scale: noop, setTransform: noop,
    closePath: noop, fillRect: noop, moveTo: noop, quadraticCurveTo: noop, clip: noop,
    createLinearGradient: gradient, createRadialGradient: gradient,
  };
  const ownerDocument = {
    createElement() {
      const surface = { getContext: () => ({ ...brush }) };
      surfaces.push(surface);
      return surface;
    },
  };
  const context = {
    ...brush,
    canvas: { width: 1280, height: 720, ownerDocument },
    drawImage: (image, x, y, w, h) => placements.push({ image, x, y, w, h }),
    ellipse: (...args) => marks.push(args),
  };
  return { context, surfaces, placements, marks };
}

it.each(["station","harbor","shrine"])("reuses the three %s planes across camera moves and seeks", place => {
  const draw = createSets();
  const { context, surfaces, placements, marks } = stage();
  function sample(time, pan) {
    marks.length = placements.length = 0;
    draw(context, { place, light: "night", seed: 91, time, pan });
    expect(placements.map(p => p.image)).toEqual(surfaces);
    for (const {x, y, w, h} of placements) {
      expect(x).toBeLessThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(0);
      expect(x + w).toBeGreaterThanOrEqual(1280);
      expect(y + h).toBeGreaterThanOrEqual(720);
    }
    return { marks: marks.slice(), positions: placements.map(p => p.x) };
  }
  const start = sample(0, -1);
  expect(sample(2, -1).marks).not.toEqual(start.marks);
  const right = sample(2, 1);
  const shifts = start.positions.map((x, i) => x - right.positions[i]);
  expect(shifts[2]).toBeGreaterThan(shifts[1]);
  expect(shifts[1]).toBeGreaterThan(shifts[0]);
  expect(sample(0, -1)).toEqual(start);
  expect(surfaces).toHaveLength(3);
  draw(context, { place, light: "night", seed: 92 });
  expect(surfaces).toHaveLength(6);
  draw(context, { place, light: "dusk", seed: 92 });
  expect(surfaces).toHaveLength(9);
});
