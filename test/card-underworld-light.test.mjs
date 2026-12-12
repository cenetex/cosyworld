import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { placeLight } from "../v2/card-game/stage-light.mjs";
import weather from "../v2/card-game/weather.json" with { type: "json" };

it("gives each Underworld stop its own ambient light without loading impact art", () => {
  const css = readFileSync(new URL("../v2/card-game/weather.css", import.meta.url), "utf8");
  const stops = weather.places.underworld.underground;
  const cues = stops.map((id) => placeLight(id).ambience);
  expect(new Set(cues.map((cue) => cue.kind)).size).toBe(stops.length);
  for (const cue of cues) {
    expect(cue.impact).toBeUndefined();
    expect(css).toContain(`.stage[data-ambience="${cue.kind}"]::before`);
  }
  expect(placeLight("greek-eleusis-lower-precinct").ambience).toBeUndefined();
});
