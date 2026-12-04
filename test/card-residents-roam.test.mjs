// Residents roam, can be invited along and can stand their ground. Every
// resident of every mounted pack is checked against one explicit allow-list:
// anyone not listed is offered Invite beside the player and joins a standoff
// when threatened; anyone freed to roam walks on a want, sleeps at home and
// never leaves their pack. The allow-list is the whole list of who stays put
// and why (docs/design/rules-100-world-life.md, "Who stays put").
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  exits,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  entityActive,
  packDefinitions,
  packEntity,
  packPeople,
  packOf,
  transports,
} from "../v2/card-game/pack-registry.mjs";
import {
  hops,
  homeOf,
  rangeOf,
  worldLife,
} from "../v2/card-game/resident-home.mjs";
import { learnLane, summonTransport } from "../v2/card-game/pack-transport.mjs";
import { residentAsleep } from "../v2/card-game/resident-sleep.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { ELYSIUM_MODEL_IDS } from "../v2/card-game/elysium-models.mjs";
import { discoverCoordinate } from "../v2/card-game/world/elysium-coordinates.mjs";
import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
import { openDoorStart } from "./helpers/open-door.mjs";
import { ajaxCamp } from "./helpers/greek-ajax.mjs";
import { lifeFor } from "./helpers/play.mjs";

const COORDINATE_RESIDENTS = [
  "elysium-coordinate-008",
  "elysium-coordinate-013",
  "elysium-coordinate-019",
  "elysium-coordinate-021",
];
const coordinateRooms = COORDINATE_RESIDENTS.map((id) => packPeople[id].home);
const voidResidents = [...ELYSIUM_MODEL_IDS, ...COORDINATE_RESIDENTS];

// Residents who are not offered Invite (Oak and the Badger because they stay
// in one place by design; the rest because their place is structural).
const dramaResidents = Object.fromEntries(
  Object.keys(packPeople)
    .filter((id) => id.startsWith("greek-story-"))
    .map((id) => [id, "The local conflict and its gifts take place here."]),
);
const academyResidents = Object.fromEntries(
  [
    "greek-academy-socrates",
    "greek-academy-plato",
    "greek-academy-aristotle",
    "wittgenstein",
    "baudrillard",
  ].map((id) => [
    id,
    "The philosopher receives visitors in their own Academy room.",
  ]),
);
const NO_INVITE = {
  ...dramaResidents,
  ...academyResidents,
  oak: "Oak stays in one place by design (a backdrop tree).",
  badger: "The Badger stays on his moss by design; his clearing has no way out.",
  skull:
    "Skull's home, the Moonlit Trail, is shut until the drain is cleared: out of it he could not walk home.",
  "greek-attic-guard": "The Attic Guard stands watch at the Long Walls.",
  "greek-argive-guard": "The Argive Guard stands watch at the Argolid Crossroads.",
  "greek-theban-guard": "The Theban sentry keeps watch at the North Gate.",
  "greek-spartan-guard": "The Spartan sentry keeps watch at the Eleusis Pass.",
  "greek-oedipus-guard": "The house guard receives visitors on Cadmea Street.",
  "greek-guard": "The Gate Guard is a lock: if he leaves his post the way opens for everyone.",
  "greek-polynices-shade": "The Shade is a night apparition at the Hollow.",
  "greek-helen-troy": "Troy Beach has no road out; Helen leaves it only by the ship to Lemnos.",
  "greek-menelaus-troy": "Troy Beach has no road out; Menelaus leaves it only by the ship to Lemnos.",
  "greek-cilissa": "Cilissa travels only by the escort she agrees to at the tomb.",
  "greek-aethra":
    "Aethra keeps to Demeter's altar, where she makes the urn; her cloth can come home with nobody there.",
  "greek-quay-host":
    "Thaleia keeps to her quay; her wheat can come home with nobody there.",
  "greek-colonus-keeper":
    "Oedipus awaits the daughters and Theseus at Colonus.",
  "greek-colonus-theseus": "Theseus receives the daughters at the grove.",
  "greek-marathon-keeper": "Demophon grants refuge and hears the captive's case at the altar.",
  "greek-marathon-alcmene": "Alcmene stands for the household at the altar.",
  "greek-piraeus-pilot": "Nausicrates teaches the sea routes at the quay.",
  "greek-pagasae-pilot": "Philon stays at Pagasae to teach the Scylla's routes.",
  "greek-patroclus":
    "Patroclus starts aboard the Charybdis, where the only plays are the ship's course; the quay invites him once the ship has docked (card-greek-patroclus).",
  "willows-swede": "The Swede stays at camp until the paddle is at the landing and his map is in his hands (stayUntil).",
  "willows-vodnik": "The vodník keeps to the willow road (travels: false).",
  "elysium-resident": "The Silver Resident stays on Void 001 until the keystone is laid there (stayUntil).",
  ...Object.fromEntries(
    ELYSIUM_MODEL_IDS.map((id) => [
      id,
      "The resident stays in its Void until its portrait is ready.",
    ]),
  ),
  ...Object.fromEntries(
    COORDINATE_RESIDENTS.map((id) => [
      id,
      "The resident keeps to its coordinate room (travels: false).",
    ]),
  ),
  boardyai: "Boardy's parlour has no way out; he visits by his own calls.",
  listener: "The Listener never leaves its box; it rolls between its stops alone.",
};
// Residents who do not join a standoff.
const NO_STANDOFF = {
  ...dramaResidents,
  ...academyResidents,
  "greek-cilissa": "Cilissa gives testimony at the court and does not join standoffs.",
  "greek-piraeus-pilot": "Nausicrates keeps the quay open for travelers.",
  "greek-pagasae-pilot": "Philon guides travelers from the mooring stones.",
  badger:
    "The Badger is asleep until greeted and card-packs pins that a sleeper cannot be threatened (standoffs: false).",
  "greek-rhapsode": "The rhapsode is the pack's recital actor, which the pack schema pins to standoffs: false.",
  "greek-polynices-shade": "The Shade (night apparition).",
  "willows-swede": "The Swede (stayUntil).",
  ...Object.fromEntries(
    voidResidents.map((id) => [
      id,
      "The Void residents do not join standoffs (standoffs: false).",
    ]),
  ),
  boardyai: "Boardy, the shared-world connector.",
  listener: "The Listener only talks (standoffs: false).",
};
// The Hoppy Cat pack is paused by the owner: left exactly as it was.
const paused = (id) => id.startsWith("hoppycat-");

