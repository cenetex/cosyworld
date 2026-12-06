import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  decodeSave,
  encodeSave,
  exits,
  placeText,
  sealedWays,
} from "../v2/card-game/world.mjs";
import {
  factionData,
  factionLets,
  factionMood,
  factionPass,
  factionPost,
  factionStanding,
  factionTable,
  factions,
  siteHolder,
} from "../v2/card-game/faction.mjs";
import {
  MAX_FACTION_POSTS,
  MAX_GUARD_FACTIONS,
  factionProblems,
} from "../v2/card-game/faction-schema.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { packDefinition, packPeople, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { guardShields } from "../v2/card-game/guard-shields.mjs";
import { guardOf, guardPost, isGate, settleGuards } from "../v2/card-game/resident-guard.mjs";
import { homeOf, onDuty, worldLife } from "../v2/card-game/resident-home.mjs";
import { makePeace } from "../v2/card-game/world/factions.mjs";
import { authoredRouteEdges } from "../v2/card-game/roaming-routes.mjs";
import { lockText } from "./helpers/lock-text.mjs";
import { act, lifeWorld as unstaffedWorld, reload, wait } from "./helpers/world-life.mjs";

const GUARD = "greek-guard",
  GATE = "greek-gate",
  FIELD = "greek-battlefield",
  ARGIVE = "greek-argive-guard",
  ATTIC = "greek-attic-guard",
  THESEUS = "greek-colonus-theseus",
  DANAID = "greek-story-aeschylus-suppliant-women-second",
  PELASGUS = "greek-story-aeschylus-suppliant-women-first",
  NURSE = "greek-story-euripides-medea-first",
  ALTAR = "greek-argos-sanctuary",
  CROSSROADS = "greek-argolid-road",
  CORINTH = "greek-corinth",
  ROAD = "greek-road-sacred-way",
  DELPHI = "greek-delphi",
  TROEZEN = "greek-troezen",
  SHOVEL = "greek-shovel",
  OIL = "greek-oil-flask",
  WRIT = "greek-creon-writ",
  WINE = "greek-wine-skin";
const greek = packDefinition("greek-drama");
const REQUESTED = JSON.parse(
  readFileSync(new URL("./fixtures/greek-factions-requested.json", import.meta.url)),
);
const faction = (id) => factions().find((f) => f.id === id);
const row = (s, id) => factionTable(s).find((f) => f.id === id);
function hold(s, item, holder) {
  for (const a of Object.values(s.actors))
    if (a.heldItem === item) a.heldItem = null;
  s.items[item].holder = holder;
  return s;
}
function lifeWorld(options) {
  const s = unstaffedWorld(options);
  s.packs["greek-drama"].met["greek-adrastus"] = 0;
  hold(s, "greek-household-token", "greek-colonus-keeper");
  for (const { guard, shield } of guardShields()) {
    hold(s, shield, guard);
    s.actors[guard].place = packPeople[guard].place;
    s.packs["greek-drama"].met[guard] = 0;
  }
  return reload(s);
}
beforeEach(() => {
  worldLife.on = true;
});
afterEach(() => {
  factionData.override = null;
});
function guardingDelphi() {
  const s = lifeWorld({ place: ROAD });
  s.actors[NURSE].place = DELPHI;
  s.actors[NURSE].want = null;
  hold(s, SHOVEL, NURSE);
  s.actors[ARGIVE].place = ROAD;
  settleGuards(s);
  expect(isGate(ROAD, DELPHI)).toBe(false);
  expect(s.actors[ARGIVE].guarding).toBe(DELPHI);
  return s;
}

