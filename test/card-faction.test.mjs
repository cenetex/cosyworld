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
import { packDefinition, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { guardOf, settleGuards } from "../v2/card-game/resident-guard.mjs";
import { homeOf, onDuty, worldLife } from "../v2/card-game/resident-home.mjs";
import { authoredRouteEdges } from "../v2/card-game/roaming-routes.mjs";
import { greekErrands } from "./helpers/greek-opening.mjs";
import { lockText } from "./helpers/lock-text.mjs";
import { act, lifeWorld, reload, wait } from "./helpers/world-life.mjs";

const GUARD = "greek-guard",
  GATE = "greek-gate",
  FIELD = "greek-battlefield",
  DANAID = "greek-story-aeschylus-suppliant-women-second",
  PELASGUS = "greek-story-aeschylus-suppliant-women-first",
  NURSE = "greek-story-euripides-medea-first",
  ALTAR = "greek-argos-sanctuary",
  CROSSROADS = "greek-argolid-road",
  CORINTH = "greek-corinth",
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
beforeEach(() => {
  worldLife.on = true;
});
afterEach(() => {
  factionData.override = null;
});
const requested = () =>
  beforeEach(() => {
    factionData.override = REQUESTED;
  });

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
      expect(posts).toEqual(expect.arrayContaining(greek.factions[id].posts));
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
    expect(factionMood(s, athens).atEase).toBe(false);
    factionData.override = REQUESTED;
    expect(factionMood(s, faction("greek-athenians")).atEase).toBe(true);
    factionData.override = null;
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
      ["greek-thebans", false, "greek-north-gate", null, null],
      ["greek-argives", true, CROSSROADS, null, null],
      ["greek-athenians", true, "greek-road-athens-piraeus", null, null],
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

  it("draws the requested map's opening from state alone", () => {
    factionData.override = REQUESTED;
    const s = lifeWorld({ place: "greek-harbor", turn: 0 });
    expect(
      factionTable(s).map((f) => [f.id, f.atEase, f.guardAt, f.guarding, f.post?.to ?? null]),
    ).toEqual([
      ["greek-creons-thebes", false, GATE, FIELD, FIELD],
      ["greek-house-of-oedipus", false, GATE, null, null],
      ["greek-athenians", true, "greek-colonus", null, "greek-delphi"],
      ["greek-argives", true, ALTAR, CORINTH, CORINTH],
    ]);
    expect(siteHolder(s, CORINTH)).toBe(DANAID);
    expect(placeText(s, ALTAR)).toMatch(
      /Danaid Chorus Leader guards the way to Medea’s House in Corinth for the Argives\.$/u,
    );
  });
});

