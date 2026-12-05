import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { people } from "../v2/card-game/world/catalog.mjs";
import { voiced } from "../v2/card-game/world/forms.mjs";
import { CURSES } from "../v2/card-game/world/fates.mjs";

const dead = "greek-rhapsode",
  friend = "greek-market-neighbor",
  other = "greek-oedipus-guard";
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const dying = (seed = 17, trust = { [friend]: 3, vale: 1 }) => {
  const s = createWorld({ seed });
  s.actors.vale.place = "pond";
  for (const [id, value] of Object.entries(trust)) s.actors[id].trust[dead] = value;
  for (const id of Object.keys(trust)) delete s.actors[id].metTurn;
  Object.assign(s.actors[dead], {
    place: homeOf(dead, s),
    metTurn: s.turn,
    doom: { by: "fates", turn: -1, tier: 5, want: true },
  });
  return wait(s);
};
const cursed = (s) => Object.keys(s.actors).filter((id) => s.actors[id].curse);

describe("bereaved fate", () => {
  it("curses the one who trusted the dead most", () => {
    const s = dying();
    expect(s.actors[dead].fate?.state).toBe("shade");
    expect(cursed(s)).toEqual([friend]);
    expect(s.actors[friend].curse).toMatchObject({ by: dead, turn: s.actors[dead].fate.turn });
    expect(CURSES).toContain(s.actors[friend].curse.fate);
    expect(s.actors[dead].fate.mourner).toBe(friend);
  });

  it("lands at the next want met, not before", () => {
    let s = dying();
    s.actors[friend].curse.fate = "mute";
    s = wait(s);
    expect(s.actors[friend].curse.landed).toBeUndefined();
    expect(voiced(s, friend, people[friend]).expression).toBeUndefined();
    s.actors[friend].metTurn = s.turn;
    s = wait(s);
    expect(s.actors[friend].curse.landed).toBe(s.turn);
    expect(voiced(s, friend, people[friend]).expression).toBe("emoji");
  });

  it("a death curse becomes a doom at the next want met", () => {
    let s = dying();
    s.actors[friend].curse.fate = "death";
    s.actors[friend].metTurn = s.turn;
    s = wait(s);
    expect(s.actors[friend].doom).toBeUndefined();
    s.actors[friend].metTurn = s.turn;
    s = wait(s);
    expect(s.actors[friend].doom).toMatchObject({ by: dead, want: true });
  });

  it("is seeded and repeatable, and breaks ties by seed", () => {
    expect(dying(5).actors[friend].curse).toEqual(dying(5).actors[friend].curse);
    const fates = new Set([...Array(24).keys()].map((seed) => dying(seed).actors[friend].curse.fate));
    expect(fates.size).toBeGreaterThan(1);
    const tie = { [friend]: 2, [other]: 2 };
    const picks = [...Array(12).keys()].map((seed) => cursed(dying(seed, tie)));
    expect(picks.every((ids) => ids.length === 1)).toBe(true);
    expect(cursed(dying(3, tie))).toEqual(picks[3]);
    expect(new Set(picks.flat()).size).toBe(2);
  });

  it("curses nobody when nobody trusted the dead", () => {
    const s = dying(17, {});
    expect(s.actors[dead].fate?.state).toBe("shade");
    expect(cursed(s)).toEqual([]);
    expect(s.actors[dead].fate.mourner).toBeNull();
  });

  it("never exiles, maddens or mutes a player avatar", () => {
    const fates = [...Array(24).keys()].map((seed) => dying(seed, { vale: 3 }).actors.vale.curse.fate);
    expect(fates.some((fate) => ["exile", "mad", "mute"].includes(fate))).toBe(false);
  });
});