describe("a faction's guard in the pack data", () => {
  const pack = (factions) => ({
    id: "p",
    places: {
      a: { exits: ["b", "c"] },
      b: { exits: ["a", "c"] },
      c: { exits: ["a", "b", "d"] },
      d: { exits: [] },
    },
    routes: [{ from: "c", to: "e", requires: [{ kind: "flag", key: "k", value: true }] }],
    avatars: { g: { home: "a" }, m: { home: "b" }, n: { place: "c" } },
    items: { w: {}, x: {} },
    factions,
  });
  const good = {
    name: "the Watch",
    leader: "m",
    members: ["g", "m"],
    guard: "g",
    posts: [{ from: "a", to: "b" }],
    want: "w",
    forbids: "x",
  };
  const problems = (patch, guardable = []) =>
    factionProblems(pack({ watch: { ...good, ...patch } }), null, guardable);

  it("accepts a guard among the members, posts, a want and a forbidden thing", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ posts: [] })).toEqual([]);
    const { guard: _g, posts: _p, want: _w, forbids: _f, ...plain } = good;
    expect(factionProblems(pack({ watch: plain }))).toEqual([]);
  });

  it("refuses what the rules cannot read", () => {
    expect(problems({ guard: "n" })).toHaveLength(1);
    expect(problems({ want: "x" })).toHaveLength(1);
    expect(problems({ forbids: "nothing" })).toHaveLength(1);
    expect(problems({ want: undefined })).toHaveLength(1);
    expect(problems({ posts: [{ from: "a", to: "d" }] })).toHaveLength(1);
    expect(problems({ posts: [{ from: "c", to: "d" }] })).toHaveLength(1);
    expect(problems({ posts: [{ from: "a", to: "b", bar: true }] })).toHaveLength(1);
    expect(
      problems({
        posts: Array.from({ length: MAX_FACTION_POSTS + 1 }, () => ({ from: "a", to: "b" })),
      }),
    ).toHaveLength(1);
    const many = Object.fromEntries(
      Array.from({ length: MAX_GUARD_FACTIONS + 1 }, (_, i) => [`f${i}`, { ...good, posts: [] }]),
    );
    expect(factionProblems(pack(many))).toHaveLength(1);
  });

  it("keeps a guard off a way with its own order unless the world makes it guardable", () => {
    const ordered = pack({}).routes[0];
    const withWay = (patch) => {
      const p = pack({ watch: { ...good, ...patch } });
      p.places.e = { exits: ["c"] };
      return p;
    };
    const post = { posts: [{ from: "c", to: "e" }] };
    expect(factionProblems(withWay(post))).toEqual([
      "p: faction watch post c>e has its own order; only a guardable way may carry one",
    ]);
    expect(factionProblems(withWay(post), null, [{ from: ordered.from, to: ordered.to }])).toEqual([]);
  });

  it("holds for the Greek pack and for the whole requested map", () => {
    expect(factionProblems(greek)).toEqual([]);
    expect(packProblems(greek).filter((p) => /faction|war/.test(p))).toEqual([]);
    expect(factions().map((f) => [f.id, f.guard])).toEqual([
      ["greek-thebans", "greek-theban-guard"],
      ["greek-argives", "greek-argive-guard"],
      ["greek-athenians", "greek-attic-guard"],
      ["greek-spartans", "greek-spartan-guard"],
      ["greek-creons-thebes", GUARD],
      ["greek-house-of-oedipus", "greek-oedipus-guard"],
    ]);
    const whole = structuredClone(greek);
    for (const { id, ...f } of REQUESTED)
      whole.factions[id] = { ...whole.factions[id], ...f };
    expect(factionProblems(whole)).toEqual([]);
    for (const { id, posts, members, want, forbids } of REQUESTED) {
      expect(greek.factions[id]).toMatchObject({ want, forbids });
      expect(greek.factions[id].members).toEqual(expect.arrayContaining(members));
      expect(greek.factions[id].posts).toEqual(posts);
    }
    const portraits = Object.values(greek.factions).map(({ guard }) => {
      expect(greek.release.avatars).toContain(guard);
      return greek.avatars[guard].portrait;
    });
    expect(new Set(portraits).size).toBe(portraits.length);
  });
});

