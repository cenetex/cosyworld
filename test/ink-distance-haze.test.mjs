import { expect, it } from "vitest";
import { distanceHaze } from "../v2/card-game/black-pond/ink/pond-stage.mjs";
import { locationWeather } from "../v2/card-game/weather.mjs";

function haze(id, turn = 0) {
  const current = locationWeather({ turn }, id);
  return distanceHaze(id, { exposure: current?.exposure, weather: current?.condition });
}

it("increases haze as the harbor clouds over and clears with the weather", () => {
  const id = "greek-harbor";
  const [clear, cloud, rain, mist, reset] = [0, 12, 24, 48, 60].map(turn => haze(id, turn));
  expect(clear).toBeGreaterThan(0);
  expect(cloud).toBeGreaterThan(clear);
  expect(rain).toBeGreaterThan(cloud);
  expect(mist).toBeGreaterThan(rain);
  expect(reset).toBe(clear);
});

it("keeps snow lighter than woodland and leaves the river mistier during rain", () => {
  const woodland = haze("forest-trail");
  for (const id of ["wilderness-snow-brook", "wilderness-frostpine-ridge"]) {
    expect(haze(id)).toBeGreaterThan(0);
    expect(haze(id)).toBeLessThan(woodland);
  }
  expect(haze("willows-camp")).toBeGreaterThan(woodland);
  expect(haze("solar-sun-gate")).toBeGreaterThan(0);
});

it("preserves the lighting of interiors, enclosed stages, the pond and the Void", () => {
  for (const id of [
    "greek-thinkery", "greek-palace", "greek-jocasta-rooms", "greek-underworld",
    "forest-cottage", "attic", "ruby-high-library", "pond", "elysium-void-001",
  ]) expect(haze(id, 48), id).toBe(0);
});