const scopes = Object.fromEntries(
  packDefinitions.filter((p) => p.release).map((p) => [p.id, "full"]),
);

const restore = [];
function openCoordinateRoom(s, resident) {
  const routes = packOf(resident).routes.filter((route) =>
    coordinateRooms.includes(route.to),
  );
  for (const [index, route] of routes.entries()) {
    for (const { item, place } of route.requires) s.items[item].holder = place;
    discoverCoordinate(s, {
      verb: "drop",
      itemId: route.requires.at(-1).item,
      seq: s.eventSeq + index + 1,
      text: "",
    });
    if (route.to === s.actors[resident].place) break;
  }
}

let castWorld;
function beside(id) {
  const s = structuredClone(castWorld);
  const here = s.actors[id].place;
  const pack = packPeople[id]?.packId;
  if (pack && s.packs[pack].met) s.packs[pack].met[id] = 0;
  if (id === "listener") s.actors.vale.arcana = { proved: [], did: [], calls: 3 };
  if (COORDINATE_RESIDENTS.includes(id)) openCoordinateRoom(s, id);
  s.actors.vale.place = here;
  // At Proteus's tomb, Invite needs the chosen account and a known way aboard.
  if (here === "greek-egypt-tomb") {
    s.packs["greek-drama"].choices["greek-helen-account"] = "egypt";
    summonTransport(s, "greek-scylla", here);
    learnLane(s, "vale", here, "greek-pagasae");
  }
  return s;
}
const besideActions = new Map();
function offered(id, kind) {
  if (!besideActions.has(id)) {
    const kinds = legalActions(beside(id))
      .filter((action) => action.target === id)
      .map((action) => action.kind);
    besideActions.set(id, new Set(kinds));
  }
  return besideActions.get(id).has(kind);
}
const cast = () =>
  Object.keys(castWorld.actors).filter(
    (id) => !humanAvatarIds.includes(id) && id !== "vale",
  );

