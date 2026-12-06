import { afterEach, describe, expect, it } from "vitest";
import { addLog, createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { hub, packDefinition, packPeople, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { newWant, levelFor } from "../v2/card-game/want.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { validExpression } from "../v2/card-game/expression.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { people } from "../v2/card-game/world/catalog.mjs";
import { voiced } from "../v2/card-game/world/forms.mjs";
import { talkKnowledge } from "../v2/card-game/world/talk-knowledge.mjs";
import { WELL_TRAVELLED } from "../v2/card-game/world/fates.mjs";

const resident = "greek-rhapsode",
  friend = "greek-market-neighbor",
  pack = packPeople[resident].packId,
  home = "greek-harbor";
const original = structuredClone(packPeople[resident]);
const restore = () => {
  for (const key of Object.keys(packPeople[resident])) delete packPeople[resident][key];
  Object.assign(packPeople[resident], structuredClone(original));
};
const portrait = packPeople[resident].portrait;
const atLevel = (min) => [{ kind: "level", actor: resident, min }];
const author = (form) =>
  Object.assign(packPeople[resident], { home, poses: [{ portrait, requires: atLevel(3), ...form }] });
const banked = () => {
  const s = createWorld({ seed: 17 });
  s.actors.vale.place = "pond";
  const xp = [...Array(40).keys()].find((n) => levelFor(n) === 3);
  Object.assign(s.actors[resident], { place: home, xp, level: 2, want: newWant("place", "greek-well", 0) });
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};

describe("tier fates", () => {
  afterEach(restore);

  it("a raving form speaks only in the emoji voice", () => {
    author({ expression: "emoji" });
    const before = banked();
    expect(voiced(before, resident, people[resident]).expression).toBeUndefined();
    const s = wait(before);
    const voice = voiced(s, resident, people[resident]);
    expect(voice.expression).toBe("emoji");
    expect(validExpression(voice, "I sing of the war.")).toBe(false);
    expect(validExpression(voice, "🌙 ✨")).toBe(true);
    s.actors.vale.place = home;
    s.packs[pack].met[resident] = s.turn;
    const talk = legalActions(s).find((a) => a.kind === "talk" && a.target === resident);
    expect(narrativeContext(play(s, talk).state, talk).entities.find((e) => e.id === resident)?.expression).toBe("emoji");
  });

  it("an unbelieved form passes on no knowledge facts", () => {
    const told = (form) => {
      author(form);
      const s = wait(banked());
      s.actors.vale.place = home;
      addLog(s, "World", "The Bard saw a ship burn at the harbor.", {
        kind: "action", verb: "give", actorId: resident, locationId: home, cast: [resident], witnesses: [resident],
      });
      s.turn += 1;
      talkKnowledge(s, { kind: "talk", actor: "vale", target: resident }, { seq: ++s.eventSeq, turn: s.turn }, null, addLog);
      return s.knowledge.pending.some((p) => p.speaker === resident);
    };
    expect(told({ seed: "The Bard, still believed." })).toBe(true);
    expect(told({ unbelieved: true })).toBe(false);
  });

  it("an exile gets a seeded home where nobody knows them, and a well-travelled one wanders", () => {
    author({ exile: true });
    const s = wait(banked());
    const exile = s.actors[resident].exile;
    expect(packPlaces[exile]?.packId).toBe(pack);
    expect(exile).not.toBe(home);
    expect(homeOf(resident, s)).toBe(exile);
    expect(wait(banked()).actors[resident].exile).toBe(exile);
    const travelled = banked();
    travelled.actors[resident].visited = Object.keys(packPlaces).filter((p) => packPlaces[p].packId === pack).slice(0, WELL_TRAVELLED);
    const wanderer = wait(travelled);
    expect(wanderer.actors[resident].exile).toBeNull();
    expect(homeOf(resident, wanderer)).toBeNull();
  });

  it("a mad form lays the Mad curse once, which lifts when the friend carries Death", () => {
    author({ curses: ["mad"] });
    const before = banked();
    Object.assign(before.actors[resident].trust, { vale: 1, [friend]: 3 });
    before.actors[friend].place = "greek-well";
    let s = wait(before);
    const a = () => s.actors[resident];
    expect(a().curses.mad).toMatchObject({ by: resident, turn: s.turn });
    expect(a().fateCards.mad).toBe(s.turn);
    expect(a().want).toMatchObject({ kind: "person", target: friend, step: { verb: "attack" } });
    s.actors[friend].doom = { by: "vale", turn: s.turn, tier: 1, want: true };
    s = wait(s);
    expect(a().curses?.mad).toBeUndefined();
    expect(a().fateCards?.mad).toBeUndefined();
    for (let i = 0; i < 3; i++) s = wait(s);
    expect(a().form).toBe(0);
    expect(a().curses?.mad).toBeUndefined();
  });

  it("a mad form turns its want on the friend it trusts most, and fights them", () => {
    author({ curses: ["mad"] });
    const before = banked();
    Object.assign(before.actors[resident].trust, { vale: 1, [friend]: 3 });
    before.actors[friend].place = before.actors.vale.place = home;
    let s = wait(before);
    expect(s.actors[resident].want).toMatchObject({ kind: "person", target: friend, step: { verb: "attack" } });
    for (let i = 0; i < 8 && !s.log.some((e) => e.verb === "attack" && e.actorId === resident); i++) s = wait(s);
    expect(s.log.some((e) => e.verb === "threaten" && e.actorId === resident && e.targetId === friend)).toBe(true);
    expect(s.log.some((e) => e.verb === "attack" && e.actorId === resident && e.targetId === friend)).toBe(true);
  });

  it("checks the fate keys in the pack schema", () => {
    const definition = structuredClone(packDefinition(pack));
    const problems = () =>
      packProblems(definition, hub, Object.keys(packPlaces), Object.keys(packThings)).filter((p) => /rhapsode/u.test(p));
    const person = definition.avatars[resident];
    const form = (keys) => (person.poses = [{ portrait, requires: atLevel(3), ...keys }]);
    form({ expression: "emoji", exile: true, unbelieved: true, curses: ["mad"] });
    expect(problems()).toEqual([]);
    for (const bad of [{ expression: "speech" }, { mad: true }, { curses: [] }, { curses: ["mad", "mad"] }, { exile: true, home }]) {
      form(bad);
      expect(problems().length).toBeGreaterThan(0);
    }
  });
});