describe("standing with a faction", () => {
  it("is the highest trust any member holds, and nothing under a grievance", () => {
    const s = lifeWorld({ place: ALTAR });
    const argos = faction("greek-argives");
    expect(factionStanding(s, argos, "vale")).toBe(0);
    s.actors[PELASGUS].trust.vale = 1;
    s.actors[DANAID].trust.vale = 3;
    expect(factionStanding(s, argos, "vale")).toBe(3);
    expect(factionStanding(s, faction("greek-creons-thebes"), "vale")).toBe(0);
    s.motives.grievances[PELASGUS].push({ other: "vale", kind: "threat", weight: 1, turn: s.turn });
    expect(factionStanding(s, argos, "vale")).toBe(0);
    s.motives.grievances[PELASGUS][0].repaired = true;
    expect(factionStanding(s, argos, "vale")).toBe(3);
  });
});

describe("at ease or aroused, read from where things are", () => {
  it("reads Olive Oil as in Athens' hands while it rests, is used up, or is a member's", () => {
    const s = lifeWorld({ place: "greek-harbor" });
    const athens = faction("greek-athenians");
    expect(factionMood(s, athens)).toMatchObject({ atEase: true, wantAt: "greek-courtyard" });
    hold(s, OIL, "vale");
    expect(factionMood(s, athens)).toMatchObject({ atEase: false, wantHeld: false, wantAt: "greek-harbor" });
    hold(s, OIL, "greek-well");
    expect(factionMood(s, athens).atEase).toBe(false);
    hold(s, OIL, "greek-colonus");
    expect(factionMood(s, athens).atEase).toBe(true);
    hold(s, OIL, "greek-piraeus");
    expect(factionMood(s, athens).atEase).toBe(true);
    hold(s, OIL, "greek-colonus-keeper");
    expect(factionMood(s, athens).atEase).toBe(true);
    hold(s, OIL, "vale");
    s.usedUp = [...s.usedUp, OIL];
    expect(factionMood(s, athens).atEase).toBe(true);
  });

  it("is aroused while the forbidden thing lies where a member stands or on its home ground", () => {
    const s = lifeWorld({ place: "greek-harbor" });
    const argos = faction("greek-argives");
    expect(factionMood(s, argos)).toMatchObject({ atEase: true, forbiddenAt: null });
    hold(s, WRIT, "greek-eleusis");
    expect(factionMood(s, argos).forbiddenAt).toBe("greek-eleusis");
    expect(factionPost(s, ARGIVE)).toEqual({ from: "greek-road-sacred-way", to: "greek-delphi" });
    hold(s, WRIT, CROSSROADS);
    expect(factionMood(s, argos).forbiddenAt).toBe(CROSSROADS);
    factionData.override = REQUESTED;
    expect(factionMood(s, faction("greek-argives")).forbiddenAt).toBe(CROSSROADS);
    hold(s, WRIT, "greek-athens");
    expect(factionMood(s, faction("greek-argives"))).toMatchObject({ atEase: true, forbiddenAt: null });
  });

  it("draws the opening map from state alone", () => {
    const s = lifeWorld({ place: "greek-harbor", turn: 0 });
    expect(Object.keys(s).some((k) => /faction/i.test(k))).toBe(false);
    expect(
      factionTable(s).map((f) => [f.id, f.atEase, f.guardAt, f.guarding, f.post?.to ?? null]),
    ).toEqual([
      ["greek-thebans", false, "greek-north-gate", "greek-city-road-fork", null],
      ["greek-argives", true, CROSSROADS, null, null],
      ["greek-athenians", true, "greek-road-athens-piraeus", "greek-piraeus", null],
      ["greek-spartans", true, "greek-road-cithaeron-eleusis", null, null],
      ["greek-creons-thebes", false, GATE, FIELD, FIELD],
      ["greek-house-of-oedipus", false, "greek-cadmea-street", null, null],
    ]);
    expect(row(s, "greek-creons-thebes").forbiddenAt).toBe(GATE);
    expect(placeText(s, ALTAR)).not.toMatch(/guards the way/u);
    expect(placeText(s, GATE)).toMatch(
      /The Gate Guard guards the way to The Exposed Battlefield for Creon’s Thebes, watching Burial Shovel\.$/u,
    );
    expect(placeText(s, CORINTH)).not.toMatch(/guards the way/u);
  });

  it("keeps the opening quests and the approaches to Corinth and Colonus open", () => {
    const opening = lifeWorld({ place: ALTAR, turn: 0 });
    for (const s of [opening, wait(opening)]) {
      expect(s.actors[DANAID].place).toBe(ALTAR);
      expect(s.actors[THESEUS].place).toBe("greek-colonus");
      for (const id of [ARGIVE, ATTIC, DANAID, THESEUS]) {
        expect(guardPost(id, s)).toBeNull();
        expect(onDuty(s, id)).toBe(false);
        expect(s.actors[id].guarding).toBe(id === ATTIC ? "greek-piraeus" : undefined);
      }
      expect(exits(s, ALTAR, "vale")).toContain(CORINTH);
      expect(exits(s, "greek-attic-farm", "vale")).toContain("greek-colonus");
      expect(siteHolder(s, CORINTH)).toBeNull();
      expect(s.actors[GUARD].guarding).toBe(FIELD);
    }
  });

  it("deploys on a frontier incursion during war and stands down after peace", () => {
    const s = lifeWorld({ place: TROEZEN });
    const enemy = "greek-story-aristophanes-lysistrata-second";
    expect(factionPost(s, ATTIC)).toBeNull();
    s.actors[enemy].place = DELPHI;
    s.actors[ATTIC].place = ROAD;
    expect(factionPost(s, ATTIC)).toEqual({ from: ROAD, to: DELPHI });
    settleGuards(s);
    expect(s.actors[ATTIC].guarding).toBe(DELPHI);
    makePeace(s, "greek-drama", ["greek-athenians", "greek-spartans"]);
    settleGuards(s);
    expect(guardPost(ATTIC, s)).toBeNull();
    expect(s.actors[ATTIC].guarding).toBeUndefined();
  });

  it("responds to an active grievance and stands down when it is repaired", () => {
    const s = lifeWorld({ place: CORINTH });
    const grievance = { other: "vale", kind: "threat", weight: 1, turn: s.turn };
    s.motives.grievances[PELASGUS].push(grievance);
    expect(factionPost(s, ARGIVE)).toEqual({ from: ALTAR, to: CORINTH });
    grievance.repaired = true;
    expect(guardPost(ARGIVE, s)).toBeNull();
  });
});

