import { needsVoyage, sailTo } from "./helpers/voyage.mjs";
import { describe, expect, it } from "vitest";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  createWorld,
  encodeSave,
  exits,
  senses,
} from "../v2/card-game/world.mjs";
import {
  packDefinition,
  packMediaFiles,
  entityActive,
  packTalkChoice,
  packWaitChoice,
  hub,
  packDefinitions,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { conditionMet } from "../v2/card-game/pack-rules.mjs";
import { academyRooms } from "../v2/card-game/world/academy-layout.mjs";
import { learnLane, summonTransport } from "../v2/card-game/pack-transport.mjs";
import {
  backdrop,
  locationOverlay,
  travelCard,
} from "../v2/card-game/scene.mjs";
import { createServer } from "../v2/card-game/serve.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { settleGate } from "./helpers/world-life.mjs";
import { greekErrands } from "./helpers/greek-opening.mjs";
import { act as actOn, lifeIn, reload } from "./helpers/play.mjs";
// The errands are played with the cast standing still (still-cast, imported by
// the journey); this file's walks run with the world alive, so build, then restore.
const errandsDone = greekErrands().opened;
lifeIn(true);
const pack = packDefinition("greek-drama");
const openingPlaces = [
  "greek-harbor",
  "greek-courtyard",
  "greek-well",
  "greek-gate",
  "greek-battlefield",
  "greek-polynices-hollow",
  "greek-palace",
  "greek-sanctuary",
  "greek-road-thebes",
  "greek-ship",
];
const openDoorPlaces = [
  "greek-athens",
  "greek-piraeus",
  "greek-colonus",
  "greek-eleusis",
];
// Attica is simply there: the Cithaeron road leads from the battlefield to
// Eleusis and Colonus whether or not Polynices is buried, and the Sacred Way
// and the Long Walls are plain roads on to the Agora and Piraeus.
const ajaxPlaces = pack.sections.find(
  (section) => section.id === "greek-ajax",
).places;
const retired = (id) => pack.places[id]?.retired === true;
const gatedPlaces = [
  ...ajaxPlaces,
  "greek-acharnae-stall",
];
const beyondAjax = [
  "greek-troy",
  "greek-trojan-camp",
  "greek-road-royal",
  "greek-susa",
];
// The road reaches Pagasae on foot. Boarding and sailing the Scylla need a
// known lane, so the initial land walks stop at the anchorage.
const ferryPlaces = ["greek-aether-bank", "greek-aether", "greek-aether-asphodel", "greek-aether-reeds"];
const scyllaPlaces = [
  "greek-scylla",
  "greek-aulis",
  "greek-lemnos",
  "greek-thrace",
  "greek-egypt-tomb",
  "greek-troy-beach",
  "greek-tauris",
  "greek-sicily",
  "greek-road-scythia",
  "greek-scythian-crag",
];
// The Fates' Terrace opens to visitors only once Ismene becomes Tiresias and he is home.
const openRoads = pack.release.places.filter(
  (id) =>
    ![...openingPlaces, ...gatedPlaces, ...beyondAjax, ...scyllaPlaces, ...ferryPlaces, ...academyRooms, "greek-road-academy-passage", "greek-fates-terrace"].includes(
      id,
    ),
);
const act = (s, kind, fields = {}) => {
  if (kind === "move" && needsVoyage(s, "vale", fields.target))
    return sailTo(s, fields.target);
  return actOn(s, { kind, ...fields });
};
// Source-graph reachability is separate from the guard-occupancy contract.
const unwatched = (world) => {
  for (const id of gateGuardIds()) {
    world.actors[id].place = "greek-courtyard";
    world.packs["greek-drama"].met[id] = 0;
  }
  settleGate(world);
  return world;
};
const reachable = (world, doomCard = true) => {
  const s = unwatched(structuredClone(world));
  if (doomCard) s.items["greek-doom-card"].holder = "vale";
  const seen = new Set([pack.entry]);
  for (const id of seen)
    for (const to of exits(s, id, "vale"))
      if (to.startsWith("greek-")) seen.add(to);
  return [...seen].sort();
};
describe("the Theban release and its ship", () => {
  it("reaches the far bank and Aether only with the fare on the opening route", () => {
    let s = createWorld();
    const walkable = (s) => reachable(s).filter((id) => ferryPlaces.includes(id));
    expect(walkable(s)).toEqual([]);
    s.items["greek-jurors-pay"].holder = "vale";
    expect(walkable(s)).toEqual([]);
    s.actors.vale.place = "greek-underworld";
    const visited = [];
    for (const phase of ["pay-ferry", "enter-aether", "descend", "descend"]) {
      s = act(s, "expedition", { phase });
      visited.push(s.actors.vale.place);
    }
    expect(visited.sort()).toEqual([...ferryPlaces].sort());
  });
  it("opens the shore roads and ship while the Hollow waits for its shade", () => {
    const s = createWorld();
    expect(s.packs[pack.id].scope).toBe("opening");
    expect(reachable(s)).toEqual(
      [
        ...openingPlaces.filter(
          (id) => !["greek-ship", "greek-polynices-hollow"].includes(id),
        ),
        ...openRoads,
      ].sort(),
    );
    s.crossings["pond-greek-harbor"].discovered = true;
    expect(reachable(s)).toEqual(
      [
        ...openingPlaces.filter((id) => id !== "greek-polynices-hollow"),
        ...openRoads,
      ].sort(),
    );
    expect(pack.release.places.filter(retired)).toEqual([]);
    for (const id of gatedPlaces) expect(entityActive(s, id), id).toBe(false);
    expect(pack.release.places).toEqual(
      expect.arrayContaining([...beyondAjax, ...scyllaPlaces]),
    );
    expect(reachable(s)).toEqual(
      expect.arrayContaining([
        "greek-cadmea-street",
        "greek-seven-gates",
        "greek-delphi",
        "greek-pagasae",
        "greek-acharnae",
        "greek-areopagus",
        "greek-underworld",
      ]),
    );
    expect(reachable(s, false)).not.toContain("greek-underworld");
    expect(entityActive(s, "greek-athens")).toBe(true);
    expect(entityActive(s, "greek-eleusis")).toBe(true);
    expect(entityActive(s, "greek-rhapsode")).toBe(true);
    expect(s.actors["greek-rhapsode"].place).toBe("greek-harbor");
  });
  it("opens the next countryside after Bury and keeps it through reload", () => {
    const journey = funeralJourney();
    let s = unwatched(structuredClone(journey.buried));
    expect(
      reachable(journey.veiled).filter((id) => id !== "greek-ship"),
    ).toEqual(
      [
        ...openingPlaces.filter((id) => id !== "greek-ship"),
        ...openRoads,
      ].sort(),
    );
    // The Cithaeron road, the Sacred Way and the Long Walls are plain roads.
    expect(reachable(s)).toContain("greek-eleusis");
    expect(reachable(s)).not.toContain("greek-road-coast");
    // Patroclus rides the ship once Polynices is buried and steps ashore when it
    // docks; an occupied ship cannot be called, so he is already on the quay.
    s.actors["greek-patroclus"].place = "greek-harbor";
    stowProvisions(s, "greek-ship");
    summonTransport(s, "greek-ship", "greek-harbor");
    const sailed = [...openingPlaces, ...openRoads].sort();
    expect(reachable(s)).toEqual(sailed);
    s = reload(s);
    expect(reachable(s)).toEqual(sailed);
    for (const start of openDoorPlaces) {
      const trip = structuredClone(s);
      trip.transports["greek-ship"].dock = "greek-piraeus";
      // Vale sailed in, so she knows the lane home from Piraeus.
      learnLane(trip, "vale", "greek-harbor", "greek-piraeus");
      // The Long Walls and the Sacred Way lead home from the city.
      const seen = new Set([start]);
      for (const id of seen)
        for (const to of exits(trip, id, "vale"))
          if (pack.release.places.includes(to)) seen.add(to);
      expect(seen.has(pack.entry), start).toBe(true);
    }
  });
  it("withholds empty inquiries and later branch menus without deleting source works", () => {
    const s = createWorld();
    for (const place of pack.release.places) {
      s.actors.vale.place = place;
      const ids = [
        packWaitChoice(s, "vale"),
        ...Object.keys(s.actors)
          .filter((id) => id !== "vale" && s.actors[id].place === place)
          .map((target) => packTalkChoice(s, { actor: "vale", target })),
      ].flatMap((c) => c?.choiceId ?? []);
      const picksBranch = (id) =>
        pack.choices.find((c) => c.id === id).effects.some((e) => e.kind === "choose");
      expect(
        ids.some(
          (id) =>
            id.startsWith("greek-inquire-") ||
            (id.startsWith("greek-helen-") && picksBranch(id)),
        ),
      ).toBe(false);
    }
    expect(pack.works).toHaveLength(44);
    expect(pack.works.every((work) => work.status !== "situated-hook")).toBe(
      true,
    );
    expect(
      Object.keys(pack.places).some((id) =>
        /^greek-(stage|festival)-/u.test(id),
      ),
    ).toBe(false);
  });
  it("preserves opening scope through reloads", () => {
    let s = createWorld();
    s.crossings["pond-greek-harbor"].discovered = true;
    for (let i = 0; i < 3; i++) s = reload(s);
    expect(reachable(s)).toEqual(
      [
        ...openingPlaces.filter((id) => id !== "greek-polynices-hollow"),
        ...openRoads,
      ].sort(),
    );
  });
  it("keeps a route from the opening mainland back to the pond after the signal", () => {
    // This BFS checks source roads with guards away, not a permanent latch
    // gained by completing the errands.
    const s = unwatched(structuredClone(errandsDone));
    for (const start of [...openingPlaces, ...openRoads].filter(
      (id) => id !== "greek-ship",
    )) {
      const seen = new Set([start]);
      for (const id of seen)
        for (const to of exits(s, id, "vale"))
          if (pack.release.places.includes(to)) seen.add(to);
      expect(seen.has(pack.entry)).toBe(true);
    }
    expect(exits(s, pack.entry, "vale")).toContain("greek-ship");
    s.actors.vale.place = pack.entry;
    const aboard = act(s, "move", { target: "greek-ship" });
    expect(exits(aboard, "greek-ship", "vale").sort()).toEqual(["greek-harbor", "pond"]);
  });
  it("rejects unknown release modes and changes to withheld residents", () => {
    const s = createWorld();
    s.packs[pack.id].scope = "everything";
    expect(() => encodeSave(s)).toThrow();
    const changed = createWorld();
    expect(entityActive(changed, "greek-temple-attendant")).toBe(true);
    expect(entityActive(changed, "greek-ferryman")).toBe(false);
    changed.actors["greek-ferryman"].place = "greek-harbor";
    expect(() => encodeSave(changed)).toThrow();
  });
  it("keeps eight opening paintings and adds four Attic paintings", () => {
    const openingImages = openingPlaces
      .filter((id) => id !== "greek-ship" && id !== "greek-road-thebes")
      .map(backdrop);
    const sectionImages = openDoorPlaces.map(backdrop);
    expect(new Set(openingImages).size).toBe(8);
    expect(new Set(sectionImages).size).toBe(4);
    expect(
      sectionImages.every((image) =>
        /\/(open-door-|athens-grand-agora|piraeus-open-berth)/.test(image),
      ),
    ).toBe(true);
    const images = [...openingImages, ...sectionImages];
    expect(new Set(images).size).toBe(12);
    expect(images.every((p) => p.endsWith(".webp"))).toBe(true);
    for (const image of images) {
      const bytes = readFileSync(
        new URL(`../v2/card-game/${image}`, import.meta.url),
      );
      expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
    }
  });
  it("retains the empty pond and hides ship art until actual arrival", () => {
    const s = createWorld();
    s.actors.vale.place = "pond";
    expect(backdrop("pond")).toBe("./assets/pond.png");
    expect(locationOverlay(s, "pond")).toBeNull();
    expect(travelCard(s, pack.entry)).toBeNull();
  });
  it("checks every committed art checksum", () => {
    const assets = [
      "scenery-provenance.json",
      "open-door-art.json",
      "ports-roads-art.json",
      "harbor-road-night-provenance.json",
    ].flatMap(
      (file) =>
        JSON.parse(
          readFileSync(
            new URL(
              `../v2/card-game/assets/greek-drama/${file}`,
              import.meta.url,
            ),
            "utf8",
          ),
        ).assets,
    );
    for (const image of openDoorPlaces.map(backdrop)) {
      expect(packMediaFiles).toContain(image.replace(/^\.\//, ""));
      expect(assets.some((asset) => image.endsWith(`/${asset.file}`))).toBe(
        true,
      );
    }
    for (const image of assets) {
      const bytes = readFileSync(
        new URL(
          `../v2/card-game/assets/greek-drama/${image.file}`,
          import.meta.url,
        ),
      );
      expect(createHash("sha256").update(bytes).digest("hex"), image.file).toBe(
        image.sha256,
      );
    }
  });
  it("serves all mounted media formats correctly", async () => {
    const server = createServer();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      for (const path of packMediaFiles) {
        const response = await fetch(
          `http://127.0.0.1:${server.address().port}/${path}`,
        );
        expect(response.status, path).toBe(200);
        const type = path.endsWith(".svg")
          ? "image/svg+xml"
          : path.endsWith(".webp")
            ? "image/webp"
            : "image/png";
        expect(response.headers.get("content-type")).toContain(type);
        await response.arrayBuffer();
      }
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
  it("evaluates light with arbitrary referenced entities", () => {
    const s = {
      items: { candle: { lit: true, fuel: 2, holder: "wanderer" } },
      actors: { wanderer: { place: "shore" } },
      packs: {},
      turn: 0,
    };
    expect(
      conditionMet(s, { kind: "light", item: "candle", at: ["shore"] }, senses),
    ).toBe(true);
    expect(
      conditionMet(
        s,
        {
          kind: "not",
          condition: { kind: "light", item: "candle", at: ["cave"] },
        },
        senses,
      ),
    ).toBe(true);
    s.items.wrap = { holder: "candle" };
    expect(
      conditionMet(
        s,
        { kind: "light", item: "candle", at: ["shore"], uncovered: true },
        senses,
      ),
    ).toBe(false);
    expect(
      conditionMet(s, { kind: "light", item: "candle", at: ["shore"] }, senses),
    ).toBe(true);
  });
  it.each([
    (p) => (p.routes = {}),
    (p) => (p.choices[0].effects = null),
    (p) => (p.avatars["greek-antigone"] = null),
    (p) => (p.continuity.groups = [{ key: "bad", options: null }]),
    (p) => (p.release.places = null),
  ])("rejects malformed author data", (mutate) => {
    const bad = structuredClone(pack);
    mutate(bad);
    expect(
      packProblems(
        bad,
        hub,
        packDefinitions.flatMap((p) => Object.keys(p.places)),
      ).length,
    ).toBeGreaterThan(0);
  });
});
