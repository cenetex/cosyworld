import { expect, it } from "vitest";
import { LIGHT_TINTS, lightAt, scenePalette } from "../v2/card-game/stage-light.mjs";

it.each(["greek-harbor", "wilderness-mossy-crossroads"])("separates sky and shadow at %s", place => {
  const at = hour => scenePalette(lightAt(hour), { place });
  const day = at(12), gold = at(16.25), dusk = at(17.25), night = at(0);
  expect(day.air[2] - day.air[0]).toBeGreaterThan(0.35);
  expect(day.warmth).toBeGreaterThan(0);
  expect(gold.shade[0] - gold.shade[2]).toBeGreaterThan(0.35);
  for (const light of [gold, dusk]) {
    expect(light.air[0] - light.air[2]).toBeGreaterThan(0.2);
    expect(light.water[2] - light.water[1]).toBeGreaterThan(0.2);
  }
  expect(dusk.shade[2]).toBeGreaterThan(dusk.shade[0]);
  expect(dusk.shade[0]).toBeGreaterThan(dusk.shade[1]);
  expect(night.air[2]).toBeGreaterThan(2 * night.air[1]);
  expect(night.shade[2]).toBeGreaterThan(2 * night.shade[0]);
  expect(LIGHT_TINTS.lamp[0]).toBeGreaterThan(2 * LIGHT_TINTS.lamp[2]);
});