describe("the guard's order at a faction post", () => {
  const mayEnter = (s, who = "vale") => exits(s, ROAD, who).includes(DELPHI);

  it("meets a stranger with the sealed card, whose lock is the guard and the want", () => {
    const s = guardingDelphi();
    expect(mayEnter(s)).toBe(false);
    expect(sealedWays(s, "vale")).toContainEqual({ from: ROAD, to: DELPHI, sealed: {}, guardedBy: ARGIVE });
    expect(lockText(s, DELPHI)).toBe("Give Burial Shovel to Argive Guard");
    expect(exits(s, "greek-oeta", "vale")).toContain(DELPHI);
  });

  it("lets a member by, whatever the member carries", () => {
    const s = guardingDelphi();
    s.actors[PELASGUS].place = ROAD;
    hold(s, WRIT, PELASGUS);
    expect(mayEnter(s, PELASGUS)).toBe(true);
  });

  it("lets the want by, but not beside the forbidden thing", () => {
    const s = guardingDelphi();
    hold(s, SHOVEL, "vale");
    expect(mayEnter(s)).toBe(true);
    hold(s, WRIT, "vale");
    expect(mayEnter(s)).toBe(false);
  });

  it("lets standing by, but not with the forbidden thing or under a grievance", () => {
    const s = guardingDelphi();
    s.actors[PELASGUS].trust.vale = 1;
    expect(mayEnter(s)).toBe(true);
    expect(lockText(s, DELPHI)).toBe(null);
    hold(s, WRIT, "vale");
    expect(mayEnter(s)).toBe(false);
    hold(s, WRIT, "greek-creon");
    s.motives.grievances[ARGIVE].push({ other: "vale", kind: "threat", weight: 1, turn: s.turn });
    expect(mayEnter(s)).toBe(false);
  });

  it("says so when the guard lets a traveller through", () => {
    let s = guardingDelphi();
    s.actors[ARGIVE].trust.vale = 1;
    s = act(reload(s), "move", { target: DELPHI });
    expect(s.actors.vale.place).toBe(DELPHI);
    expect(s.log.some((e) => /Argive Guard lets .* through\./u.test(e.text))).toBe(true);
  });

  it("is one pure rule the table and the tools read", () => {
    const s = guardingDelphi();
    const argos = faction("greek-argives");
    expect(factionPass(s, argos, "vale")).toBe(false);
    expect(factionPass(s, argos, "greek-iphis")).toBe(true);
    expect(factionLets(s, ARGIVE, ROAD, DELPHI, ROAD, "vale")).toBe(false);
    expect(factionLets(s, ARGIVE, ROAD, DELPHI, DELPHI, "vale")).toBe(true);
    expect(factionLets(s, GUARD, GATE, FIELD, GATE, GUARD)).toBe(true);
  });
});

