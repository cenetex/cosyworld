import { expect, it } from "vitest";
import { blackFog, dayMist, fogAt, fogUniforms, fogView } from "../v2/card-game/black-fog.mjs";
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
