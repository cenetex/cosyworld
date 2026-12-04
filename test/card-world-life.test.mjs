// Rules 264, world life: residents keep a home, walk toward their wants by
// day, walk home and sleep at night, and walk home when displaced. The world
// stays deterministic and cheap.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  exits,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import {
  DAY_TURNS,
  OFFSTAGE_STEPS,
  hops,
  inRange,
  homeOf,
  rangeOf,
} from "../v2/card-game/resident-home.mjs";
import { entityActive, packPeople } from "../v2/card-game/pack-registry.mjs";
import { lifeWorld, reload, wait, waitUntil } from "./helpers/world-life.mjs";

const GUARD = "greek-guard",
  GATE = "greek-gate";
const until = (s, done, limit = 12) => {
  for (let i = 0; i < limit && !done(s); i++) s = wait(s);
  return s;
};
const wants = (s, id, kind, target) => {
  s.actors[id].want = { kind, target, since: s.turn, refusals: 0 };
  delete s.actors[id].dwellUntil;
};

describe("home and roaming", () => {
  it("reads home and roaming from pack data", () => {
    const s = lifeWorld();
    expect(rangeOf(s, GUARD)).toBe(0);
    expect(rangeOf(s, "oak")).toBe(0);
    expect(rangeOf(s, "greek-colonus-keeper")).toBe(0);
    expect(rangeOf(s, "greek-elder")).toBe(Infinity);
    expect(rangeOf(s, "greek-creon")).toBe(Infinity);
    expect(rangeOf(s, "greek-rhapsode")).toBe(Infinity);
    expect(rangeOf(s, "moth")).toBe(Infinity);
    expect(rangeOf(s, "vale")).toBe(null);
    expect(homeOf(GUARD)).toBe(GATE);
    expect(inRange(s, "greek-elder", "greek-harbor")).toBe(true);
    expect(inRange(s, GUARD, "greek-well")).toBe(false);
  });

  it("walks on toward a far want by day, and stays where it arrives", () => {
    let s = lifeWorld({ turn: DAY_TURNS + 6, place: "greek-harbor" });
    wants(s, "greek-elder", "place", "greek-courtyard");
    wants(s, "greek-creon", "place", "greek-harbor");
    s = until(reload(s), (w) => w.actors["greek-elder"].place !== "greek-well");
    expect(s.actors["greek-elder"].place).toBe("greek-courtyard");
    s = until(s, (w) => w.actors["greek-creon"].place === "greek-courtyard", 18);
    expect(s.actors["greek-creon"].place).toBe("greek-courtyard");
    expect(s.actors["greek-elder"].dwellUntil).toBeGreaterThan(DAY_TURNS + 24);
    s = waitUntil(s, DAY_TURNS + 23);
    expect(s.actors["greek-elder"].place).toBe("greek-courtyard");
  });

  it("walks home at bedtime and sleeps there", () => {
    let s = lifeWorld({ turn: DAY_TURNS + 20, place: "greek-harbor" });
    s.actors["greek-elder"].place = "greek-courtyard";
    delete s.actors["greek-elder"].dwellUntil;
    s = waitUntil(reload(s), DAY_TURNS + 32);
    expect(s.actors["greek-elder"].place).toBe(homeOf("greek-elder"));
    expect(s.actors["greek-elder"].sleeping).toBeTruthy();
  });

  it("meets a want to talk when two residents end in one place off-stage", () => {
    let s = lifeWorld({ turn: 2 * DAY_TURNS + 6, place: "greek-harbor" });
    s.actors["greek-ismene"].place = "greek-well";
    s.actors["greek-creon"].dwellUntil = s.turn + 20;
    wants(s, "greek-ismene", "person", "greek-creon");
    const xp = s.actors["greek-ismene"].xp;
    s = until(reload(s), (w) => w.actors["greek-ismene"].place !== "greek-well");
    expect(s.actors["greek-ismene"].place).toBe("greek-palace");
    expect(s.actors["greek-ismene"].xp).toBe(xp + 1);
    expect(s.actors["greek-ismene"].talked).toContain("greek-creon");
    expect(
      s.log.some(
        (e) =>
          e.verb === "want_met" &&
          e.actorId === "greek-ismene" &&
          e.targetId === "greek-creon",
      ),
    ).toBe(true);
    // No speech: the meeting is a rules fact only.
    expect(s.log.some((e) => e.kind === "dialogue")).toBe(false);
  });

  it("walks a pushed resident home one step a turn, even off-stage", () => {
    let s = lifeWorld({ place: "greek-palace" });
    s.actors["greek-creon"].place = "greek-courtyard";
    s.actors["greek-creon"].homeward = true;
    s = reload(s);
    s = wait(s);
    // The forecourt lies beyond the well (Greek revision 19).
    expect(s.actors["greek-creon"].place).toBe("greek-well");
    expect(s.actors["greek-creon"].homeward).toBe(true);
    // Each step is a move of its own, so it waits out its stay (rules 133).
    s = waitUntil(s, s.actors["greek-creon"].dwellUntil - 1);
    expect(s.actors["greek-creon"].place).toBe("greek-well");
    s = wait(s);
    expect(s.actors["greek-creon"].place).toBe("greek-palace");
    expect(s.actors["greek-creon"].homeward).toBeUndefined();
  });

  it("caps the off-stage steps of one play", () => {
    let s = lifeWorld({ place: "greek-harbor" });
    const away = Object.keys(packPeople).filter(
      (id) =>
        entityActive(s, id) &&
        rangeOf(s, id) === Infinity &&
        exits(s, homeOf(id), id).length,
    );
    for (const id of away) {
      s.actors[id].place = exits(s, homeOf(id), id)[0];
      s.actors[id].homeward = true;
    }
    s = reload(s);
    const before = structuredClone(s);
    s = wait(s);
    const moved = away.filter(
      (id) => s.actors[id].place !== before.actors[id].place,
    );
    expect(moved.length).toBeLessThanOrEqual(OFFSTAGE_STEPS);
    expect(moved.length).toBeGreaterThan(0);
    // One step each: everyone is home again, and nobody walks on.
    expect(moved.every((id) => s.actors[id].place === homeOf(id))).toBe(true);
  });
});

