import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  backdrop,
  currentScene,
  locationVariant,
  placeCardArt,
  travelCard,
} from "../v2/card-game/scene.mjs";
import { locationDaylight, DAYLIGHT_TURNS } from "../v2/card-game/daylight.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { summonTransport } from "../v2/card-game/pack-transport.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";

const greek = packDefinition("greek-drama");
const thebes = [
  "greek-harbor",
  "greek-courtyard",
  "greek-well",
  "greek-palace",
  "greek-gate",
  "greek-battlefield",
  "greek-sanctuary",
  "greek-road-thebes",
];
const night = (world, place) => backdrop(place, world).endsWith("-night.webp");
const atticRoads = [
  "greek-road-athens-harbor",
  "greek-road-athens-piraeus",
  "greek-road-athens-colonus",
  "greek-road-athens-marathon",
  "greek-road-piraeus-eleusis",
  "greek-road-colonus-eleusis",
  "greek-road-colonus-marathon",
];
function wait(world) {
  const result = play(
    world,
    legalActions(world).find((action) => action.kind === "wait"),
  );
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

describe("day and night in Greece", () => {
  it("changes the authored Greek night paintings on the saved world clock", () => {
    let world = createWorld({ packScopes: { "greek-drama": "full" } });
    world.actors.vale.place = "greek-courtyard";
    // These places have day and night paintings, including borrowed ones at new ports.
    const places = [
      "greek-harbor",
      "greek-courtyard",
      "greek-well",
      "greek-gate",
      "greek-battlefield",
      "greek-palace",
      "greek-sanctuary",
      "greek-fates-terrace",
      "greek-argolid-road",
      "greek-city-road-fork",
      "greek-cithaeron",
      "greek-oeta",
      "greek-road-sacred-way",
      "greek-road-royal",
      "greek-road-saronic",
      "greek-road-scythia",
      "greek-road-cithaeron-eleusis",
      "greek-tauris",
      "greek-sicily",
      "greek-ship",
      "greek-scylla",
      "greek-athens",
      "greek-piraeus",
      "greek-pagasae",
      "greek-colonus",
      "greek-eleusis",
      "greek-road-thebes",
      "greek-road-athens-piraeus",
      "greek-road-athens-eleusis",
      "greek-road-oeta-pass",
      "greek-road-troezen-coast",
      "greek-road-isthmian-grove",
      "greek-polynices-hollow",
      "greek-greek-camp",
      "greek-ajax-landing",
      "greek-ajax-household",
      "greek-ajax-grave",
      "greek-troy-beach",
      "greek-argos-palace",
      "greek-argos-tomb",
      "greek-mycenae-palace",
      "greek-argive-farm",
      "greek-marathon",
      "greek-aulis",
      "greek-troy",
      "greek-trojan-camp",
      "greek-lemnos",
      "greek-thrace",
    ];
    const day = new Map(places.map((place) => [place, backdrop(place, world)]));
    for (const place of places)
      expect(locationDaylight(world, place)?.phase, place).toBe("day");
    world.turn = world.revision = DAYLIGHT_TURNS - 1;
    world = wait(world);
    const restored = decodeSave(encodeSave(world));
    for (const place of places) {
      expect(locationDaylight(world, place)?.phase, place).toBe("night");
      expect(night(world, place), place).toBe(true);
      expect(backdrop(place, world), place).not.toBe(day.get(place));
      expect(backdrop(place, restored), place).toBe(backdrop(place, world));
    }
    world.turn = world.revision = DAYLIGHT_TURNS * 2 - 1;
    world = wait(world);
    for (const place of places) {
      expect(locationDaylight(world, place)?.phase, place).toBe("day");
      expect(backdrop(place, world), place).toBe(day.get(place));
    }
  });

  it.each([
    ["greek-athens", "athens-grand-agora", "in the Athenian Agora"],
    ["greek-colonus", "open-door-colonus", "in Colonus Grove"],
    ["greek-eleusis", "open-door-eleusis", "at the Eleusinian Sanctuary"],
    ["greek-road-athens-eleusis", "sacred-way-dipylon", "on the Sacred Way"],
    ["greek-marathon", "open-door-marathon", "at Marathon Altar"],
    ["greek-ship", "ship-deck", "aboard the Charybdis"],
    ["greek-pagasae", "repertoire-greek-pagasae", "at Pagasae Anchorage"],
    [
      "greek-road-athens-marathon",
      "repertoire-greek-road-athens-marathon",
      "on the Attic roads",
    ],
    ["greek-scylla", "scylla-deck", "aboard the Scylla"],
  ])(
    "gives %s its own night painting and place facts",
    (place, file, where) => {
      const world = createWorld({ packScopes: { "greek-drama": "full" } });
      world.actors.vale.place = place;
      expect(backdrop(place, world)).toBe(`./assets/greek-drama/${file}.webp`);
      world.turn = world.revision = DAYLIGHT_TURNS;
      const scene = currentScene(world);
      expect(scene.background).toBe(`./assets/greek-drama/${file}-night.webp`);
      expect(scene.daylight.description).toBe(`It is night ${where}.`);
      expect(locationVariant(world, place)).toMatch(/:night$/);
      expect(
        narrativeContext(world).entities.find((entity) => entity.id === place)
          .facts,
      ).toContain(`It is night ${where}.`);
    },
  );

  it.each([
    [false, "day", "underworld-door-closed-day"],
    [false, "night", "underworld-door-closed-night"],
    [true, "day", "repertoire-greek-eleusis-lower-precinct"],
    [true, "night", "repertoire-greek-eleusis-lower-precinct-night"],
  ])("keeps the Lower Precinct door open=%s in %s light across its card, scene and save", (open, phase, file) => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    const place = "greek-eleusis-lower-precinct", art = `./assets/greek-drama/${file}.webp`;
    world.turn = world.revision = phase === "night" ? DAYLIGHT_TURNS : 0;
    if (open) world.opened = { ...world.opened, "greek-road-descent": ["vale"] };
    expect(world.items["greek-doom-card"].holder).toBe("greek-tiresias");
    world.actors.vale.place = "greek-eleusis";
    expect(placeCardArt(world, place)).toBe(art);
    world.actors.vale.place = place;
    expect(backdrop(place, world)).toBe(art);
    expect(currentScene(world).background).toBe(art);
    expect(currentScene(decodeSave(encodeSave(world))).background).toBe(art);
    expect(locationVariant(world, place).endsWith(":night")).toBe(phase === "night");
    expect(locationDaylight(world, place).description).toBe(`It is ${phase} at Lower Precinct.`);
    expect(narrativeContext(world).entities.find((entity) => entity.id === place).facts)
      .toContain(`It is ${phase} at Lower Precinct.`);
  });

  it("keeps Scylla’s own deck paintings while she is at sea", () => {
    const world = createWorld();
    world.transports["greek-scylla"].phase = "sea";
    expect(backdrop("greek-scylla", world)).toBe(
      "./assets/greek-drama/scylla-deck.webp",
    );
    world.turn = DAYLIGHT_TURNS;
    expect(backdrop("greek-scylla", world)).toBe(
      "./assets/greek-drama/scylla-deck-night.webp",
    );
  });

  it.each(atticRoads)(
    "keeps both approach cards and the scene for %s in the same light",
    (road) => {
      const world = createWorld({ packScopes: { "greek-drama": "full" } });
      for (const turn of [0, DAYLIGHT_TURNS, DAYLIGHT_TURNS * 2]) {
        world.turn = world.revision = turn;
        const phase = turn === DAYLIGHT_TURNS ? "night" : "day";
        const suffix = phase === "night" ? "-night" : "";
        const file = [
          "greek-road-athens-marathon",
          "greek-road-athens-piraeus",
        ].includes(road)
          ? `repertoire-${road}`
          : "attic-road";
        const painting = road === "greek-road-athens-piraeus"
          ? `./assets/greek-drama/${file}-closed-${phase}.webp`
          : `./assets/greek-drama/${file}${suffix}.webp`;
        for (const from of greek.places[road].road) {
          world.actors.vale.place = from;
          expect(travelCard(world, road).art).toBe(painting);
        }
        world.actors.vale.place = road;
        const scene = currentScene(world);
        expect(scene.background).toBe(painting);
        expect(scene.daylight.description).toBe(
          `It is ${phase} on the Attic roads.`,
        );
      }
    },
  );

  it("keeps the Sacred Way scene and both approach cards in the saved light", () => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    const road = "greek-road-athens-eleusis";
    for (const turn of [0, DAYLIGHT_TURNS, DAYLIGHT_TURNS * 2]) {
      world.turn = world.revision = turn;
      const suffix = turn === DAYLIGHT_TURNS ? "-night" : "";
      const painting = `./assets/greek-drama/sacred-way-dipylon${suffix}.webp`;
      for (const from of greek.places[road].road) {
        world.actors.vale.place = from;
        expect(travelCard(world, road).art).toBe(painting);
      }
      world.actors.vale.place = road;
      expect(currentScene(world).background).toBe(painting);
      expect(currentScene(decodeSave(encodeSave(world))).background).toBe(
        painting,
      );
    }
  });

  it("changes the Theban places and road on the same accepted turn and restores them from a save", () => {
    let world = createWorld();
    world.actors.vale.place = "greek-courtyard";
    world.turn = world.revision = DAYLIGHT_TURNS - 1;
    for (const place of thebes) {
      expect(locationDaylight(world, place).phase).toBe("day");
      expect(night(world, place)).toBe(false);
    }
    world = wait(world);
    for (const place of thebes) {
      expect(locationDaylight(world, place).phase).toBe("night");
      expect(night(world, place)).toBe(true);
      expect(backdrop(place, decodeSave(encodeSave(world)))).toBe(
        backdrop(place, world),
      );
    }
    expect(currentScene(world).daylight.phase).toBe("night");
    expect(locationVariant(world, "greek-courtyard")).toBe(
      "base:rain-court:night",
    );
    const context = narrativeContext(world);
    expect(
      context.entities.find((entity) => entity.id === "greek-courtyard").facts,
    ).toContain("It is night in Thebes.");
    world.turn = world.revision = DAYLIGHT_TURNS * 2 - 1;
    world = wait(world);
    for (const place of thebes) expect(night(world, place)).toBe(false);
  });

  it.each([
    [
      "greek-harbor",
      "harbor-open-berth",
      "harbor-ship-at-berth",
      "harbor-ship-at-berth",
    ],
    [
      "greek-piraeus",
      "piraeus-open-berth",
      "open-door-piraeus",
      "piraeus-ship-at-berth",
    ],
  ])(
    "keeps %s tied to the saved ship dock in day and night",
    (place, open, docked, nightDocked) => {
      const world = createWorld({ packScopes: { "greek-drama": "full" } });
      world.crossings["pond-greek-harbor"].discovered = true;
      for (const turn of [0, DAYLIGHT_TURNS, DAYLIGHT_TURNS * 2]) {
        world.turn = world.revision = turn;
        const suffix = turn === DAYLIGHT_TURNS ? "-night" : "";
        summonTransport(world, "greek-ship", place);
        expect(backdrop(place, world)).toBe(
          `./assets/greek-drama/${suffix ? nightDocked : docked}${suffix}.webp`,
        );
        expect(backdrop(place, decodeSave(encodeSave(world)))).toBe(
          backdrop(place, world),
        );
        summonTransport(world, "greek-ship", "pond");
        expect(backdrop(place, world)).toBe(
          `./assets/greek-drama/${open}${suffix}.webp`,
        );
        expect(backdrop(place, decodeSave(encodeSave(world)))).toBe(
          backdrop(place, world),
        );
      }
    },
  );

  it("gives the unguarded Argive sanctuary its own day and night paintings", () => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    const place = "greek-argos-sanctuary";
    expect(backdrop(place, world)).toBe(
      "./assets/greek-drama/suppliants-argive-shore-day.webp",
    );
    world.turn = world.revision = DAYLIGHT_TURNS;
    expect(locationDaylight(world, place)?.phase).toBe("night");
    expect(backdrop(place, world)).toBe(
      "./assets/greek-drama/suppliants-argive-shore-night.webp",
    );
    expect(backdrop(place, decodeSave(encodeSave(world)))).toBe(
      backdrop(place, world),
    );
  });

  it.each([
    [
      "greek-greek-camp",
      "ajax-camp-day",
      "ajax-camp-night",
      "the Greek camp near Troy",
    ],
    [
      "greek-trojan-camp-lane",
      "repertoire-greek-trojan-camp-lane",
      "repertoire-greek-trojan-camp-lane-night",
      "Camp Lane",
    ],
    ...["greek-ajax-landing", "greek-ajax-household", "greek-ajax-grave"].map(
      (id) => [
        id,
        `repertoire-${id}`,
        `repertoire-${id}-night`,
        "the Greek camp near Troy",
      ],
    ),
  ])("gives %s its own day and night painting", (place, day, night, where) => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    expect(backdrop(place, world)).toBe(`./assets/greek-drama/${day}.webp`);
    world.turn = world.revision = DAYLIGHT_TURNS;
    expect(backdrop(place, world)).toBe(`./assets/greek-drama/${night}.webp`);
    expect(locationDaylight(world, place).description).toBe(
      `It is night at ${where}.`,
    );
  });

  it("shows the Sicilian berth when the Scylla docks there", () => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    world.crossings["pond-greek-harbor"].discovered = true;
    world.actors.vale.place = "greek-sicily";
    expect(currentScene(world).background).toBe(
      "./assets/greek-drama/repertoire-greek-sicily.webp",
    );
    summonTransport(world, "greek-scylla", "greek-sicily");
    expect(currentScene(world).background).toBe(
      "./assets/greek-drama/repertoire-greek-sicily-ship.webp",
    );
    expect(travelCard(world, "greek-scylla").art).toBe(
      "./assets/greek-drama/scylla-deck.webp",
    );
    world.turn = world.revision = DAYLIGHT_TURNS;
    expect(currentScene(world).background).toBe("./assets/greek-drama/sicily-ship-at-berth-night.webp");
    expect(travelCard(world, "greek-scylla").art).toBe("./assets/greek-drama/scylla-deck-night.webp");
    summonTransport(world, "greek-scylla", "greek-pagasae");
    expect(backdrop("greek-sicily", decodeSave(encodeSave(world)))).toBe("./assets/greek-drama/repertoire-greek-sicily-night.webp");
    world.turn = world.revision = DAYLIGHT_TURNS * 2;
    expect(currentScene(world).background).toBe("./assets/greek-drama/repertoire-greek-sicily.webp");
  });

  it("shows the road's night painting on both approach cards and in the scene", () => {
    const world = createWorld();
    world.turn = world.revision = DAYLIGHT_TURNS;
    for (const place of ["greek-harbor", "greek-courtyard"]) {
      world.actors.vale.place = place;
      expect(travelCard(world, "greek-road-thebes").art).toBe(
        "./assets/greek-drama/theban-harbor-road-night.webp",
      );
    }
    world.actors.vale.place = "greek-road-thebes";
    expect(currentScene(world).background).toBe(
      "./assets/greek-drama/theban-harbor-road-night.webp",
    );
    expect(currentScene(world).daylight.description).toBe(
      "It is night in Thebes.",
    );
    for (const phase of [0, DAYLIGHT_TURNS]) {
      world.turn = world.revision = phase;
      const art = `./assets/greek-drama/repertoire-greek-road-saronic${phase ? "-night" : ""}.webp`;
      for (const end of ["greek-piraeus", "greek-argolid-road"]) {
        world.actors.vale.place = end;
        expect(travelCard(world, "greek-road-saronic").art).toBe(art);
      }
      world.actors.vale.place = "greek-road-saronic";
      expect(currentScene(world).background).toBe(art);
      expect(backdrop("greek-argolid-road", world)).not.toBe(art);
    }
  });

  it("gives both Attic harbors the shared phase and their own place facts", () => {
    const world = createWorld({ packScopes: { "greek-drama": "full" } });
    world.turn = world.revision = DAYLIGHT_TURNS;
    for (const [place, name] of [
      ["greek-athens-harbor", "Athens Harbor"],
      ["greek-piraeus", "Piraeus Quays"],
    ]) {
      world.actors.vale.place = place;
      expect(locationDaylight(world, place).phase).toBe("night");
      expect(
        narrativeContext(world).entities.find((entity) => entity.id === place)
          .facts,
      ).toContain(`It is night at ${name}.`);
    }
  });
});