describe("who can be invited along and threatened", () => {
  // Show every resident at once. Only legalActions is read on these worlds,
  // and the registry is put back before the movement tests.
  beforeAll(() => {
    for (const a of Object.values(packPeople)) {
      restore.push([a, a.requires, a.appearsWhen]);
      a.requires = [];
      a.appearsWhen = [];
    }
    castWorld = createWorld({ seed: 7, packScopes: scopes });
    for (const state of Object.values(castWorld.crossings)) state.discovered = true;
    castWorld.packs["greek-drama"].flags["greek-ajax-open"] = true;
  });
  afterAll(() => {
    for (const [a, requires, appearsWhen] of restore) {
      a.requires = requires;
      a.appearsWhen = appearsWhen;
    }
  });

  it("lists every resident of every mounted pack", () => {
    const residents = cast();
    expect(residents.length).toBeGreaterThan(50);
    for (const id of Object.keys(NO_INVITE)) expect(residents).toContain(id);
    for (const id of Object.keys(NO_STANDOFF)) expect(residents).toContain(id);
  });

  it("offers Invite beside everyone except the allow-list", () => {
    const missing = cast().filter(
      (id) => !(id in NO_INVITE) && !paused(id) && !offered(id, "accompany"),
    );
    expect(missing).toEqual([]);
  });

  it("keeps the allow-list honest: nobody on it is offered Invite", () => {
    for (const id of Object.keys(NO_INVITE))
      expect(offered(id, "accompany"), id).toBe(false);
    for (const id of COORDINATE_RESIDENTS)
      expect(offered(id, "talk"), id).toBe(true);
  });

  it("offers Threaten beside everyone except the allow-list", () => {
    const missing = cast().filter(
      (id) => !(id in NO_STANDOFF) && !paused(id) && !offered(id, "threaten"),
    );
    expect(missing).toEqual([]);
    for (const id of voidResidents)
      expect(offered(id, "threaten"), id).toBe(false);
    // Oak stays in one place but still stands his ground.
    expect(offered("oak", "threaten")).toBe(true);
  });

  it("says plainly who is offered what", () => {
    // The table the pull request prints, kept in step with the rules.
    const table = {};
    for (const id of cast())
      if (!paused(id))
        table[id] = [
          offered(id, "accompany") ? "invite" : "-",
          offered(id, "threaten") ? "threaten" : "-",
        ].join(" ");
    expect(table.oak).toBe("- threaten");
    expect(table.badger).toBe("- -");
    expect(table.rati).toBe("invite threaten");
    expect(table.whiskerwind).toBe("invite threaten");
    expect(table["greek-adrastus"]).toBe("invite threaten");
    expect(table["greek-aethra"]).toBe("- threaten");
    expect(table["greek-pagasae-pilot"]).toBe("- -");
  });
});

// Freed residents, the world that shows them, and the want that sends each
// walking. Range is hops from home; none may leave their pack.
const FREED = {
  rati: "default",
  whiskerwind: "default",
  "greek-adrastus": "opendoor",
  "greek-theseus": "opendoor",
  "greek-argive-mother": "ajax",
  "greek-iphis": "ajax",
  "greek-ajax-tecmessa": "ajax",
  "greek-ajax-teucer": "ajax",
  "greek-ajax-odysseus": "ajax",
};
const built = (make) => () => {
  lifeFor(false);
  return make();
};
const worlds = {
  default: built(() => createWorld({ seed: 7, packScopes: scopes })),
  opendoor: built(() => openDoorStart({ rumours: true })),
  ajax: built(() => ajaxCamp()),
};
const DAY = 48;

