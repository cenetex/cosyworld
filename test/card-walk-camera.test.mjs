import { expect, it } from "vitest";
import { walkEase, walkTime, walkShot } from "../v2/card-game/walk-camera.mjs";
import { cameraMove } from "../v2/card-game/card-camera.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

const w = 390, h = 844, floor = shoreFloor(h);
const shotAt = t => {
  const point = { x: 8 * t, y: 0, z: 0 };
  return { point, camera: [point.x, 2, 7, .25 * Math.sin(2 * Math.PI * t) ** 3] };
};

it("eases a walk for at least 0.8 s, turns slowly, and looks up without moving the figure", () => {
  const ms = 3000, speed = x => (walkEase(x + .001, ms) - walkEase(x, ms)) / .001;
  expect(speed(0)).toBeLessThan(.01);
  expect(speed(.4 / 3)).toBeCloseTo(speed(.5) / 2, 1);
  expect(speed(.8 / 3)).toBeCloseTo(speed(.5), 1);
  const time = walkTime(shotAt, 2400);
  let last = 0;
  for (let i = 1; i <= 600; i++) {
    const yaw = shotAt(walkEase(i / 600, time)).camera[3];
    expect(Math.abs(yaw - last) * 180 / Math.PI * 600000 / time).toBeLessThan(15);
    last = yaw;
  }
  const view = shotAt(.5), shot = walkShot(view, .5, w, h, floor);
  const before = projectFoot(view.point, view.camera, w, h, floor);
  const after = projectFoot(view.point, shot, w, h, floor);
  expect(shot[1]).toBeLessThan(view.camera[1]);
  expect(after.top).toBeCloseTo(before.top);
  expect(after.left).toBeCloseTo(before.left);
  for (const t of [0, 1]) expect(walkShot(shotAt(t), t, w, h, floor)).toEqual(shotAt(t).camera);
});

it("eases into a shot with a different lens and follows the map to a new place", () => {
  const move = cameraMove(900);
  move("wide", [0, 1, 4, 0, 1], 0);
  move.shift([10, 0, 0]);
  const close = [12, 1, 2, 0, 2, .1];
  expect(move("close", close, 10)).toEqual([10, 1, 4, 0, 1, 0]);
  const half = move("close", close, 460);
  expect(half[0]).toBeCloseTo(11);
  expect(half[5]).toBeCloseTo(.05);
});