describe("the guard's order at a faction post", () => {
  requested();
  const atAltar = () => lifeWorld({ place: ALTAR });
  const mayEnter = (s, who = "vale") => exits(s, ALTAR, who).includes(CORINTH);

  it("meets a stranger with the sealed card, whose lock is the guard and the want", () => {
    const s = atAltar();
    expect(mayEnter(s)).toBe(false);
    expect(sealedWays(s, "vale")).toContainEqual({ from: ALTAR, to: CORINTH, sealed: {}, guardedBy: DANAID });
    expect(lockText(s, CORINTH)).toBe("Give Burial Shovel to Danaid Chorus Leader");
    expect(exits(s, TROEZEN, "vale")).toContain(CORINTH);
  });

  it("lets a member by, whatever the member carries", () => {
    const s = atAltar();
    s.actors[PELASGUS].place = ALTAR;
    hold(s, WRIT, PELASGUS);
    expect(mayEnter(s, PELASGUS)).toBe(true);
  });

  it("lets the want by, but not beside the forbidden thing", () => {
    const s = atAltar();
    hold(s, SHOVEL, "vale");
    expect(mayEnter(s)).toBe(true);
    hold(s, WRIT, "vale");
    expect(mayEnter(s)).toBe(false);
  });

  it("lets standing by, but not with the forbidden thing or under a grievance", () => {
    const s = atAltar();
    s.actors[PELASGUS].trust.vale = 1;
    expect(mayEnter(s)).toBe(true);
    expect(lockText(s, CORINTH)).toBe(null);
    hold(s, WRIT, "vale");
    expect(mayEnter(s)).toBe(false);
    hold(s, WRIT, "greek-creon");
    s.motives.grievances[DANAID].push({ other: "vale", kind: "threat", weight: 1, turn: s.turn });
    expect(mayEnter(s)).toBe(false);
  });

  it("says so when the guard lets a traveller through", () => {
    let s = atAltar();
    s.actors[DANAID].trust.vale = 1;
    s = act(reload(s), "move", { target: CORINTH });
    expect(s.actors.vale.place).toBe(CORINTH);
    expect(s.log.some((e) => /Danaid Chorus Leader lets .* through\./u.test(e.text))).toBe(true);
  });

  it("is one pure rule the table and the tools read", () => {
    const s = atAltar();
    const argos = faction("greek-argives");
    expect(factionPass(s, argos, "vale")).toBe(false);
    expect(factionPass(s, argos, "greek-iphis")).toBe(true);
    expect(factionLets(s, DANAID, ALTAR, CORINTH, ALTAR, "vale")).toBe(false);
    expect(factionLets(s, DANAID, ALTAR, CORINTH, CORINTH, "vale")).toBe(true);
    expect(factionLets(s, GUARD, GATE, FIELD, GATE, GUARD)).toBe(false);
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
  it("never bars the way back out of a site past a faction guard", () => {
    const s = lifeWorld({ place: "greek-harbor" });
    for (const map of [null, REQUESTED]) {
      factionData.override = map;
      for (const f of factions())
        for (const post of f.ordered) {
          const w = posted(s, f.guard, post);
          expect(guardOf(w, post.from, post.to, "vale"), `${f.id} into ${post.to}`).toBe(f.guard);
          expect(guardOf(w, post.to, post.from, "vale"), `${f.id} out of ${post.to}`).toBe(null);
          w.actors.vale.place = post.to;
          expect(exits(w, post.to, "vale")).toContain(post.from);
        }
    }
  });

  it("lets a traveller who walked in past a posted guard walk back out", () => {
    factionData.override = REQUESTED;
    let s = lifeWorld({ place: ALTAR });
    s.actors[DANAID].trust.vale = 1;
    s = act(reload(s), "move", { target: CORINTH });
    s.actors[DANAID].trust.vale = 0;
    s = reload(s);
    expect(s.actors[DANAID].guarding).toBe(CORINTH);
    s = act(s, "move", { target: ALTAR });
    expect(s.actors.vale.place).toBe(ALTAR);
    expect(exits(s, ALTAR, "vale")).not.toContain(CORINTH);
  });

  it("gives no authored faction's one guard a way that seals any place off the map", () => {
    expect(allPosts(factions()).filter(([, post]) => sealsOff(post))).toEqual([]);
    for (const f of factions()) expect(f.members).toContain(f.guard);
  });

  it("names the requested posts that would seal places off, which the pack leaves out", () => {
    factionData.override = REQUESTED;
    expect(
      allPosts(factions())
        .filter(([, post]) => sealsOff(post))
        .map(([f, post]) => `${f.id} ${post.to}: ${sealsOff(post).join(" ")}`),
    ).toEqual([
      expect.stringMatching(/^greek-creons-thebes greek-colonus: greek-colonus greek-academy/u),
      expect.stringMatching(/^greek-creons-thebes greek-delphi: greek-delphi greek-oeta/u),
      expect.stringMatching(/^greek-athenians greek-colonus: /u),
      expect.stringMatching(/^greek-athenians greek-delphi: /u),
      "greek-athenians greek-corinth: greek-corinth greek-troezen",
      expect.stringMatching(/^greek-argives greek-argos-sanctuary: greek-argos-sanctuary greek-argive-jury/u),
      expect.stringMatching(/^greek-argives greek-delphi: /u),
      "greek-argives greek-corinth: greek-corinth greek-troezen",
    ]);
  });
});

describe("dispatch is the guard's own motive", () => {
  requested();
  const trace = (s, id) => `${s.turn} ${s.actors[id].place} ${s.actors[id].guarding ?? "-"}`;
  const until = (s, done, n = 80) => {
    for (let i = 0; i < n && !done(s); i++) s = wait(s);
    return s;
  };
  function shovelAtCrossroads() {
    const seen = [];
    let s = lifeWorld({ place: CROSSROADS });
    expect(factionPost(s, DANAID)).toEqual({ from: ALTAR, to: CORINTH });
    s = reload(hold(s, SHOVEL, "vale"));
    expect(row(s, "greek-argives")).toMatchObject({
      atEase: false,
      wantAt: CROSSROADS,
      post: { from: CROSSROADS, to: ALTAR },
    });
    for (let i = 0; i < 80 && s.actors[DANAID].guarding !== ALTAR; i++)
      seen.push(trace((s = wait(s)), DANAID));
    const away = s;
    s = reload(hold(structuredClone(s), SHOVEL, GATE));
    expect(row(s, "greek-argives")).toMatchObject({ atEase: true, post: { from: ALTAR, to: CORINTH } });
    for (let i = 0; i < 80 && s.actors[DANAID].guarding !== CORINTH; i++)
      seen.push(trace((s = wait(s)), DANAID));
    return { away, home: s, seen, save: encodeSave(s) };
  }

  it("pulls the guard back to the post nearest the want, and sends him out again when it returns", () => {
    const { away, home } = shovelAtCrossroads();
    expect(away.actors[DANAID]).toMatchObject({ place: CROSSROADS, guarding: ALTAR });
    expect(exits(away, ALTAR, "vale")).toContain(CORINTH);
    expect(exits(away, CROSSROADS, "greek-iphis")).toContain(ALTAR);
    expect(exits(away, CROSSROADS, "greek-theseus")).not.toContain(ALTAR);
    expect(exits(away, CROSSROADS, "vale")).toContain(ALTAR);
    expect(placeText(away, CROSSROADS)).toMatch(
      /Danaid Chorus Leader guards the way to Argive Shore Altar for the Argives, waiting for Burial Shovel\.$/u,
    );
    expect(home.actors[DANAID]).toMatchObject({ place: ALTAR, guarding: CORINTH });
    expect(exits(home, ALTAR, "greek-theseus")).not.toContain(CORINTH);
  });

  it("replays the same way twice", () => {
    const first = shovelAtCrossroads(),
      second = shovelAtCrossroads();
    expect(second.seen).toEqual(first.seen);
    expect(second.save).toBe(first.save);
  });

  it("leaves the post open while the guard is lured away or asleep", () => {
    let s = lifeWorld({ place: ALTAR });
    const lured = structuredClone(s);
    lured.actors[DANAID].place = "greek-argive-jury";
    s = reload(lured);
    settleGuards(s);
    expect(s.actors[DANAID].guarding).toBeUndefined();
    expect(exits(s, ALTAR, "vale")).toContain(CORINTH);
    expect(onDuty(s, DANAID)).toBe(true);
    s = until(s, (w) => w.actors[DANAID].guarding === CORINTH);
    expect(s.actors[DANAID]).toMatchObject({ place: ALTAR, guarding: CORINTH });
    s = until(s, (w) => Boolean(w.actors[DANAID].sleeping), 60);
    expect(s.actors[DANAID].guarding).toBeUndefined();
    expect(exits(s, ALTAR, "vale")).toContain(CORINTH);
  });

  it("follows the Theban guard's own lure before his post", () => {
    factionData.override = null;
    const s = lifeWorld({ place: "greek-harbor" });
    hold(s, WINE, GUARD);
    expect(factionPost(s, GUARD)).toEqual({ from: GATE, to: FIELD });
    expect(homeOf(GUARD, s)).toBe("greek-harbor");
    expect(onDuty(s, GUARD)).toBe(false);
  });
});

describe("contested sites", () => {
  const RIVAL = {
    id: "greek-corinth-house",
    name: "Medea’s house",
    members: [NURSE, "greek-story-euripides-medea-second"],
    guard: NURSE,
    posts: [
      { from: CORINTH, to: TROEZEN },
      { from: ALTAR, to: CORINTH },
    ],
    want: "greek-bread",
    forbids: WINE,
  };
  function turnOver() {
    factionData.override = [...REQUESTED, RIVAL];
    const seen = [];
    let s = lifeWorld({ place: "greek-harbor" });
    for (let i = 0; i < 6 && !s.actors[NURSE].guarding; i++) s = wait(s);
    expect(siteHolder(s, CORINTH)).toBe(DANAID);
    expect(factionPost(s, NURSE)).toEqual({ from: CORINTH, to: TROEZEN });
    expect(s.actors[NURSE].guarding).toBe(TROEZEN);
    s = reload(hold(s, WRIT, ALTAR));
    expect(factionPost(s, DANAID)).toEqual({ from: CROSSROADS, to: ALTAR });
    settleGuards(s);
    seen.push(`let go ${siteHolder(s, CORINTH)} ${exits(s, ALTAR, "vale").includes(CORINTH)}`);
    for (let i = 0; i < 80 && s.actors[NURSE].guarding !== CORINTH; i++) {
      s = wait(s);
      seen.push(`${s.turn} ${siteHolder(s, CORINTH) ?? "-"} ${s.actors[DANAID].place} ${s.actors[NURSE].place}`);
    }
    return { s, seen, save: encodeSave(s) };
  }

  it("is taken by an at-ease faction, let go when it is disturbed at home, then taken by a rival", () => {
    const { s, seen } = turnOver();
    expect(seen[0]).toBe("let go null true");
    expect(s.actors[DANAID]).toMatchObject({ place: CROSSROADS, guarding: ALTAR });
    expect(s.actors[NURSE]).toMatchObject({ place: ALTAR, guarding: CORINTH });
    expect(siteHolder(s, CORINTH)).toBe(NURSE);
    expect(placeText(s, ALTAR)).toMatch(/Medea’s Nurse guards the way to Medea’s House in Corinth for Medea’s house\.$/u);
  });

  it("keeps a site for the guard already holding it", () => {
    factionData.override = [...REQUESTED, RIVAL];
    const s = lifeWorld({ place: "greek-harbor" });
    s.actors[NURSE].place = ALTAR;
    settleGuards(s);
    expect(s.actors[DANAID].guarding).toBe(CORINTH);
    expect(s.actors[NURSE].guarding).toBeUndefined();
    expect(factionPost(s, NURSE)).toEqual({ from: CORINTH, to: TROEZEN });
  });

  it("turns over the same way twice", () => {
    const first = turnOver();
    factionData.override = null;
    const second = turnOver();
    expect(second.seen).toEqual(first.seen);
    expect(second.save).toBe(first.save);
  });
});

describe("agreement with the Theban gate", () => {
  it("keeps the authored order at the gate: the papers alone open it", () => {
    worldLife.on = false;
    try {
      const thebes = faction("greek-creons-thebes");
      expect(thebes.posts[0]).toEqual({ from: GATE, to: FIELD });
      expect(thebes.ordered).toEqual(thebes.posts.slice(1));
      const { writ, opened } = greekErrands();
      expect(writ.items[WRIT].holder).toBe("vale");
      expect(factionPass(writ, thebes, "vale")).toBe(true);
      expect(exits(writ, GATE, "vale")).not.toContain(FIELD);
      expect(exits(writ, GATE, "greek-creon")).not.toContain(FIELD);
      expect(exits(opened, GATE, "vale")).toContain(FIELD);
      hold(opened, SHOVEL, "greek-antigone");
      expect(factionPass(opened, thebes, "greek-antigone")).toBe(false);
      expect(exits(opened, GATE, "greek-antigone")).toContain(FIELD);
      expect(exits(opened, FIELD, "greek-antigone")).toContain(GATE);
    } finally {
      worldLife.on = true;
    }
  });

  it("stands the guard where the world's life gives him his post", () => {
    const s = lifeWorld({ place: GATE });
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, GATE, "greek-creon")).not.toContain(FIELD);
    expect(exits(s, GATE, GUARD)).toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Give Creon's Writ to the Gate Guard");
  });
});

describe("a save written before the guard moves", () => {
  const save = encodeSave(lifeWorld({ place: CROSSROADS }));

  it("loads as it is and plays on under the guards", () => {
    let s = decodeSave(save);
    expect(s.actors.vale.place).toBe(CROSSROADS);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(wait(s).actors[GUARD].guarding).toBe(FIELD);
    factionData.override = REQUESTED;
    s = wait(decodeSave(save));
    expect(s.actors[DANAID].guarding).toBe(CORINTH);
    s = act(s, "move", { target: ALTAR });
    expect(exits(s, ALTAR, "vale")).not.toContain(CORINTH);
    expect(decodeSave(encodeSave(s)).actors[DANAID].guarding).toBe(CORINTH);
  });
});
