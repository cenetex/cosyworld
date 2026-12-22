// The owner's map rule. Inside a town, places link directly. Between towns
// there is one road, and every walkable road has its own painting; or a sea
// lane. The towns below are declared from the map, so a new direct link
// between two towns fails here instead of quietly merging them.
import { describe, expect, it } from "vitest";
import forest from "../v2/card-game/forest.json" with { type: "json" };
import {
  crossings,
  localRoadEnds,
  packDefinitions,
  packPlaces,
  transports,
} from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { visitors } from "../v2/card-game/human-cast.mjs";
import { guardedExits } from "../v2/card-game/resident-guard.mjs";
import { exits } from "../v2/card-game/world.mjs";
import { ACADEMY, academyRooms } from "../v2/card-game/world/academy-layout.mjs";

const TOWNS = {
  ratiradio: ["ratiradio-staff-kitchen", "ratiradio-dispatch-window", "ratiradio-listening-room", "ratiradio-broadcast-booth"].filter((id) => packPlaces[id]),
  "solar-temple": [
    "solar-sun-gate",
    "solar-ledger-arcade",
    "solar-practice-court",
    "solar-cloud-landing",
    "solar-bell-court",
  ],
  "wine-dark-harbor": ["greek-harbor"],
  argos: [
    "greek-argolid-road",
    "greek-argos-sanctuary",
    "greek-argos-tomb",
    "greek-argos-palace",
  ],
  mycenae: [
    "greek-mycenae-palace",
    "greek-argive-jury",
    "greek-argive-farm",
  ],
  corinth: ["greek-corinth", "greek-troezen"],
  thebes: [
    "greek-courtyard",
    "greek-well",
    "greek-gate",
    "greek-palace",
    "greek-sanctuary",
  ],
  "theban-field": ["greek-battlefield", "greek-polynices-hollow"],
  "fates-terrace": ["greek-fates-terrace"],
  "house-of-heracles": ["greek-heracles-altar"],
  cadmea: [
    "greek-cithaeron-shrine",
    "greek-seven-gates",
    "greek-cadmea-street",
    "greek-oedipus-court",
    "greek-jocasta-rooms",
  ],
  // Athens is split into districts. Lanes and roads join them.
  academy: [ACADEMY, ...academyRooms.slice(0, 3)],
  "academy-workshop": academyRooms.slice(3),
  "attic-farms": [
    "greek-attic-farm",
    "greek-colonus",
    "greek-wine-press",
    "greek-olive-press",
  ],
  acharnae: [
    "greek-acharnae",
    "greek-bird-wilderness",
    "greek-acharnae-stall",
    "greek-divine-heights",
  ],
  eleusis: ["greek-eleusis", "greek-eleusis-lower-precinct"],
  underworld: [
    "greek-underworld",
    "greek-aether-bank",
    "greek-aether",
    "greek-aether-asphodel",
    "greek-aether-reeds",
  ],
  "athens-agora": [
    "greek-athens",
    "greek-acropolis",
    "greek-festival",
    "greek-areopagus",
  ],
  "athens-avenue": [
    "greek-civic-avenue",
    "greek-city-road-fork",
    "greek-north-gate",
  ],
  "athens-assembly": [
    "greek-assembly",
    "greek-demos-house",
    "greek-thinkery",
    "greek-jury-house",
  ],
  "athens-harbour": ["greek-piraeus"],
  marathon: ["greek-marathon"],
  delphi: ["greek-delphi", "greek-ion-court"],
  trachis: ["greek-trachis", "greek-pherae", "greek-thetis", "greek-pagasae"],
  troy: [
    "greek-troy",
    "greek-greek-camp",
    "greek-trojan-camp",
    "greek-ajax-landing",
  ],
  "troy-lane": [
    "greek-trojan-camp-lane",
    "greek-ajax-household",
    "greek-ajax-grave",
  ],
  lemnos: ["greek-lemnos"],
  thrace: ["greek-thrace"],
  tauris: ["greek-tauris"],
  sicily: ["greek-sicily"],
  aulis: ["greek-aulis"],
  egypt: ["greek-egypt-tomb"],
  "helen-homecoming": ["greek-troy-beach"],
  susa: ["greek-susa"],
  "scythian-crag": ["greek-scythian-crag"],
  "hoppy-cat-archive": [
    "hoppycat-signal-jetty",
    "hoppycat-halfway-tea-garden",
    "hoppycat-prism-foundry",
    "hoppycat-meraki-atelier",
    "hoppycat-goldfish-tank",
    "hoppycat-settled-light-theatre",
  ],
  willows: ["willows-landing", "willows-camp", "willows-thicket", "willows-bank"],
  "lonely-forest": [
    "forest-cottage",
    "forest-garden",
    "forest-oak",
    "forest-trail",
  ],
  elysium: Object.keys(packPlaces).filter((id) => packPlaces[id].packId === "elysium"),
  wilderness: Object.keys(packPlaces).filter((id) => packPlaces[id].packId === "wilderness"),
  "ruby-high": Object.keys(packPlaces).filter((id) => packPlaces[id].packId === "ruby-high"),
};

