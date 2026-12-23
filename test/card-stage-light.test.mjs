import { describe, expect, it } from "vitest";
import {
  GENTLE,
  groundPools,
  hourOf,
  isNeutral,
  lightAt,
  lightPath,
  lightStyle,
  LIGHT_TINTS,
  nightness,
  placeLight,
  scenePalette,
} from "../v2/card-game/stage-light.mjs";
import { DAYLIGHT_TURNS, isNight } from "../v2/card-game/daylight.mjs";

describe("stage time of day", () => {
  it("reads the rules' 48-play day as game hours", () => {
    expect(hourOf(0)).toBe(6);
    expect(hourOf(12)).toBe(12);
    expect(hourOf(DAYLIGHT_TURNS)).toBe(18);
    expect(hourOf(36)).toBe(0);
    expect(hourOf(47)).toBe(5.5);
    expect(hourOf(48 * 3 + 12)).toBe(12);
    // The painted night (rules) always falls between 18:00 and 06:00.
    for (let turn = 0; turn < 96; turn += 1) {
      const hour = hourOf(turn);
      expect(isNight({ turn })).toBe(hour >= 18 || hour < 6);
    }
  });

  it("names eight periods and darkens toward midnight", () => {
    const periods = new Set(
      Array.from({ length: 96 }, (_, i) => lightAt(i / 4).period),
    );
    expect([...periods].sort()).toEqual(
      [
        "afternoon",
        "dawn",
        "dusk",
        "golden hour",
        "midnight",
        "morning",
        "night",
        "noon",
      ].sort(),
    );
    const noon = lightAt(12);
    expect(isNeutral(noon)).toBe(true);
    const golden = lightAt(16.25);
    expect(golden.shade[0]).toBeGreaterThan(golden.shade[2]);
    const midnight = lightAt(0);
    expect(midnight.light).toBeLessThan(lightAt(21).light);
    expect(midnight.vignette).toBeGreaterThan(0.5);
    expect(Math.max(...midnight.shade)).toBeLessThan(0.6);
  });

  it("changes smoothly between hours", () => {
    for (let h = 0; h < 24; h += 0.05) {
      const a = lightAt(h);
      const b = lightAt(h + 0.05);
      expect(Math.abs(a.light - b.light)).toBeLessThan(0.05);
      for (const i of [0, 1, 2])
        expect(Math.abs(a.shade[i] - b.shade[i])).toBeLessThan(0.08);
    }
  });

  it("keeps only a gentle share of the grade over a painted night", () => {
    const full = lightAt(0);
    const gentle = lightAt(0, GENTLE);
    expect(gentle.light).toBeCloseTo(1 - (1 - full.light) * GENTLE);
    expect(gentle.vignette).toBeCloseTo(full.vignette * GENTLE);
    expect(isNeutral(lightAt(0, 0))).toBe(true);
  });

  it("lets fixtures soften the painting while the sky follows the hour", () => {
    for (const hour of [12, 17.5, 18, 0, 5.5]) {
      const ambient = lightAt(hour, 0.35, true);
      expect(ambient.dark).toBe(lightAt(hour).dark);
      expect(ambient.vignette).toBe(0);
      expect(ambient.stars).toBe(lightAt(hour).stars);
      expect(ambient.shade).toEqual(lightAt(hour, 0.35).shade);
    }
  });

  it("eases forward, sweeps a long rest and cuts going back", () => {
    expect(lightPath(10, 11)).toMatchObject({ from: 10, to: 11 });
    expect(lightPath(10, 11).duration).toBeGreaterThan(0);
    // A long rest is a shorter time-lapse through the hours between.
    expect(lightPath(30, 48).duration).toBeLessThan(lightPath(30, 31).duration);
    expect(lightPath(30, 48).duration).toBeGreaterThan(0);
    expect(lightPath(30, 2)).toMatchObject({ from: 2, duration: 0 });
    expect(lightPath(null, 5)).toMatchObject({ from: 5, duration: 0 });
    expect(lightPath(0, 200).duration).toBe(0);
  });

  it("writes the CSS grade", () => {
    expect(lightStyle(lightAt(12))).toEqual({
      "--tod-shade": "rgb(128 128 128)",
      "--light-pools": "none",
      "--tod-desat": "0",
      "--tod-vignette": "0",
      "--tod-figure": "brightness(1) saturate(1)",
      "--light-x": "0.5",
      "--light-y": "0.5",
      "--light-r": "0.3",
      "--light-on": "0",
    });
  });
});

