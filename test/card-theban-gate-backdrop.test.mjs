import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS, locationDaylight } from "../v2/card-game/daylight.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import {
  hub,
  packDefinitions,
  packPlaces,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { greekErrands } from "./helpers/greek-opening.mjs";

// The Theban City Gate shows its closed painting while the Gate Guard guards
// it, and its open painting when the guard leaves.
// Night keeps the matching closed or open night painting.
const art = (file) => `./assets/greek-drama/${file}.webp`;
const gate = (s) => backdrop("greek-gate", s);
const night = (s) => ({ ...s, turn: DAYLIGHT_TURNS });

describe("the Theban City Gate backdrop", () => {
  it("follows the guard leaving and returning with the writ", () => {
    const s = greekErrands().decree;
    expect(s.items["greek-creon-writ"].holder).toBe("greek-creon");
    s.turn = 0;
    expect(gate(s)).toBe(art("city-gate-closed-day"));
    expect(gate(night(s))).toBe(art("city-gate-closed-night"));
    // Vale carrying the writ to the gate is not enough.
    s.packs["greek-drama"].receipts["greek-creon-grants-writ"] = 0;
    s.guardLoans = { "greek-creon-writ": "vale" };
    s.items["greek-creon-writ"].holder = "vale";
    s.actors.vale.place = "greek-gate";
    expect(gate(s)).toBe(art("city-gate-closed-day"));
    // Holding the Writ leaves the gate closed until he walks away.
    s.items["greek-creon-writ"].holder = "greek-guard";
    expect(s.actors["greek-guard"].place).toBe("greek-gate");
    expect(gate(s)).toBe(art("city-gate-closed-day"));
    s.actors["greek-guard"].place = "greek-courtyard";
    expect(gate(s)).toBe(art("city-gate-day"));
    expect(gate(night(s))).toBe(art("city-gate-night"));
    // His return closes the road.
    s.actors["greek-guard"].place = "greek-gate";
    expect(gate(s)).toBe(art("city-gate-closed-day"));
    expect(gate(night(s))).toBe(art("city-gate-closed-night"));
  });

  it("validates state backdrops like poses", () => {
    const mounted = packDefinitions.flatMap((p) => Object.keys(p.places));
    const avatars = packDefinitions.flatMap((p) => Object.keys(p.avatars || {}));
    const pack = structuredClone(
      packDefinitions.find((p) => p.id === "greek-drama"),
    );
    expect(packProblems(pack, hub, mounted, Object.keys(packThings), [], avatars)).toEqual([]);
    pack.places["greek-gate"].backdrops[0].requires = [
      {
        kind: "any",
        conditions: [
          { kind: "weather", place: "greek-ship", condition: "mist" },
          { kind: "ship_at", transport: "greek-ship", dock: "@sea" },
        ],
      },
    ];
    expect(packProblems(pack, hub, mounted, Object.keys(packThings), [], avatars)).toEqual([]);
    pack.places["greek-gate"].backdrops = [{ backdrop: "elsewhere.webp" }];
    expect(packProblems(pack, hub, mounted, Object.keys(packThings), [], avatars).join(" ")).toMatch(
      /greek-gate backdrops need/,
    );
  });

  it("keeps an explicit night sign instead of replacing it with ordinary night", () => {
    const place = packPlaces["willows-camp"];
    const previous = place.backdrops;
    try {
      place.backdrops = [
        {
          backdrop: "assets/willows/camp-lit-night-uncanny.webp",
          requires: [{ kind: "daylight", phase: "night" }],
        },
      ];
      const s = greekErrands().decree;
      expect(backdrop("willows-camp", night(s))).toBe(
        "./assets/willows/camp-lit-night-uncanny.webp",
      );
      expect(backdrop("willows-camp", { ...s, turn: 0 })).toBe(
        "./assets/willows/camp.webp",
      );
    } finally {
      if (previous === undefined) delete place.backdrops;
      else place.backdrops = previous;
    }
  });

  it("recognizes authored lighting while an item condition hides a night painting", () => {
    const place = packPlaces["willows-thicket"];
    const previous = place.backdrops;
    try {
      place.backdrops = [
        {
          backdrop: "assets/willows/thicket-night.webp",
          requires: [
            { kind: "any", conditions: [{ kind: "daylight", phase: "night" }] },
            { kind: "item_at", item: "willows-rope", place: "willows-thicket" },
          ],
        },
      ];
      const s = night(greekErrands().decree);
      expect(locationDaylight(s, "willows-thicket")).toMatchObject({
        phase: "night",
        description: "It is night at Willow Thicket.",
      });
      expect(backdrop("willows-thicket", s)).toBe(
        "./assets/willows/thicket.webp",
      );
      s.items["willows-rope"].holder = "willows-thicket";
      expect(backdrop("willows-thicket", s)).toBe(
        "./assets/willows/thicket-night.webp",
      );
      expect(locationDaylight({ ...s, turn: 0 }, "willows-thicket").phase).toBe(
        "day",
      );
    } finally {
      if (previous === undefined) delete place.backdrops;
      else place.backdrops = previous;
    }
  });
});