// Every place has at most three links (owner decision, 2026-11-01): exits,
// roads, routes and crossings, counted even while closed, and reflections.
// Boarding a ship is one link however many lanes it sails, and the ship has
// no cap. Every place counts: there are no interiors (owner, 2026-11-04).
const LINK_CAP = 3;
// Remaining exceptions for the hub and Hoppy Cat (#1785).
const OVER_CAP_FOR_NOW = new Set([
  "pond",
  "behind-station",
  "hoppycat-halfway-tea-garden",
  "hoppycat-signal-jetty",
  "hoppycat-open-record-cathedral",
  "hoppycat-red-thread-belfry",
  "hoppycat-context-greenhouse",
  "hoppycat-concordance-tidelands",
  "hoppycat-settled-light-theatre",
]);
const ships = new Set(Object.values(transports).map((t) => t.place));
// A home's door opens at one of its authored places, the world's pick, so
// the rule holds in each world: the plain worlds and every homecoming.
const worlds = [null, ...visitors.map((a) => a.id)].flatMap((homecoming) =>
  [1, 2, 3, 4, 5, 6].map(
    (seed) =>
      dispatchShared({ op: "create", seed, ...(homecoming && { homecoming }) })
        .world,
  ),
);
function links(world = worlds[0]) {
  const doors = world.doors;
  const places = { ...forest.places, ...packPlaces };
  const out = new Map();
  const add = (from, to) => {
    if (ships.has(from)) return;
    out.set(from, (out.get(from) || new Set()).add(to));
  };
  for (const [id, place] of Object.entries(places)) {
    if (place.retired || (place.road && localRoadEnds(id))) continue;
    for (const to of [...(place.exits || []), ...guardedExits(world, id)])
      if (!places[to]?.retired) add(id, to);
  }
  for (const r of forest.reflectionRoutes || []) add(r.from, r.to);
  for (const pack of packDefinitions)
    for (const r of pack.routes || []) add(r.from, r.to);
  for (const c of crossings)
    if (
      !c.retired &&
      c.requires.every(
        (r) => r.kind !== "home_door" || doors[r.home] === r.place,
      )
    )
      add(c.from, c.transport ? transports[c.transport].place : c.to);
  // Station admits at most three active ways in first-open order (owner, 2026-11-08).
  // Full contention and persistence are covered by card-station-exits.test.mjs.
  out.set("station", new Set(exits(world, "station", "vale")));
  return out;
}

const town = (id) =>
  Object.entries(TOWNS).find(([, places]) => places.includes(id))?.[0] ?? id;
const docks = new Set(Object.values(transports).map((t) => t.place));
// A road that a direct local link has replaced, or that the pack marks
// retired, keeps its ID for saved history only.
const walkableRoad = (id) =>
  Array.isArray(packPlaces[id]?.road) && !localRoadEnds(id);
// Town places: not a road of any kind and not a ship.
const live = (id) =>
  Boolean(packPlaces[id]) &&
  !docks.has(id) &&
  !packPlaces[id].road &&
  !packPlaces[id].retired;
const roads = Object.keys(packPlaces).filter(walkableRoad);
// Every authored step: place exits and story routes. An old road that a
// direct local link has replaced is that direct link.
const folded = (from, to) =>
  packPlaces[to]?.road && localRoadEnds(to) && !packPlaces[to].retired
    ? packPlaces[to].road.find((end) => end !== from)
    : to;