describe("freed residents walk on their wants and sleep at home", () => {
  for (const [id, scenario] of Object.entries(FREED))
    it(`${id} errands out and home again`, () => {
      let s = worlds[scenario]();
      const home = homeOf(id, s);
      s.actors.vale.place = "station";
      if (!entityActive(s, id)) {
        // Sealed until its story opens: shown the way the story would. An
        // Open Door resident, once met, stays open.
        const latch = JSON.stringify(packPeople[id].requires).includes(
          `"kind":"met","actor":"${id}"`,
        );
        if (latch) {
          s.packs[packPeople[id].packId].met[id] = s.turn;
          if (s.opening?.met) s.opening.met[id] = s.turn;
        } else packPeople[id].requires = [];
      }
      expect(entityActive(s, id), id).toBe(true);
      const range = rangeOf(s, id);
      expect(range, id).toBeGreaterThan(0);
      const there = exits(s, home, id).find(
        (p) =>
          entityActive(s, p) &&
          !Object.hasOwn(transports, p) && // a ship needs sailing
          hops(home, p) <= range &&
          p !== home,
      );
      expect(there, `${id} has somewhere to go`).toBeTruthy();
      s.actors[id].want = {
        kind: "place",
        target: there,
        since: s.turn,
        refusals: 0,
      };
      s = decodeSave(encodeSave(s));
      worldLife.on = true;
      s.turn = s.revision = Math.max(s.turn, DAY);
      s = decodeSave(encodeSave(s));
      const visited = new Set([s.actors[id].place]);
      let slept = 0,
        awayAsleep = 0;
      for (let i = 0; i < 3 * DAY; i++) {
        const wait = legalActions(s).find(
          (a) => a.kind === "wait" && !a.sleep && !a.guards,
        );
        const done = play(s, wait, s.revision);
        expect(done.ok, done.error).toBe(true);
        s = done.state;
        const place = s.actors[id].place;
        visited.add(place);
        // Never beyond range, never out of the pack.
        expect(hops(home, place), `${id} at ${place}`).toBeLessThanOrEqual(range);
        expect(packEntity(place)?.packId, `${id} at ${place}`).toBe(
          packOf(id).id,
        );
        if (residentAsleep(s, id)) {
          if (place === home) slept++;
          else awayAsleep++;
        }
      }
      expect(visited.size, `${id} visited ${[...visited]}`).toBeGreaterThanOrEqual(2);
      expect(slept, `${id} slept at home`).toBeGreaterThan(0);
      expect(awayAsleep, `${id} slept away from home`).toBe(0);
      expect(decodeSave(encodeSave(s))).toEqual(s);
    });
});

describe("residents stand their ground", () => {
  const move = (s, target) => {
    const action = legalActions(s).find(
      (a) => a.kind === "move" && a.target === target,
    );
    expect(action, "move " + target).toBeTruthy();
    const done = play(s, action, s.revision);
    expect(done.ok, done.error).toBe(true);
    return done.state;
  };
  const forest = (...route) => {
    let s = enableMotives(createWorld());
    s.actors.vale.place = "attic";
    s.items.cloth.holder = "vale";
    s.items.lamp.holder = "attic";
    s.items.lamp.lit = true;
    s.items.lamp.fuel = 12;
    for (const place of route) s = move(s, place);
    return s;
  };
  const threatened = (s, id) => {
    const action = legalActions(s).find(
      (a) => a.kind === "threaten" && a.target === id,
    );
    expect(action, "threaten " + id).toBeTruthy();
    const done = play(s, action, s.revision);
    expect(done.ok, done.error).toBe(true);
    expect(done.state.standoffs.some((c) => Object.hasOwn(c.resolve, id))).toBe(
      true,
    );
    return endStandoff(done.state);
  };
  it("RATi, Whiskerwind and Oak join a standoff and it ends", () => {
    threatened(forest("forest-cottage"), "rati");
    threatened(forest("forest-cottage", "forest-garden"), "whiskerwind");
    threatened(forest("forest-cottage", "forest-garden", "forest-oak"), "oak");
  });
  it("the Badger stays on his moss and is greeted, not threatened", () => {
    let s = enableMotives(createWorld());
    s.actors.vale.place = "pond";
    s.actors.moth.place = "attic";
    s.actors.keeper.place = "station";
    s.items.bell.holder = "vale";
    s.items.lamp.holder = "vale";
    s = selectLamp(s);
    const act = (kind, target) => {
      s = endStandoff(s);
      const action = legalActions(s).find(
        (a) =>
          a.kind === kind &&
          (!target || a.target === target) &&
          (kind !== "ring" || a.item === "bell"),
      );
      expect(action, kind + " " + target).toBeTruthy();
      s = play(s, action).state;
    };
    act("ring");
    act("ring");
    act("move", "clearing");
    expect(s.actors.vale.place).toBe("clearing");
    expect(legalActions(s).some((a) => a.kind === "accompany")).toBe(false);
    expect(legalActions(s).some((a) => a.kind === "threaten")).toBe(false);
  });
});