const edges = authoredRouteEdges().filter(
  ([a, b]) => !packPlaces[a]?.retired && !packPlaces[b]?.retired,
);
function reached(cut = null) {
  const seen = new Set(["greek-harbor"]),
    queue = ["greek-harbor"];
  for (let i = 0; i < queue.length; i++)
    for (const [a, b] of edges)
      if (a === queue[i] && !(cut && a === cut.from && b === cut.to) && !seen.has(b)) {
        seen.add(b);
        queue.push(b);
      }
  return seen;
}
const everywhere = reached();
const sealsOff = (post) => {
  const left = reached(post);
  const lost = [...everywhere].filter((place) => !left.has(place));
  return lost.length ? lost : null;
};
const allPosts = (map) => map.flatMap((f) => f.posts.map((post) => [f, post]));
const posted = (s, guard, post) => {
  const next = structuredClone(s);
  next.packs["greek-drama"].flags["greek-open-door-colonus-daughters-heard"] = true;
  next.actors[guard].place = post.from;
  next.actors[guard].guarding = post.to;
  delete next.actors[guard].sleeping;
  return next;
};

describe("nobody is trapped", () => {
  it("never bars the way back out of an ordinary frontier past a faction guard", () => {
    const s = lifeWorld({ place: "greek-harbor" });
    for (const map of [null, REQUESTED]) {
      factionData.override = map;
      for (const f of factions())
        for (const post of f.ordered.filter((p) => !isGate(p.from, p.to))) {
          const w = posted(s, f.guard, post);
          expect(guardOf(w, post.from, post.to, "vale"), `${f.id} into ${post.to}`).toBe(f.guard);
          expect(guardOf(w, post.to, post.from, "vale"), `${f.id} out of ${post.to}`).toBe(null);
          w.actors.vale.place = post.to;
          expect(exits(w, post.to, "vale")).toContain(post.from);
        }
    }
  });

  it("lets a traveller who walked in past a posted guard walk back out", () => {
    let s = guardingDelphi();
    s.actors[ARGIVE].trust.vale = 1;
    s = act(reload(s), "move", { target: DELPHI });
    s.actors[ARGIVE].trust.vale = 0;
    s = reload(s);
    for (let i = 0; i < 5 && !s.actors[ARGIVE].guarding; i++) s = wait(s);
    expect(s.actors[ARGIVE].guarding).toBe(DELPHI);
    s = act(s, "move", { target: ROAD });
    expect(s.actors.vale.place).toBe(ROAD);
    expect(exits(s, ROAD, "vale")).not.toContain(DELPHI);
  });

  it("gives no authored faction's one guard a way that seals any place off the map", () => {
    expect(allPosts(factions()).filter(([, post]) => sealsOff(post))).toEqual([]);
    for (const f of factions()) expect(f.members).toContain(f.guard);
  });

  it("keeps every place reachable around each requested post", () => {
    factionData.override = REQUESTED;
    expect(allPosts(factions()).filter(([, post]) => sealsOff(post))).toEqual([]);
  });
});

