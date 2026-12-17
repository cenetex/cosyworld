import { expect, it } from "vitest";
import { exchangeCamera, projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

it.each([[390, 844], [1440, 900], [844, 390]])("frames faces at %i × %i", (w, h) => {
  const floor = shoreFloor(h);
  const a = { x: -.435, y: 1.63, z: 0 }, b = { ...a, x: .435 };
  const base = [0, 1.22, 3.7, 0];
  const shot = (fight, u) => exchangeCamera(base, a, b, w, h, floor, fight, u);
  const frame = (point, camera) => projectFoot(point, camera, w, h, floor);
  expect(frame(b, shot(false, 0)).left).toBeCloseTo(frame(b, base).left);
  const talk = frame(b, shot(false, 1));
  expect(talk.pixels).toBeGreaterThan(frame(b, base).pixels * 1.5);
  expect(talk.top).toBeGreaterThan(70);
  expect(talk.top).toBeLessThan(h * .4);
  const near = frame(a, shot(true, 1)), far = frame(b, shot(true, 1));
  expect(near.pixels).toBeGreaterThan(far.pixels * 1.4);
  expect(near.left).toBeGreaterThan(0);
  expect(near.left).toBeLessThan(w / 2);
  expect(far.left).toBeGreaterThan(w / 2);
  expect(far.left).toBeLessThan(w);
});

it.each([[390, 844], [1440, 900], [844, 390]])("keeps both combatants in shot at %i × %i", (w, h) => {
  const floor = shoreFloor(h);
  for (const span of [1.06, 2.25, 2.54, 2.6, -2.6]) {
    const a = { x: -span/2, y: 1.63, z: 0 }, b = { ...a, x: span/2 };
    const shot = exchangeCamera([0, 1.22, 3.7, 0], a, b, w, h, floor, true, 1);
    for (const p of [a, b]) {
      const face = projectFoot(p, shot, w, h, floor);
      expect(Math.min(face.left, w - face.left)).toBeGreaterThan(.21 * face.pixels);
      expect(face.top).toBeGreaterThan(.2 * face.pixels);
    }
  }
});
