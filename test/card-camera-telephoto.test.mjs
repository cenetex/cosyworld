import { expect, it } from "vitest";
import { cardCamera, closeUpPush } from "../v2/card-game/card-camera.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

it.each([[390, 844], [1280, 800], [844, 390]])("compresses depth at %i × %i without resizing the cast", (w, h) => {
  const floor = shoreFloor(h);
  const a = { x: -.4, y: 1.7, z: 0 }, b = { ...a, x: .4 };
  const base = [0, 1.4, 4, 0];
  const frame = (kind) => cardCamera(base, { kind }, a, b, w, h, floor);
  const face = Math.min(h * 1.24 * (h < 480 ? .65 : 1), w * 1.46);
  const pair = Math.min(h * .7, w * (w < h ? .495 : .45) / .8);
  for (const [camera, distance, size] of [[frame("face"), 2.48, face], [frame("pair"), 3.1, pair]]) {
    const head = projectFoot(a, camera, w, h, floor);
    expect(head.pixels).toBeCloseTo(size);
    expect(1 / head.ray[2]).toBeGreaterThan(distance);
    const far = projectFoot({ ...a, z: -6 }, camera, w, h, floor);
    expect(far.pixels / size).toBeGreaterThan(distance / (distance + 6 * Math.cos(camera[3])));
  }
});

it.each([true, false])("holds a floor detail steady with a shifting horizon (anchored %s)", (anchored) => {
  const base = [1, 1.3, 9, .37];
  const mark = anchored ? { x: 2, y: .2, z: 5 }
    : { x: 1 + 3.1 * Math.sin(.37), y: .2, z: 9 - 3.1 * Math.cos(.37) };
  const view = [1280, 800, shoreFloor(800)];
  const before = projectFoot(mark, [...base, .96], ...view);
  const camera = cardCamera(base, { kind: "detail" }, anchored ? mark : null, null, ...view);
  expect(camera[4]).toBeGreaterThan(.96);
  const after = projectFoot(mark, camera, ...view);
  for (const key of ["top", "left", "pixels"]) expect(after[key]).toBeCloseTo(before[key]);
});

it("eases a held close-up forward a little, then stops", () => {
  const steps = [0, 1, 2, 3, 4.5, 60].map(t => closeUpPush(t));
  expect(steps[0]).toBe(1);
  expect(steps).toEqual(steps.toSorted((a, b) => a - b));
  expect(steps[1] - steps[0]).toBeGreaterThan(steps[3] - steps[2]);
  expect(steps[4]).toBeCloseTo(1.04);
  expect(steps[5]).toBe(steps[4]);
});