describe("dispatch is the guard's own motive", () => {
  const until = (s, done, n = 80) => {
    for (let i = 0; i < n && !done(s); i++) s = wait(s);
    return s;
  };
  function patrol() {
    let s = lifeWorld({ place: ROAD });
    expect(factionPost(s, ARGIVE)).toBeNull();
    s.actors[NURSE].place = DELPHI;
    s.actors[NURSE].want = null;
    s = reload(hold(s, SHOVEL, NURSE));
    expect(row(s, "greek-argives")).toMatchObject({
      atEase: false,
      wantAt: DELPHI,
      post: { from: ROAD, to: DELPHI },
    });
    const away = until(s, (w) => w.actors[ARGIVE].guarding === DELPHI);
    const released = reload(hold(structuredClone(away), SHOVEL, GATE));
    expect(row(released, "greek-argives")).toMatchObject({
      atEase: true, post: null, guarding: null,
    });
    const home = until(released, (w) => w.actors[ARGIVE].place === CROSSROADS);
    return { away, home };
  }

  it("marches to the missing shovel, releases the claim and returns home when it is restored", () => {
    const { away, home } = patrol();
    expect(away.actors[ARGIVE]).toMatchObject({ place: ROAD, guarding: DELPHI });
    expect(exits(away, ROAD, "greek-iphis")).toContain(DELPHI);
    expect(exits(away, ROAD, "vale")).not.toContain(DELPHI);
    expect(placeText(away, ROAD)).toMatch(
      /Argive Guard guards the way to Delphic Temple for the Argives, waiting for Burial Shovel\.$/u,
    );
    expect(home.actors[ARGIVE].place).toBe(CROSSROADS);
    expect(home.actors[ARGIVE].guarding).toBeUndefined();
    expect(exits(home, ROAD, "vale")).toContain(DELPHI);
  });

  it("replays the same patrol and return", () => {
    const first = patrol();
    const second = patrol();
    expect(encodeSave(second.away)).toBe(encodeSave(first.away));
    expect(encodeSave(second.home)).toBe(encodeSave(first.home));
  });

  it("leaves the post open while the guard is away or asleep", () => {
    let s = guardingDelphi();
    s.actors[ARGIVE].place = DELPHI;
    settleGuards(s);
    expect(s.actors[ARGIVE].guarding).toBeUndefined();
    expect(exits(s, ROAD, "vale")).toContain(DELPHI);
    expect(onDuty(s, ARGIVE)).toBe(true);
    s = until(s, (w) => w.actors[ARGIVE].guarding === DELPHI);
    expect(s.actors[ARGIVE]).toMatchObject({ place: ROAD, guarding: DELPHI });
    s = until(s, (w) => Boolean(w.actors[ARGIVE].sleeping), 60);
    expect(s.actors[ARGIVE].guarding).toBeUndefined();
    expect(exits(s, ROAD, "vale")).toContain(DELPHI);
  });

  it("follows the Theban guard's own lure before his post", () => {
    factionData.override = null;
    const s = lifeWorld({ place: "greek-harbor" });
    hold(s, WINE, GUARD);
    expect(guardPost(GUARD, s)).toEqual({ from: GATE, to: FIELD });
    expect(homeOf(GUARD, s)).toBe("greek-harbor");
    expect(onDuty(s, GUARD)).toBe(false);
  });
});

describe("contested sites", () => {
  it("respects an incumbent, then lets the rival occupy the claim after it is released", () => {
    const s = guardingDelphi();
    hold(s, OIL, NURSE);
    s.actors[ATTIC].place = ROAD;
    settleGuards(s);
    expect(siteHolder(s, DELPHI)).toBe(ARGIVE);
    expect(factionPost(s, ATTIC)?.to).not.toBe(DELPHI);
    expect(s.actors[ATTIC].guarding).toBeUndefined();

    hold(s, SHOVEL, GATE);
    settleGuards(s);
    expect(guardPost(ARGIVE, s)).toBeNull();
    expect(s.actors[ARGIVE].guarding).toBeUndefined();
    expect(factionPost(s, ATTIC)).toEqual({ from: ROAD, to: DELPHI });
    settleGuards(s);
    expect(siteHolder(s, DELPHI)).toBe(ATTIC);
    expect(exits(s, ROAD, "vale")).not.toContain(DELPHI);
    expect(exits(s, DELPHI, "vale")).toContain(ROAD);
  });
});

