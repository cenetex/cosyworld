import { describe, expect, it } from "vitest";
import { HEARD_FROM, SEEN_SPAN, heardWant, restless } from "../v2/card-game/world/rumours.mjs";
import { SEEN_TURNS, enableMotives } from "../v2/card-game/motives.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { play } from "../v2/card-game/rules.mjs";

const DAY = 48;
const resident = (extra = {}) => ({ place: "glade", trust: {}, xp: 0, want: null, ...extra });
const api = () => ({
  player: (id) => id === "p",
  active: () => true,
  gone: () => false,
  worldOf: () => "w1",
  kindOf: (id) => (["cup", "bell"].includes(id) ? "item" : "person"),
  valueOf: () => 2,
  thick: () => null,
});
// A watcher, a, saw the player ask for the cup; x holds it on the hill.
function watched(extra = {}) {
  const s = {
    turn: 0, run: { seed: 7 }, log: [], items: { cup: { holder: "x" }, bell: { holder: "x" } },
    actors: {
      x: resident({ place: "hill" }),
      a: resident({ trust: { p: 1 } }),
      p: resident(),
      ...extra,
    },
  };
  while (restless(s, "a")) s.turn += DAY;
  s.motives = { seen: { a: [{ other: "p", item: "cup", turn: s.turn }] } };
  return s;
}

describe("a want seen in the room", () => {
  it("passes to a resident who watched someone it trusts show it, a player included", () => {
    const s = watched();
    expect(heardWant(structuredClone(s), "a", api())).toMatchObject({ kind: "item", target: "cup", from: HEARD_FROM });
    delete s.motives;
    expect(heardWant(s, "a", api())).toBeNull();
  });

  it("lapses after a game day, as a thing's seen worth does", () => {
    expect(SEEN_SPAN).toBe(SEEN_TURNS);
    const s = watched();
    s.motives.seen.a[0].turn = s.turn - SEEN_SPAN;
    expect(heardWant(s, "a", api())).toBeNull();
  });

  it("does not pass from someone the watcher no longer trusts", () => {
    const s = watched();
    s.actors.a.trust.p = 0;
    expect(heardWant(s, "a", api())).toBeNull();
  });

  it("is held back once a third of the world already took the same heard want", () => {
    const thin = { kind: "item", target: "cup", since: 0, refusals: 0, from: HEARD_FROM };
    const s = watched({ b: resident({ want: thin }), c: resident({ want: { ...thin } }) });
    expect(heardWant(structuredClone(s), "a", api())).toBeNull();
    s.actors.c.want = null;
    expect(heardWant(s, "a", api())).toMatchObject({ target: "cup" });
  });

  it("never rewrites a player's own want", () => {
    const world = enableMotives(createWorld());
    for (const id of ["keeper", "moth"]) {
      world.actors[id].place = "station";
      world.actors[id].trust.vale = 1;
    }
    const before = structuredClone(world.actors.vale.want ?? null);
    const result = play(world, cardPlay(world, ["oil"]).action, world.revision);
    expect(result.ok, result.error).toBe(true);
    const after = result.state;
    expect(after.motives.seen.moth.some((m) => m.other === "vale" && m.item === "oil")).toBe(true);
    expect(after.motives.seen.vale).toBeUndefined();
    expect(after.actors.vale.want ?? null).toEqual(before);
  });
});
