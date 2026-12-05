import { describe, expect, it } from "vitest";
import { createWorld, places } from "../v2/card-game/world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import before from "./fixtures/place-backdrops.json" with { type: "json" };

const mounted = (catalog) =>
  Object.fromEntries(Object.entries(catalog).filter(([id]) => places[id]));
const paintings = (world) =>
  Object.fromEntries(
    Object.keys(places)
      .sort()
      .map((id) => [id, backdrop(id, world)]),
  );
const night = (world) => ({ ...world, turn: DAYLIGHT_TURNS });

describe("alternate place paintings", () => {
  it("shows the starting world's paintings in each light", () => {
    expect(paintings(createWorld())).toEqual({
      ...mounted(before.day),
      "behind-station": "./assets/ratiradio/behind-station-staff-open.webp",
      "elysium-void-008": "./assets/elysium/void-008.webp",
      "elysium-void-013": "./assets/elysium/void-013.webp",
      "elysium-void-019": "./assets/elysium/void-019.webp",
      "elysium-void-021": "./assets/elysium/void-021.webp",
      "greek-fates-terrace": "./assets/greek-drama/fates-terrace-day.webp",
      "greek-wine-press": "./assets/greek-drama/wine-press-day.webp",
      "greek-olive-press": "./assets/greek-drama/olive-press-day.webp",
      "greek-attic-farm":
        "./assets/greek-drama/repertoire-greek-attic-farm-open-day.webp",
      "greek-eleusis-lower-precinct":
        "./assets/greek-drama/underworld-door-closed-day.webp",
      "greek-north-gate":
        "./assets/greek-drama/repertoire-greek-north-gate-closed-day.webp",
      "greek-road-athens-piraeus":
        "./assets/greek-drama/repertoire-greek-road-athens-piraeus-closed-day.webp",
      "greek-road-athens-eleusis":
        "./assets/greek-drama/sacred-way-dipylon.webp",
      "greek-road-cithaeron-eleusis": "./assets/greek-drama/attic-road.webp",
      "greek-road-saronic":
        "./assets/greek-drama/repertoire-greek-road-saronic.webp",
      "greek-polynices-hollow":
        "./assets/greek-drama/polynices-hollow-fallen-day.webp",
    });
    expect(paintings(night(createWorld()))).toEqual({
      ...mounted(before.night),
      "greek-tauris": "./assets/greek-drama/tauris-shore-night.webp",
      "greek-sicily": "./assets/greek-drama/repertoire-greek-sicily-night.webp",
      "behind-station": "./assets/ratiradio/behind-station-staff-open.webp",
      "elysium-void-008": "./assets/elysium/void-008.webp",
      "elysium-void-013": "./assets/elysium/void-013.webp",
      "elysium-void-019": "./assets/elysium/void-019.webp",
      "elysium-void-021": "./assets/elysium/void-021.webp",
      "greek-fates-terrace": "./assets/greek-drama/fates-terrace-night.webp",
      "greek-argolid-road": "./assets/greek-drama/repertoire-greek-argolid-road-night.webp",
      "greek-city-road-fork": "./assets/greek-drama/repertoire-greek-city-road-fork-night.webp",
      "greek-cithaeron": "./assets/greek-drama/bacchae-cithaeron-night.webp",
      "greek-oeta": "./assets/greek-drama/repertoire-greek-oeta-night.webp",
      "greek-road-sacred-way": "./assets/greek-drama/repertoire-greek-road-sacred-way-night.webp",
      "greek-road-royal": "./assets/greek-drama/repertoire-greek-road-royal-night.webp",
      "greek-road-scythia": "./assets/greek-drama/repertoire-greek-road-scythia-night.webp",
      "greek-wine-press": "./assets/greek-drama/wine-press-night.webp",
      "greek-olive-press": "./assets/greek-drama/olive-press-night.webp",
      "greek-attic-farm":
        "./assets/greek-drama/repertoire-greek-attic-farm-open-night.webp",
      "greek-eleusis-lower-precinct":
        "./assets/greek-drama/underworld-door-closed-night.webp",
      "greek-north-gate":
        "./assets/greek-drama/repertoire-greek-north-gate-closed-night.webp",
      "greek-road-athens-piraeus":
        "./assets/greek-drama/repertoire-greek-road-athens-piraeus-closed-night.webp",
      "greek-argos-sanctuary":
        "./assets/greek-drama/suppliants-argive-shore-night.webp",
      "greek-seven-gates":
        "./assets/greek-drama/repertoire-greek-seven-gates-night.webp",
      "greek-road-athens-eleusis":
        "./assets/greek-drama/sacred-way-dipylon-night.webp",
      "greek-road-cithaeron-eleusis": "./assets/greek-drama/attic-road-night.webp",
      "greek-road-saronic":
        "./assets/greek-drama/repertoire-greek-road-saronic-night.webp",
      "greek-polynices-hollow":
        "./assets/greek-drama/polynices-hollow-fallen-night.webp",
      "willows-landing": "./assets/willows/landing-night.webp",
      "willows-thicket": "./assets/willows/thicket-night.webp",
      "willows-bank": "./assets/willows/bank-night.webp",
    });
  });


  it("shows each Willows sign's painting in its own light", () => {
    const world = createWorld();
    const flags = world.packs.willows.flags;
    const art = (name) => `./assets/willows/${name}.webp`;
    const at = (w) =>
      ["willows-camp", "willows-thicket", "willows-bank"].map((id) =>
        backdrop(id, w),
      );
    flags["willows-hollows-seen"] = true;
    flags["willows-humming-heard"] = true;
    expect(at(world)).toEqual([
      before.day["willows-camp"],
      art("thicket-hollows"),
      art("bank-humming"),
    ]);
    expect(at(night(world))).toEqual([
      art("camp-lit-night"),
      art("thicket-night"),
      art("bank-night"),
    ]);
    flags["willows-willows-nearer"] = true;
    flags["willows-shapes-seen"] = true;
    flags["willows-mark-seen"] = true;
    expect(at(night(world))).toEqual([
      art("camp-closer"),
      art("thicket-bronze"),
      art("bank-drowned"),
    ]);
    expect(backdrop("willows-bank", world)).toBe(art("bank-roots"));
    flags["willows-patterings-heard"] = true;
    expect(backdrop("willows-camp", night(world))).toBe(
      art("camp-tent-pressure"),
    );
  });
});
