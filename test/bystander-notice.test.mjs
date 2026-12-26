import { expect, it } from "vitest";
import { noticePassersby, noticePassing } from "../v2/card-game/bystander-notice.mjs";
import { placement } from "../v2/card-game/shore-route.mjs";

const here = { x: 0, y: 0, z: 0 }, at = (x, z, more) => ({ x, y: 0, z, ...more });

it("lets people far away, upstairs or standing still pass unnoticed", () => {
  expect(noticePassing(here, 0, [])).toBeNull();
  expect(noticePassing(here, 0, [at(3, 0)])).toBeNull();
  expect(noticePassing(here, 0, [{ x: 1, y: 2, z: 0 }])).toBeNull();
  expect(noticePassing(here, 0, [at(1, 0, { gait: 0 })])).toBeNull();
});

it("turns head, eyes and body towards the nearest person passing", () => {
  const right = noticePassing(here, 0, [at(1.4, .8), at(-2, 0)]), left = noticePassing(here, 0, [at(-1.4, .8)]);
  for (const part of ["head", "eyes", "body"]) {
    expect(right[part]).toBeGreaterThan(0);
    expect(left[part]).toBeCloseTo(-right[part]);
  }
  expect(Math.abs(noticePassing(here, Math.atan2(1.4, .8), [at(1.4, .8)]).head)).toBeLessThan(1e-9);
});

it("leans away only when someone is very close", () => {
  expect(Math.abs(noticePassing(here, 0, [at(1.6, 0)]).lean)).toBe(0);
  const right = noticePassing(here, 0, [at(.7, 0)]), front = noticePassing(here, 0, [at(0, .7)]);
  expect(right.lean).toBeLessThan(-.5);
  expect(right.back).toBeCloseTo(0);
  expect(front.back).toBeGreaterThan(.5);
  expect(front.lean).toBeCloseTo(0);
});

it("eases in and out along a whole pass without a jump", () => {
  let last;
  for (let i = 0; i <= 600; i++) {
    const now = noticePassing(here, .4, [at(-3 + i / 100, .8)]) ?? { head: 0, eyes: 0, body: 0, lean: 0, back: 0 };
    if (last) for (const key of Object.keys(now)) expect(Math.abs(now[key] - last[key]), key).toBeLessThan(.04);
    last = now;
  }
  expect(last).toEqual({ head: 0, eyes: 0, body: 0, lean: 0, back: 0 });
});

it("turns awake people as someone walks by, keeps their feet planted, and leaves sleepers and conversations alone", () => {
  const actor = (point, pose = {}, more = {}) => {
    const figure = {};
    placement.set(figure, { point, yaw: 0, restTurn: 0, stride: 0, ...pose });
    return { figure, ...more };
  };
  const cast = () => [actor(at(1, .5), { walking: true, stride: 1 }), actor(here), actor(here, {}, { pose: "sleep" })];
  const [walker, awake, asleep] = cast();
  noticePassersby({ actors: [walker, awake, asleep] });
  expect(placement.get(awake.figure).restTurn).toBeGreaterThan(0);
  expect(placement.get(awake.figure).point).toEqual(here);
  expect(placement.get(asleep.figure).notice).toBeUndefined();
  const talking = cast();
  noticePassersby({ actors: talking, talk: {} });
  expect(placement.get(talking[1].figure).notice).toBeUndefined();
});