describe("Willows night paintings", () => {
  it("shows the ship at the landing only in dark mist at Black Pond or at sea, and the lit camp at night", () => {
    const at = (turn, dock = "pond", phase = "docked") => ({
      turn,
      transports: { "greek-ship": { dock, phase } },
    });
    const night = at(DAYLIGHT_TURNS);
    const day = at(0);
    // Night and sea mist at the ship's rail: turns 24-35, 72-83 and 120-131
    // of every 144, while the ship lies at Black Pond or sails (#1589).
    const darkMist = at(120);
    const mistyDay = at(48);
    expect(backdrop("willows-landing", day)).toBe(
      "./assets/willows/landing.webp",
    );
    // Turn 24 is now a misty night at sea; turn 36 is a rainy night.
    expect(backdrop("willows-landing", mistyDay)).toBe(
      "./assets/willows/landing.webp",
    );
    // Other nights show the landing's own night painting (#1622).
    for (const clock of [at(36), at(132), at(120, "greek-harbor")])
      expect(backdrop("willows-landing", clock)).toBe(
        "./assets/willows/landing-night.webp",
      );
    for (const clock of [darkMist, at(24), at(72), at(120, "pond", "sea")])
      expect(backdrop("willows-landing", clock)).toBe(
        "./assets/willows/landing-ship-night.webp",
      );
    expect(backdrop("willows-camp", night)).toBe(
      "./assets/willows/camp-lit-night.webp",
    );
    expect(locationDaylight(night, "willows-camp").description).toBe(
      "It is night on the Danube island.",
    );
    expect(locationDaylight(night, "willows-thicket").phase).toBe("night");
    expect(backdrop("willows-bank", night)).toBe("./assets/willows/bank.webp");
  });
});