describe("lighting the same place from fixed and travelling cameras", () => {
  it("keeps the full sky independent of the grade on the illustration", () => {
    for (const place of ["greek-harbor", "wilderness-mossy-crossroads"]) {
      const at = (h) => scenePalette(lightAt(h), { place });
      const day = at(12), gold = at(16.25), dusk = at(17.5), night = at(0);
      expect(day.shade).toEqual([1, 1, 1]);
      expect(gold.shade[0]).toBeGreaterThan(gold.shade[2]);
      expect(gold.dusk).toBeLessThan(day.dusk);
      expect(night.shade[2]).toBeGreaterThan(night.shade[0]);
      for (const channel of ["shade", "air", "water"]) {
        expect(dusk[channel][1]).toBeGreaterThan(night[channel][1]);
        expect(dusk[channel][1]).toBeLessThan(day[channel][1]);
      }
      expect(dusk.dusk).toBeGreaterThan(day.dusk);
      expect(dusk.dusk).toBeLessThan(night.dusk);
      expect(dusk.glow).toBeGreaterThan(night.glow);
      expect(scenePalette(lightAt(0, GENTLE), { place })).toEqual(night);
      expect(at(24)).toEqual(night);
    }
  });

  it("keeps moonlit sets cool at noon and gives the attic its visible lamp", () => {
    const noon = lightAt(12);
    for (const options of [{ place: "pond" }, { underground: true }, { place: "attic" }])
      expect(scenePalette(noon, options).sky).toBe(1);
    expect(scenePalette(noon, { place: "attic", lamp: true }).night).toBe(0);
    const library = scenePalette(lightAt(0), { interior: true });
    expect(library.sky).toBe(1);
    expect(library.shade[0]).toBeGreaterThan(library.shade[2]);
    expect(library.night).toBeLessThan(0.2);
  });
});

describe("stage light pools", () => {
  it("lights pools only as the hour darkens", () => {
    expect(nightness(12)).toBe(0);
    expect(nightness(0)).toBeCloseTo(1);
    expect(nightness(19)).toBeGreaterThan(0);
  });

  it("projects both fixtures and the portable light into the CSS painting in shader order", () => {
    const pools = [
      { x: 20, y: 40, r: 0.22, tint: "lamp", on: 1 },
      { x: 55, y: 10, r: 0.13, tint: "signal", on: 1 },
      { x: 70, y: 65, r: 0.35, tint: "fire", on: 0.5 },
      { x: 80, y: 65, r: 0.2, tint: "lamp", on: 0 },
    ];
    const style = lightStyle({ ...lightAt(0), pools });
    const layers = style["--light-pools"].split("radial-gradient(").slice(1);
    expect(layers).toHaveLength(3);
    expect(layers[0]).toContain("var(--art-h) * 0.35");
    expect(layers[0]).toContain("var(--art-w) * 0.7");
    expect(layers[1]).toContain("rgb(160 83 71 / 1)");
    expect(layers[2]).toContain("var(--art-top) + var(--art-h) * 0.4");
    expect(style["--light-x"]).toBe("0.2");
  });
  it("keeps authored light conservative and in the painting", () => {
    const garden = placeLight("forest-garden");
    expect(garden.stars).toHaveLength(4);
    expect(garden.moon).toHaveLength(3);
    expect(placeLight("nowhere")).toEqual({});
    expect(placeLight("attic").lights[0]).toMatchObject({ item: "lamp" });
    for (const id of ["attic", "forest-cottage"])
      for (const pool of placeLight(id).lights) {
        expect(pool.x).toBeGreaterThanOrEqual(0);
        expect(pool.x).toBeLessThanOrEqual(100);
        expect(LIGHT_TINTS[pool.tint]).toBeDefined();
      }
  });
});

it("keeps a painting's own lamp pools off the 3D ground", () => {
  const painted = placeLight("greek-road-thebes").lights, held = { x: 40, y: 50, portable: true };
  expect(painted.length).toBeGreaterThan(0);
  expect(groundPools([held, ...painted], "greek-road-thebes")).toEqual([held]);
  expect(groundPools([held, ...painted])).toHaveLength(1 + painted.length);
  expect(groundPools()).toEqual([]);
});
