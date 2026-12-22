import { expect, it } from "vitest";
import { blackFog, dayMist, fogAt, fogUniforms, fogView, tideAt } from "../v2/card-game/black-fog.mjs";
import { hourOf } from "../v2/card-game/stage-light.mjs";
import { isNight } from "../v2/card-game/daylight.mjs";

it("keeps the day clear and lets the fog thicken through dusk until night", () => {
  for (const hour of [6, 9, 12, 15]) expect(fogAt(hour), hour).toBe(0);
  let last = 0;
  for (let hour = 15.5; hour <= 20; hour += .25) {
    expect(fogAt(hour), hour).toBeGreaterThanOrEqual(last);
    last = fogAt(hour);
  }
  for (let turn = 0; turn < 96; turn++)
    if (isNight({ turn })) expect(fogAt(hourOf(turn)), turn).toBeGreaterThan(.1);
  expect(fogAt(24)).toBe(fogAt(0));
});

it("never jumps between two moments", () => {
  for (let hour = 0; hour < 24; hour += .05)
    expect(Math.abs(fogAt(hour + .05) - fogAt(hour)), hour).toBeLessThan(.05);
});

it("gives the painter every lamp it can hold and a value for every uniform", () => {
  const lights = Array.from({ length: 11 }, (_, i) => [i, 1, 2, 1]);
  const view = fogView({ hour: 0, camera: [0, 2, 9, 0], projection: [1, 1, .5], lights, mist: dayMist.coast });
  expect(view.lamps).toHaveLength(32);
  expect([...view.lamps.slice(28)]).toEqual([7, 1, 2, 1]);
  for (const name of fogUniforms) expect(blackFog, name).toMatch(new RegExp(`uniform [^;]*\\b${name}\\b`));
});

it("keeps the lamps nearest the walker when there are too many", () => {
  const lights = Array.from({ length: 11 }, (_, i) => [i, 1, 0, 1]);
  const view = fogView({ hour: 0, camera: [10, 2, 9, 0], projection: [1, 1, .5], lights, star: { x: 10, y: 0, z: 0 } });
  expect([...view.lamps].filter((_, i) => i % 4 === 0)).toEqual([10, 9, 8, 7, 6, 5, 4, 3]);
});

it("drowns the harbor, reaches the market and leaves the heights clear", () => {
  const [harbor, market, summit] = [.3, 2.5, 9.6].map(height => tideAt(0, height));
  expect(harbor.drown).toBeGreaterThan(.8);
  expect(harbor.sunk).toBe(0);
  expect(market.drown).toBe(0);
  expect(market.clear).toBeLessThan(.3);
  expect(summit.clear).toBe(1);
  let last = 0;
  for (let hour = 15.5; hour <= 20; hour += .25) {
    expect(tideAt(hour, 0).surface).toBeGreaterThanOrEqual(last);
    last = tideAt(hour, 0).surface;
  }
  for (let height = 0; height < 12; height += .1)
    expect(Math.abs(tideAt(0, height + .1).clear - tideAt(0, height).clear), height).toBeLessThan(.1);
});

it("leaves other worlds with the fog at the walker's feet", () => {
  const view = fogView({ hour: 0, camera: [0, 2, 9, 0], projection: [1, 1, .5], star: { x: 0, y: 6, z: 0 } });
  expect(view.tide).toEqual([6, 6, 0, 0]);
});
