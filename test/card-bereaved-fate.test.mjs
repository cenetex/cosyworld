import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { people } from "../v2/card-game/world/catalog.mjs";
import { voiced } from "../v2/card-game/world/forms.mjs";
import { CURSES } from "../v2/card-game/world/fates.mjs";
import { packPeople, packPlaces } from "../v2/card-game/pack-registry.mjs";
import { foresight } from "../v2/card-game/world/prophecy.mjs";
import { curseOf, cursed, deliver, fateAvatarFor, setFate } from "./fixtures/fate-stacks.mjs";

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

describe("bereaved fate", () => {
  it("gives the matching Fate a card for the one who trusted the dead most", () => {
    const s = dying();
    expect(s.actors[dead].fate?.state).toBe("shade");
    expect(cursed(s)).toEqual([friend]);
    const card = curseOf(s, friend);
    expect(card).toMatchObject({ by: dead, turn: s.actors[dead].fate.turn });
    expect(CURSES).toContain(card.fate);
    expect(s.actors[fateAvatarFor(card.fate)].fateStack).toContainEqual(card);
    expect(s.actors[friend].curses).toBeUndefined();
    expect(s.actors[dead].fate.mourner).toBe(friend);
  });

  it("takes hold only when the card is handed over", () => {
    let s = dying();
    setFate(s, friend, "mute");
    s.actors[friend].metTurn = s.turn;
    s = wait(s);
    expect(s.actors[friend].curses).toBeUndefined();
    expect(voiced(s, friend, people[friend]).expression).toBeUndefined();
    deliver(s, friend);
    expect(s.actors[friend].curses.mute.turn).toBe(s.turn);
    expect(s.actors[friend].fateCards.mute).toBe(s.turn);
    expect(voiced(s, friend, people[friend]).expression).toBe("movement");
  });

  it("a death card becomes a doom when handed over", () => {
    const s = dying();
    setFate(s, friend, "death");
    expect(s.actors[friend].doom).toBeUndefined();
    deliver(s, friend);
    expect(s.actors[friend].doom).toMatchObject({ by: dead, want: true, turn: s.turn });
  });

  it("a death card shows in a prophet's foresight, before and after it passes", () => {
    const prophet = Object.keys(packPeople).find((id) => packPeople[id].prophesies);
    const line = `I know ${friend} will die at home once they have what they want.`;
    const s = dying();
    setFate(s, friend, "mute");
    expect(foresight(s, prophet, (id) => id)).not.toContain(line);
    setFate(s, friend, "death");
    expect(foresight(s, prophet, (id) => id)).toContain(line);
    expect(foresight(s, friend, (id) => id)).toEqual([]);
    deliver(s, friend);
    expect(s.actors[friend].doom).toMatchObject({ by: dead });
  });

  it("is seeded and repeatable, and breaks ties by seed", () => {
    expect(curseOf(dying(5), friend)).toEqual(curseOf(dying(5), friend));
    const fates = new Set([...Array(24).keys()].map((seed) => curseOf(dying(seed), friend).fate));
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
    const fates = new Set([...Array(40).keys()].map((seed) => curseOf(dying(seed, { vale: 3 }), "vale").fate));
    expect([...fates].sort()).toEqual([...CURSES].sort());
  });

  it.each([["mute", "movement"], ["raving", "emoji"]])(
    "uses the %s expression after its card passes, including saved curses",
    (fate, expression) => {
      const s = dying(17, { vale: 3 });
      setFate(s, "vale", fate);
      expect(voiced(s, "vale", people.vale).expression).toBeUndefined();
      deliver(s, "vale");
      const loaded = decodeSave(encodeSave(s));
      expect(voiced(loaded, "vale", people.vale).expression).toBe(expression);
    },
  );

  it("keeps the six card names distinct", () => {
    expect(CURSES).toEqual(["blind", "death", "mute", "exile", "raving", "mad"]);
  });

  const landOnVale = (fate, trust) => {
    const s = dying(17, { vale: 3 });
    Object.assign(s.actors.vale, { place: "greek-harbor", visited: ["greek-harbor"] });
    Object.assign(s.actors.vale.trust, trust);
    setFate(s, "vale", fate);
    deliver(s, "vale");
    expect(s.actors.vale.curses[fate].turn).toBe(s.turn);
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
