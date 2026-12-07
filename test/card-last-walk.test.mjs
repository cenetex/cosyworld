import { afterEach, describe, expect, it } from "vitest";
import { laid } from "./fixtures/fate-stacks.mjs";
import { createWorld, legalActions, play, validateWorld } from "../v2/card-game/world.mjs";
import { hub, packDefinition, packPeople, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { levelFor, levelHome, levelOf, levelReturnHome, newWant } from "../v2/card-game/want.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { movesTo, reachable } from "../v2/card-game/world/routing.mjs";
import { fateTraits } from "../v2/card-game/world/forms.mjs";
import { farthestPlace } from "../v2/card-game/world/last-walk.mjs";
import { fateFits, handOver, layFate } from "../v2/card-game/world/fate-cards.mjs";
import { exits } from "../v2/card-game/world/geography.mjs";

const walker = "greek-rhapsode",
  pack = packPeople[walker].packId,
  home = "greek-harbor";
const original = structuredClone(packPeople[walker]);
const restore = () => {
  for (const key of Object.keys(packPeople[walker])) delete packPeople[walker][key];
  Object.assign(packPeople[walker], structuredClone(original));
};
const lastForm = { senses: ["blind"], expression: "emoji", unbelieved: true, exile: true, curses: ["mad"], lastWalk: true };
const world = (seed = 17) => {
  Object.assign(packPeople[walker], {
    home,
    poses: [{ portrait: original.portrait, requires: [{ kind: "level", actor: walker, min: 3 }], ...lastForm }],
  });
  const s = createWorld({ seed });
  s.actors.vale.place = "pond";
  const xp = [...Array(40).keys()].find((n) => levelFor(n) === 3);
  Object.assign(s.actors[walker], { place: home, xp, level: 2, want: newWant("place", "greek-well", 0) });
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const wakeLevel = (s, target = 3) => {
  for (let i = 0; i < 20 && s.actors[walker].level < target; i++) s = wait(s);
  return s;
};
const walk = (s) => {
  const stops = [], away = [];
  for (let i = 0; i < 400 && !Object.hasOwn(s.actors[walker], "exile"); i++) {
    const before = s.actors[walker].place, was = new Set(doomedBy(s));
    s = wait(s);
    if (s.actors[walker].place !== before) stops.push(s.actors[walker].place);
    away.push(...doomedBy(s).filter((id) => !was.has(id) && s.actors[id].place !== s.actors[walker].place));
  }
  return { s, stops, away };
};
const doomedBy = (s) => laid(s, "death").filter((card) => card.by === walker).map((card) => card.for).sort();

describe("last walk", () => {
  afterEach(restore);

  it("sets out for the place farthest from home, picked by seed", () => {
    const s = wakeLevel(world());
    const goal = s.actors[walker].lastWalk.to;
    expect(s.actors[walker]).not.toHaveProperty("exile");
    expect(s.actors[walker].fate).toBeUndefined();
    expect(s.actors[walker].fateCards.death).toBe(s.turn);
    expect(goal).toBe(farthestPlace(s, walker, exits));
    expect(homeOf(walker, s)).toBe(goal);
    expect(s.actors[walker].homeward).toBe(true);
    const far = movesTo(s, walker, goal);
    expect(far).toBeGreaterThan(1);
    for (const place of reachable(s, walker)) expect(movesTo(s, walker, place)).toBeLessThanOrEqual(far);
    expect(wakeLevel(world()).actors[walker].lastWalk.to).toBe(goal);
    const ties = reachable(s, walker).filter((place) => movesTo(s, walker, place) === far);
    for (const seed of [1, 2, 3, 4]) expect(ties).toContain(wakeLevel(world(seed)).actors[walker].lastWalk.to);
  });

  it("prophesies a death at each stop and ends alive, an exile a Fate may curse", () => {
    const { s, stops, away } = walk(wait(world()));
    const goal = s.actors[walker].lastWalk.to;
    expect(s.actors[walker].exile).toBeNull();
    expect(stops.at(-1)).toBe(goal);
    expect(s.actors[walker].fate).toBeUndefined();
    expect(s.actors[walker].fateCards).not.toHaveProperty("death");
    expect(fateFits(s, walker, "vale", "death")).toBe(true);
    const ways = new Set(stops.slice(0, -1).filter((place) => place !== home));
    expect(ways.size).toBeGreaterThan(0);
    expect(doomedBy(s)).toHaveLength(ways.size);
    for (const id of doomedBy(s)) expect(s.actors[id].doom).toBeUndefined();
    expect(away.length).toBeGreaterThan(0);
    expect(homeOf(walker, s)).toBeNull();
    expect(layFate(s, walker, "vale", "death")).toBe(true);
    const card = laid(s, "death").find((c) => c.for === walker);
    handOver(s, card, levelOf);
    const cursed = wait(s);
    expect(cursed.actors[walker].curses.death).toMatchObject({ by: "vale" });
    expect(cursed.actors[walker].doom).toMatchObject({ by: "vale", want: true });
    cursed.actors[walker].metTurn = cursed.turn;
    const place = cursed.actors[walker].place;
    expect(wait(cursed).actors[walker].fate).toMatchObject({ state: "shade", place });
  });

  it("goes home when a want on the walk readies a level, then walks on and ends an exile", () => {
    let s = wakeLevel(world());
    const goal = s.actors[walker].lastWalk.to;
    let ahead = s;
    for (let i = 0; i < 200 && ahead.actors[walker].place === home; i++) ahead = wait(ahead);
    const stop = ahead.actors[walker].place;
    expect(stop).not.toBe(home);
    const level = s.actors[walker].level;
    s.actors[walker].xp = [...Array(40).keys()].find((n) => levelFor(n + 1) > level);
    s.actors[walker].want = newWant("place", stop, s.turn);
    for (let i = 0; i < 200 && levelReturnHome(s, walker) !== home; i++) s = wait(s);
    expect(s.actors[walker].place).toBe(stop);
    expect(levelHome(s, walker)).toBe(home);
    for (let i = 0; i < 200 && s.actors[walker].place !== home; i++) s = wait(s);
    expect(s.actors[walker].place).toBe(home);
    s = wakeLevel(s, level + 1);
    expect(s.actors[walker].level).toBe(level + 1);
    expect(s.actors[walker].fate).toBeUndefined();
    const { s: end } = walk(s);
    expect(end.actors[walker].place).toBe(goal);
    expect(end.actors[walker].fate).toBeUndefined();
    expect(end.actors[walker].lastWalk.stops).toContain(stop);
    expect(end.actors[walker].exile).toBeNull();
    expect(levelHome(end, walker)).toBeNull();
    const frozen = levelOf(end, walker);
    end.actors[walker].xp += 50;
    expect(levelOf(wait(end), walker)).toBe(frozen);
  });

  it("carries every fate that fits together", () => {
    const s = wakeLevel(world());
    expect(fateTraits(s, walker)).toMatchObject(lastForm);
    const tiresias = packPeople["greek-tiresias"].poses.find((pose) => pose.lastWalk);
    expect(tiresias).toMatchObject({ ...lastForm, requires: [{ kind: "level", actor: "greek-tiresias", tier: "mythic" }] });
  });

  it("turns mad on the friend it trusts most and plays on", () => {
    const friend = "greek-market-neighbor";
    const before = world();
    Object.assign(before.actors[walker].trust, { vale: 1, [friend]: 3 });
    let s = wakeLevel(before);
    expect(s.actors[walker].want).toMatchObject({ kind: "person", target: friend, step: { verb: "attack" } });
    for (let i = 0; i < 200; i++) {
      s = wait(s);
      expect(() => validateWorld(s)).not.toThrow();
    }
  });

  it("checks lastWalk in the pack schema", () => {
    const definition = structuredClone(packDefinition(pack));
    const problems = () =>
      packProblems(definition, hub, Object.keys(packPlaces), Object.keys(packThings)).filter((p) => /rhapsode/u.test(p));
    const person = definition.avatars[walker];
    const form = (keys) => (person.poses = [{ portrait: original.portrait, requires: [{ kind: "level", actor: walker, min: 3 }], ...keys }]);
    form(lastForm);
    expect(problems()).toEqual([]);
    for (const bad of [{ lastWalk: true }, { exile: true, lastWalk: false }]) {
      form(bad);
      expect(problems().length).toBeGreaterThan(0);
    }
  });
});