describe("world life is deterministic and cheap", () => {
  it("uses no clock and no random number", () => {
    for (const file of ["home", "sleep", "guard"]) {
      const source = readFileSync(`v2/card-game/resident-${file}.mjs`, "utf8");
      expect(source).not.toMatch(/Date|Math\.random|performance/u);
    }
  });

  // A seeded walk of random plays across many dawns and dusks, reloading as
  // it goes: no play throws, every save is valid, and a replay agrees.
  for (const seed of [2])
    it(`fuzzes random plays, light changes and reloads (seed ${seed})`, () => {
      let state = seed * 2654435761;
      const next = (n) => {
        state = (Math.imul(state ^ (state >>> 15), 2246822507) + 1) >>> 0;
        return state % n;
      };
      let s = lifeWorld({ seed, turn: DAY_TURNS - 4, place: GATE });
      const keys = [];
      for (let i = 0; i < 160; i++) {
        const plays = legalActions(s).filter(
          (a) => !["focus", "drop"].includes(a.kind) || a.item,
        );
        const pick = plays[next(plays.length)];
        const done = play(s, pick, s.revision);
        expect(done.ok, done.error).toBe(true);
        keys.push(pick.key);
        s = done.state;
        expect(() => validateWorld(structuredClone(s))).not.toThrow();
        if (next(5) === 0) s = reload(s);
      }
      expect(s.turn).toBeGreaterThan(DAY_TURNS + 24);
      let again = lifeWorld({ seed, turn: DAY_TURNS - 4, place: GATE });
      for (const key of keys) {
        const done = play(again, { key }, again.revision);
        expect(done.ok, done.error).toBe(true);
        again = done.state;
      }
      expect(again).toEqual(reload(s));
    }, 120_000);

  it("keeps the slowest play of a busy world well inside the budget", () => {
    // Every resident away from home and walking, played through dusk.
    let s = lifeWorld({ turn: 3 * DAY_TURNS + 18, place: "greek-harbor" });
    for (const id of Object.keys(packPeople)) {
      const range = rangeOf(s, id);
      const out =
        entityActive(s, id) && range > 0 && exits(s, homeOf(id), id)[0];
      if (out) s.actors[id].place = out;
    }
    s = reload(s);
    let slowest = 0;
    for (let i = 0; i < 12; i++) {
      const plays = legalActions(s);
      const pick = plays.find((a) => a.kind === "wait" && !a.sleep);
      const t = performance.now();
      s = play(s, pick, s.revision).state;
      slowest = Math.max(slowest, performance.now() - t);
    }
    // Half of QuickJS's 2 s deadline, with room for a loaded test machine.
    expect(slowest).toBeLessThan(1000);
  });
});