describe("agreement with the Theban gate", () => {
  it("locks for faction members and pass holders until the guard physically leaves", () => {
    const s = lifeWorld({ place: GATE });
    s.packs["greek-drama"].receipts["greek-creon-grants-writ"] = 0;
    s.guardLoans = { [WRIT]: "vale" };
    const thebes = faction("greek-creons-thebes");
    expect(thebes.posts[0]).toEqual({ from: GATE, to: FIELD });
    hold(s, WRIT, "vale");
    expect(factionPass(s, thebes, "vale")).toBe(true);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, GATE, "greek-creon")).not.toContain(FIELD);

    hold(s, WRIT, GUARD);
    settleGuards(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, FIELD, "vale")).toContain(GATE);

    s.actors[GUARD].place = "greek-palace";
    settleGuards(s);
    hold(s, SHOVEL, "greek-antigone");
    expect(factionPass(s, thebes, "greek-antigone")).toBe(false);
    expect(exits(s, GATE, "greek-antigone")).toContain(FIELD);
    expect(exits(s, FIELD, "greek-antigone")).toContain(GATE);

    s.actors[GUARD].place = GATE;
    settleGuards(s);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, FIELD, "vale")).toContain(GATE);
  });

  it("keeps the declared post despite faction trouble and returns there after the writ delivery", () => {
    const s = lifeWorld({ place: "greek-piraeus" });
    s.packs["greek-drama"].receipts["greek-creon-grants-writ"] = 0;
    s.guardLoans = { [WRIT]: "vale" };
    hold(s, WRIT, "vale");
    hold(s, SHOVEL, "greek-elder");
    s.actors["greek-elder"].place = "greek-colonus";
    s.actors["greek-creon"].place = "greek-attic-farm";
    expect(factionPost(s, GUARD)).toEqual({ from: "greek-attic-farm", to: "greek-colonus" });
    expect(guardPost(GUARD, s)).toEqual({ from: GATE, to: FIELD });
    settleGuards(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(homeOf(GUARD, s)).toBe("greek-palace");

    hold(s, WRIT, GUARD);
    expect(homeOf(GUARD, s)).toBe("greek-attic-farm");
    expect(guardPost(GUARD, s)).toEqual({ from: GATE, to: FIELD });
    settleGuards(s);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);

    s.actors[GUARD].place = "greek-attic-farm";
    hold(s, WRIT, "greek-creon");
    s.actors[GUARD].homeward = true;
    settleGuards(s);
    expect(s.actors[GUARD].guarding).toBe("greek-colonus");
    expect(exits(s, "greek-attic-farm", "vale")).not.toContain("greek-colonus");
    expect(homeOf(GUARD, s)).toBe(GATE);
    expect(exits(s, GATE, "vale")).toContain(FIELD);

    s.actors[GUARD].place = GATE;
    settleGuards(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
  });

  it("stands the guard where the world's life gives him his post", () => {
    const s = lifeWorld({ place: GATE });
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, GATE, "greek-creon")).not.toContain(FIELD);
    expect(exits(s, GATE, GUARD)).toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
  });
});

describe("a save written before the guard moves", () => {
  const save = encodeSave(lifeWorld({ place: CROSSROADS }));

  it("loads as it is and plays on under the guards", () => {
    let s = decodeSave(save);
    expect(s.actors.vale.place).toBe(CROSSROADS);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(wait(s).actors[GUARD].guarding).toBe(FIELD);
    s = act(s, "move", { target: ALTAR });
    expect(exits(s, ALTAR, "vale")).toContain(CORINTH);
    expect(decodeSave(encodeSave(s)).actors[ARGIVE].guarding).toBeUndefined();

    const alert = decodeSave(encodeSave(guardingDelphi()));
    expect(alert.actors[ARGIVE].guarding).toBe(DELPHI);
    expect(exits(alert, ROAD, "vale")).not.toContain(DELPHI);
  });
});
