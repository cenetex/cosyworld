import { describe, expect, it } from "vitest";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { beginHistory, historyOf } from "../v2/card-game/world/history.mjs";
import { levelOf } from "../v2/card-game/want.mjs";
import { doomDue } from "../v2/card-game/world/prophecy.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import recorded from "../v2/card-game/world-history.json" with { type: "json" };
import { DAY_TURNS } from "../v2/card-game/resident-home.mjs";
import { changes, HISTORY_DAYS, HISTORY_SEEDS, refusal, runHistory, startWorld } from "../v2/scripts/world-history.mjs";

const RESIDENT = "whiskerwind";
const thebes = Object.keys(packDefinition("greek-drama").avatars);
const authored = (s, id) => {
  const { place, want, trust } = s.actors[id];
  return { place, want, trust };
};
const CREON = "greek-creon";
const lived = (start, edit) => {
  const end = structuredClone(start);
  end.turn = end.revision = 2 * DAY_TURNS;
  end.eventSeq = start.eventSeq + 3;
  edit(end);
  return end;
};
const deed = (seq, text, witnesses = [RESIDENT]) =>
  ({ seq, turn: 1, verb: "ring", text, mentions: [], witnesses, landmark: false, private: false });

describe("a new world begins with history", () => {
  it("keeps each seed at both ages, including histories with expired sightings", () => {
    const ages = HISTORY_DAYS.map((days) => days * DAY_TURNS);
    expect(recorded.worlds.map(({ seed, turns }) => [seed, turns])).toEqual(
      HISTORY_SEEDS.flatMap((seed) => ages.map((turns) => [seed, turns])),
    );
  });

  it("starts public morning visits in play while leaving prehistory crossings untouched", () => {
    const opening = startWorld(11);
    const { end } = runHistory(structuredClone(opening), 1);
    expect(end.crossings).toEqual(opening.crossings);
    const wait = legalActions(opening).find((action) => action.kind === "wait" && !action.sleep && !action.guards);
    const live = play(opening, wait);
    expect(live.ok).toBe(true);
    expect(live.state.actors["solar-flit"].place).toBe("greek-divine-heights");
  });

  it("applies the kept changes, starts its clock there and keeps only the opening's lines", () => {
    const start = startWorld(5);
    start.actors[RESIDENT].dwellUntil = 1;
    const end = lived(start, (s) => {
      s.actors[RESIDENT].xp = 6;
      s.actors[RESIDENT].want = null;
      delete s.actors[RESIDENT].dwellUntil;
      (s.placeMemory["forest-garden"] ??= []).push(deed(start.eventSeq, "World: Whiskerwind sings."));
    });
    const world = beginHistory(structuredClone(start), changes(start, end, new Set()));
    expect(world.turn).toBe(2 * DAY_TURNS);
    expect(world.began).toBe(world.turn);
    expect(world.actors[RESIDENT].xp).toBe(6);
    expect(world.actors[RESIDENT].want).toBe(null);
    expect(world.actors[RESIDENT]).not.toHaveProperty("dwellUntil");
    expect(world.placeMemory["forest-garden"].at(-1).text).toBe("World: Whiskerwind sings.");
    expect(world.log.map((e) => e.text)).toEqual(start.log.map((e) => e.text));
    expect(world.log.every((e) => e.turn === world.turn)).toBe(true);
    expect(() => validateWorld(world)).not.toThrow();
  });

  it("forgets what happened in the player's own scene", () => {
    const start = startWorld(5);
    const seq = start.eventSeq;
    const end = lived(start, (s) => {
      (s.placeMemory["forest-garden"] ??= []).push(deed(seq, "World: Vale waits one turn."));
    });
    expect(changes(start, end, new Set([seq])).some(([path]) => path[0] === "placeMemory")).toBe(false);
  });

  it("leaves Thebes as it was authored", () => {
    const start = startWorld(5);
    const end = lived(start, (s) => {
      s.actors[CREON].xp += 6;
      s.actors[CREON].place = "greek-well";
      s.actors[CREON].want = null;
      s.actors["greek-guard"].trust["greek-antigone"] = 3;
    });
    const world = beginHistory(structuredClone(start), changes(start, end, new Set()));
    expect(authored(world, CREON)).toEqual(authored(start, CREON));
    expect(world.actors["greek-guard"].trust).toEqual(start.actors["greek-guard"].trust);
    expect(
      refusal(start, lived(start, (s) => (s.actors[RESIDENT].trust[CREON] = 2)), new Set()),
    ).toBe(`history changed trust in ${CREON}`);
  });

  it("refuses a history that touches the player's start", () => {
    const start = startWorld(5);
    const cases = [
      [(s) => (s.items.lamp.holder = RESIDENT), "history moved lamp"],
      [(s) => (s.actors.vale.xp = 3), "history changed vale"],
      [(s) => (s.actors[RESIDENT].trust.moth = 2), "history changed trust in moth"],
      [(s) => (s.opening.crossed = true), "history changed opening"],
    ];
    for (const [edit, reason] of cases)
      expect(refusal(start, lived(start, edit), new Set())).toBe(reason);
    expect(refusal(start, lived(start, (s) => (s.actors[RESIDENT].xp = 6)), new Set())).toBe(null);
  });

  it("carries a resident's story phase into the opening", () => {
    const start = startWorld(5);
    const end = lived(start, s => { s.shapes = { badger: { phase: 1, base: 3, beats: 0 } }; });
    expect(refusal(start, end, new Set())).toBe(null);
    const restored = beginHistory(structuredClone(start), changes(start, end, new Set()));
    expect(restored.shapes).toEqual(end.shapes);
  });

  it("gives an asked-for world its history and leaves the player's start as it was", () => {
    const fresh = dispatchShared({ op: "create", seed: 4242 }).world;
    const world = dispatchShared({ op: "create", seed: 4242, history: true }).world;
    expect(fresh.turn).toBe(0);
    expect(fresh).not.toHaveProperty("began");
    expect(world.began).toBe(world.turn);
    expect(world.turn % DAY_TURNS).toBe(0);
    for (const id of humanAvatarIds) expect(world.actors[id].place).toBe(fresh.actors[id].place);
    expect(world.actors.vale.xp ?? 0).toBe(fresh.actors.vale.xp ?? 0);
    expect(world.opening).toEqual(fresh.opening);
    expect(world.items.lamp).toEqual(fresh.items.lamp);
    expect(world.log.map((e) => e.text)).toEqual(fresh.log.map((e) => e.text));
    const keys = (s) => legalActions(s, "vale").map((a) => a.key).sort();
    expect(keys(world)).toEqual(keys(fresh));
  });

  it("moves Thebes tiers and fates but keeps its authored wants, places and trust", () => {
    const start = startWorld(5);
    const id = thebes.find((k) => start.actors[k] && levelOf(start, k) < 6);
    const friend = thebes.find((k) => k !== id && start.actors[k]);
    const doom = { by: friend, turn: 30, tier: 0, want: true };
    const end = lived(start, (s) => {
      Object.assign(s.actors[id], { xp: 60, level: 11, doom, exile: null, form: 0 });
      s.actors[id].place = "forest-garden";
      s.actors[id].want = null;
      s.actors[id].trust = { ...s.actors[id].trust, [friend]: 4 };
    });
    const world = beginHistory(structuredClone(start), changes(start, end, new Set()));
    expect(world.actors[id]).toMatchObject({ xp: 60, level: 11, exile: null, form: 0 });
    expect(world.actors[id].doom).toMatchObject({ by: friend, want: true, turn: world.turn });
    expect(levelOf(world, id)).toBeGreaterThan(levelOf(start, id));
    expect(authored(world, id)).toEqual(authored(start, id));
  });

  it("picks one history per seed, so a seed always begins the same way", () => {
    const worlds = [{ turns: 1 }, { turns: 2 }, { turns: 3 }];
    expect(historyOf({ run: { seed: 7 } }, worlds)).toBe(worlds[1]);
    expect(historyOf({}, worlds)).toBe(worlds[0]);
    expect(historyOf({ run: { seed: 7 } }, [])).toBe(null);
    const create = () => dispatchShared({ op: "create", seed: 4243, history: true }).world;
    expect(create()).toEqual(create());
  });

  it("lets worlds open at different tiers while Thebes starts as authored", () => {
    expect(new Set(recorded.worlds.map((w) => w.turns)).size).toBeGreaterThan(1);
    const longest = recorded.worlds.indexOf(recorded.worlds.reduce((a, b) => (b.turns > a.turns ? b : a)));
    const seed = recorded.worlds.length * 100 + longest;
    const fresh = dispatchShared({ op: "create", seed }).world;
    const world = dispatchShared({ op: "create", seed, history: true }).world;
    expect(world.turn).toBe(recorded.worlds[longest].turns);
    const cast = thebes.filter((id) => fresh.actors[id]);
    expect(cast.some((id) => levelOf(world, id) > levelOf(fresh, id))).toBe(true);
    for (const id of cast) expect(authored(world, id)).toEqual(authored(fresh, id));
  });

  it("lays dooms in history but lands none until players enter", () => {
    const start = startWorld(5);
    const end = lived(start, (s) => {
      Object.assign(s.actors[RESIDENT], {
        metTurn: s.turn - 1,
        doom: { by: CREON, turn: 10, tier: 0, want: true },
      });
    });
    const world = beginHistory(structuredClone(start), changes(start, end, new Set()));
    expect(doomDue(world, RESIDENT, levelOf)).toBe(false);
    const died = lived(start, (s) => (s.actors[RESIDENT].fate = { state: "shade", place: s.actors[RESIDENT].place, turn: 9 }));
    expect(refusal(start, died, new Set())).toBe(`history landed a death for ${RESIDENT}`);
  });

  it("begins every recorded history with nobody dead or due to die", () => {
    recorded.worlds.forEach((_, seed) => {
      const fresh = dispatchShared({ op: "create", seed }).world;
      const world = dispatchShared({ op: "create", seed, history: true }).world;
      for (const id of Object.keys(world.actors)) {
        expect(world.actors[id].fate).toEqual(fresh.actors[id]?.fate);
        expect(doomDue(world, id, levelOf)).toBe(false);
      }
    });
  });
});