const steps = [
  ...Object.entries(packPlaces).flatMap(([id, place]) =>
    (place.exits || []).map((to) => [id, folded(id, to)]),
  ),
  ...packDefinitions.flatMap((pack) =>
    (pack.routes || []).map(({ from, to }) => [from, to]),
  ),
];

const liveGates = packDefinitions.flatMap((pack) => [
  ...Object.values(pack.factions || {}).flatMap((f) => f.posts || []),
  ...(pack.routes || []).filter((r) => r.sealed),
]);
const gated = (a, b) =>
  liveGates.some(({ from, to }) => (from === a && to === b) || (from === b && to === a));

describe("the map rule", () => {
  it("declares every town place once, and each one exists", () => {
    const listed = Object.values(TOWNS).flat();
    expect(new Set(listed).size).toBe(listed.length);
    for (const id of listed) expect(live(id), id).toBeTruthy();
  });

  it("gives no town in Greece more than five places", () => {
    for (const [name, places] of Object.entries(TOWNS))
      if (places.some((id) => id.startsWith("greek-")))
        expect(places.length, name).toBeLessThanOrEqual(5);
  });

  it("links places directly only inside a town or through a live gate", () => {
    for (const [from, to] of steps)
      if (live(from) && live(to) && !gated(from, to))
        expect(town(to), `${from} -> ${to} crosses towns`).toBe(town(from));
  });

  it("joins two towns with at most one walkable road, end to end", () => {
    const pairs = new Map();
    for (const id of roads) {
      const [a, b] = packPlaces[id].road;
      expect(packPlaces[id].exits, id).toEqual([a, b]);
      expect(town(a), `${id} stays inside ${town(a)}`).not.toBe(town(b));
      const approaches = new Set(
        steps.filter(([, to]) => to === id).map(([from]) => from),
      );
      expect(approaches, id).toEqual(new Set([a, b]));
      const key = [town(a), town(b)].sort().join("|");
      expect(pairs.get(key), `${key} has two roads`).toBeUndefined();
      pairs.set(key, id);
    }
  });

  it("gives every place at most three links even when a way is closed", () => {
    for (const world of worlds)
      for (const [id, to] of links(world))
        if (!OVER_CAP_FOR_NOW.has(id))
          expect(to.size, `${id}: ${[...to].join(", ")}`).toBeLessThanOrEqual(
            LINK_CAP,
          );
  });

  it("gives every walkable road its own painting", () => {
    const paintings = roads.map((id) => packPlaces[id].backdrop);
    expect(paintings.every(Boolean)).toBe(true);
    expect(new Set(paintings).size, paintings.join(", ")).toBe(roads.length);
  });

  it("makes every step between towns a road or a sea lane", () => {
    // A step that leaves a town goes onto a walkable road or a ship.
    for (const [from, to] of steps)
      if (live(from) && !live(to) && packPlaces[to])
        expect(
          walkableRoad(to) || docks.has(to),
          `${from} -> ${to} is neither a road nor a ship`,
        ).toBe(true);
    for (const ship of Object.values(transports)) {
      const lanes = ship.lanes || [];
      // Two seas: the west sea and, around the cape, the east sea.
      expect(lanes.length).toBeLessThanOrEqual(15);
      // Boarding is one link for a dock; the ship reaches at most four ports
      // from any one of them.
      for (const dock of ship.docks)
        expect(
          new Set(
            lanes.flatMap((l) =>
              l.from === dock ? [l.to] : l.to === dock ? [l.from] : [],
            ),
          ).size,
          dock,
        ).toBeLessThanOrEqual(4);
      for (const { from, to } of lanes)
        expect(town(from), `${from} ~ ${to}`).not.toBe(town(to));
    }
  });

  it("keeps one Athens–Piraeus road and one harbor–Thebes road", () => {
    const joining = (a, b) =>
      roads.filter((id) =>
        [a, b].every((end) => packPlaces[id].road.includes(end)),
      );
    expect(joining("greek-city-road-fork", "greek-piraeus")).toEqual([
      "greek-road-athens-piraeus",
    ]);
    expect(joining("greek-harbor", "greek-courtyard")).toEqual([
      "greek-road-thebes",
    ]);
    expect(packPlaces["greek-harbor"].exits).not.toContain("greek-courtyard");
    expect(packPlaces["greek-courtyard"].exits).not.toContain("greek-harbor");
  });
});
