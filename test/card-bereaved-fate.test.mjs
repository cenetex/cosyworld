import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { people } from "../v2/card-game/world/catalog.mjs";
import { voiced } from "../v2/card-game/world/forms.mjs";
import { CURSES } from "../v2/card-game/world/fates.mjs";
import { packPeople, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { foresight } from "../v2/card-game/world/prophecy.mjs";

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
    expect(voiced(s, friend, people[friend]).expression).toBe("movement");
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

  it("a death curse shows in a prophet's foresight, before and after it lands", () => {
    const prophet = Object.keys(packPeople).find((id) => packPeople[id].prophesies);
    const line = `I know ${friend} will die at home once they have what they want.`;
    let s = dying();
    s.actors[friend].curse.fate = "mute";
    expect(foresight(s, prophet, (id) => id)).not.toContain(line);
    s.actors[friend].curse.fate = "death";
    expect(foresight(s, prophet, (id) => id)).toContain(line);
    expect(foresight(s, friend, (id) => id)).toEqual([]);
    s = wait(s);
    s.actors[friend].metTurn = s.turn;
    s = wait(s);
    expect(s.actors[friend].doom).toMatchObject({ by: dead });
    expect(foresight(s, prophet, (id) => id)).toContain(line);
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

  it("can give a player avatar any of the six fates", () => {
    const fates = new Set([...Array(40).keys()].map((seed) => dying(seed, { vale: 3 }).actors.vale.curse.fate));
    expect([...fates].sort()).toEqual([...CURSES].sort());
  });

  it.each([["mute", "movement"], ["raving", "emoji"], ["unbelieved", "emoji"]])(
    "uses the %s expression after its curse lands, including saved curses",
    (fate, expression) => {
      let s = dying(17, { vale: 3 });
      s.actors.vale.curse.fate = fate;
      expect(voiced(s, "vale", people.vale).expression).toBeUndefined();
      s = wait(s);
      s.actors.vale.metTurn = s.turn;
      s = wait(s);
      const loaded = decodeSave(encodeSave(s));
      expect(voiced(loaded, "vale", people.vale).expression).toBe(expression);
    },
  );

  it("keeps the six card names distinct", () => {
    expect(CURSES).toEqual(["blind", "death", "mute", "exile", "raving", "mad"]);
  });

  const landOnVale = (fate, trust) => {
    let s = dying(17, { vale: 3 });
    Object.assign(s.actors.vale, { place: "greek-harbor", visited: ["greek-harbor"] });
    Object.assign(s.actors.vale.trust, trust);
    s.actors.vale.curse.fate = fate;
    s = wait(s);
    s.actors.vale.metTurn = s.turn;
    s = wait(s);
    expect(s.actors.vale.curse.landed).toBe(s.turn);
    expect(() => validateWorld(s)).not.toThrow();
    return s;
  };

  it("exiles a player avatar to a strange place in the pack where it stands", () => {
    const s = landOnVale("exile", {});
    const exile = s.actors.vale.exile;
    expect(packPlaces[exile]?.packId).toBe(packPlaces["greek-harbor"].packId);
    expect(exile).not.toBe("greek-harbor");
    expect(homeOf("vale", s)).toBe(exile);
  });

  it("turns a mad player avatar's want on the friend it trusts most", () => {
    const s = landOnVale("mad", { [friend]: 3, [other]: 1 });
    expect(s.actors.vale.want).toMatchObject({ kind: "person", target: friend, step: { verb: "attack" } });
  });
});
