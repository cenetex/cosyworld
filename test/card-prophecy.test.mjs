import { afterEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { applyPackChoice, entityActive, hub, packDefinition, packPeople, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { levelFor, levelOf } from "../v2/card-game/want.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { doomCount, foresight } from "../v2/card-game/world/prophecy.mjs";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { imageUrl } from "../v2/card-game/images.mjs";
import { fateAvatarFor, laid } from "./fixtures/fate-stacks.mjs";

const prophet = "greek-rhapsode",
  pack = packPeople[prophet].packId,
  home = "greek-sanctuary";
const original = structuredClone(packPeople[prophet]);
const choices = packDefinition(pack).choices,
  released = packDefinition(pack).release?.choices;
const restore = () => {
  if (released?.at(-1) === "test-bury-vale") released.pop();
  const at = choices.findIndex((c) => c.id === "test-bury-vale");
  if (at >= 0) choices.splice(at, 1);
  for (const key of Object.keys(packPeople[prophet])) delete packPeople[prophet][key];
  Object.assign(packPeople[prophet], structuredClone(original));
};
const xpFor = (level) => [...Array(400).keys()].find((n) => levelFor(n) === level);
const world = (seed = 17) => {
  Object.assign(packPeople[prophet], { home, prophesies: [10, 20, 40] });
  const s = createWorld({ seed });
  s.actors.vale.place = "pond";
  Object.assign(s.actors[prophet], { place: home, xp: xpFor(3), level: 2 });
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const doomed = (s) => Object.keys(s.actors).filter((id) => s.actors[id].doom?.by === prophet ||
  laid(s, "death").some((card) => card.for === id && card.by === prophet)).sort();
const rise = (s) => {
  s.actors[prophet].xp = xpFor(s.actors[prophet].level + 5);
  return wait(s);
};

describe("prophecy", () => {
  afterEach(restore);

  it("publishes a distinct Doom Card face at each card size", () => {
    const art = packThings["greek-doom-card"].art;
    expect(art).toBe("assets/greek-drama/doom-card.webp");
    expect(packThings["greek-household-token"].art).toBe("assets/greek-drama/household-token.png");
    expect(publicAssets.some(({ file }) => file === art)).toBe(true);
    for (const size of ["card", "phone"]) {
      const variant = new URL(imageUrl(`./${art}`, size)).pathname;
      expect(variant).toContain(`/optimized/${size}/`);
    }
  });

  it("counts each prophecy as a share of the whole avatar population, at least one", () => {
    const population = (n) => ({ actors: Object.fromEntries([...Array(n).keys()].map((i) => [`a${i}`, {}])) });
    expect([10, 20, 40].map((p) => doomCount(population(30), p))).toEqual([3, 6, 12]);
    expect([10, 20, 40].map((p) => doomCount(population(25), p))).toEqual([3, 5, 10]);
    expect([10, 20, 40].map((p) => doomCount(population(4), p))).toEqual([1, 1, 2]);
  });

  it("dooms 10%, then 20%, then 40% of the avatars, fixed by the world seed, never the prophet", () => {
    let s = wait(world());
    expect(s.actors[prophet].level).toBe(3);
    expect(doomed(s)).toEqual([]);
    const [one, two, four] = [10, 20, 40].map((p) => doomCount(s, p));
    s = rise(s);
    expect(doomed(s)).toHaveLength(one);
    expect(doomed(s)).not.toContain(prophet);
    const first = doomed(s);
    s = rise(s);
    expect(doomed(s)).toHaveLength(one + two);
    expect(doomed(s)).toEqual(expect.arrayContaining(first));
    s = rise(s);
    expect(doomed(s)).toHaveLength(one + two + four);
    s = rise(s);
    expect(doomed(s)).toHaveLength(one + two + four);
    let again = wait(world());
    again = rise(again);
    expect(doomed(again)).toEqual(first);
    expect(doomed(decodeSave(encodeSave(s)))).toEqual(doomed(s));
  });

  it("dooms any avatar, fixed by the seed", () => {
    const all = [];
    for (const seed of [3, 17, 29]) {
      let s = wait(world(seed)), again = wait(world(seed));
      for (let i = 0; i < 3; i++) {
        s = rise(s);
        again = rise(again);
        expect(doomed(again)).toEqual(doomed(s));
      }
      all.push(...doomed(s));
    }
    expect(all.some((id) => !humanAvatarIds.includes(id))).toBe(true);
    expect(all.some((id) => humanAvatarIds.includes(id))).toBe(true);
  });

  it("lets only the prophet know, first person", () => {
    let s = rise(rise(rise(wait(world()))));
    const one = doomed(s).find((id) => entityActive(s, id));
    const lines = foresight(s, prophet, (id) => id);
    expect(lines).toContain(`I know ${one} will go home to die at the next dawn, or sooner if they get what they want.`);
    expect(foresight(s, "moth", (id) => id)).toEqual([]);
    expect(s.knowledge?.facts ? Object.values(s.knowledge.facts).some((f) => f.text.includes(one)) : false).toBe(false);
  });

  it("names a doomed or death-cursed avatar nobody has found yet", () => {
    const s = wait(world());
    const [unfound, other] = humanAvatarIds.filter((id) => s.actors[id] && !entityActive(s, id) && !s.actors[id].doom);
    expect(other).toBeDefined();
    s.actors[unfound].doom = { by: prophet, turn: s.turn, tier: 0, want: true };
    s.actors[fateAvatarFor("death")].fateStack.push({ fate: "death", for: other, by: "moth", turn: s.turn });
    const lines = foresight(s, prophet, (id) => id);
    expect(lines).toContain(`I know ${unfound} will go home to die at the next dawn, or sooner if they get what they want.`);
    expect(lines).toContain(`I know ${other} will go home to die at the next dawn, or sooner if they get what they want.`);
  });

  it("kills a doomed resident at home after its next tier, leaving a shade", () => {
    let s = world();
    const id = "moth";
    s.actors[id].doom = { by: prophet, turn: 0, tier: 0 };
    s.actors[id].xp = xpFor(12);
    s.actors[id].place = homeOf(id, s);
    expect(levelOf(s, id)).toBeGreaterThanOrEqual(6);
    s = wait(s);
    expect(s.actors[id].fate).toMatchObject({ state: "shade", place: homeOf(id, s) });
    expect(s.actors[id].want).toBeNull();
  });

  it("kills a foretold resident at home once its want is next met", () => {
    let s = world();
    const id = "moth";
    s.actors[id].doom = { by: prophet, turn: 0, tier: 5, want: true };
    s.actors[id].place = homeOf(id, s);
    s = wait(s);
    expect(s.actors[id].fate).toBeUndefined();
    Object.assign(s.actors[id], { metTurn: s.turn, place: homeOf(id, s) });
    s = wait(s);
    expect(s.actors[id].fate).toMatchObject({ state: "shade", place: homeOf(id, s) });
  });

  it("kills a foretold resident who never gets what they want at home after the next dawn", () => {
    let s = world();
    const id = "moth", dawn = (Math.floor(s.turn / 48) + 1) * 48;
    s.actors[id].doom = { by: prophet, turn: s.turn, tier: 5, want: true };
    s.actors[id].place = homeOf(id, s);
    while (s.turn < dawn + 24 && !s.actors[id].fate) {
      s = wait(s);
      delete s.actors[id].metTurn;
    }
    expect(s.actors[id].fate.turn).toBeGreaterThanOrEqual(dawn);
    expect(s.actors[id].fate).toMatchObject({ state: "shade", place: homeOf(id, s) });
  });

  it("dooms whoever takes the doom card at their next level, and the card returns when the prophet rises", () => {
    const card = "greek-figs";
    let s = world();
    packPeople[prophet].doomCard = card;
    s.items[card].holder = "moth";
    s = wait(s);
    expect(s.actors.moth.doom).toMatchObject({ by: prophet, card, level: levelOf(s, "moth") });
    expect(s.actors.moth.fate).toBeUndefined();
    s = rise(s);
    expect(s.items[card].holder).toBe(prophet);
    expect(s.actors.moth.doom.card).toBe(card);
    s.actors.moth.place = homeOf("moth", s);
    s.actors.moth.xp = xpFor(levelOf(s, "moth") + 1);
    s.actors.moth.level = levelOf(s, "moth") + 1;
    s = wait(s);
    expect(s.actors.moth.fate).toMatchObject({ state: "shade" });
  });

  it("makes a doomed player a shade that only talks or waits and cannot be fought", () => {
    let s = world();
    const home = homeOf("vale", s);
    s.actors.vale.doom = { by: prophet, turn: 0, tier: 0 };
    s.actors.vale.place = home;
    s.actors.vale.arcana = { did: [], proved: [], ...(s.actors.vale.arcana || {}), level: 6 };
    s = wait(s);
    expect(s.actors.vale.fate).toMatchObject({ state: "shade", place: home });
    const kinds = new Set(legalActions(s, "vale").map((a) => a.kind));
    expect([...kinds].every((k) => ["talk", "wait"].includes(k))).toBe(true);
    expect(kinds.has("wait")).toBe(true);
    s.actors.moth.place = home;
    expect(legalActions(s, "moth").some((a) => ["attack", "threaten"].includes(a.kind) && a.target === "vale")).toBe(false);
    choices.push({
      id: "test-bury-vale",
      at: home,
      subject: "vale",
      on: "talk",
      requires: [{ kind: "fate", actor: "vale", state: "shade" }],
      effects: [{ kind: "bury", actor: "vale" }],
    });
    released?.push("test-bury-vale");
    applyPackChoice(s, { packId: pack, choiceId: "test-bury-vale", actor: "moth" }, { mode: "talk" });
    expect(s.actors.vale.fate).toMatchObject({ state: "grave", place: home });
    expect(s.actors.vale.place).toBe(home);
    expect(entityActive(s, "vale")).toBe(true);
    expect(legalActions(s, "vale")).toEqual([]);
    expect(legalActions(s, "moth").some((a) => a.target === "vale")).toBe(false);
  });

  it("validates prophesies percents", () => {
    const definition = structuredClone(packDefinition(pack));
    const problems = () =>
      packProblems(definition, hub, Object.keys(packPlaces), Object.keys(packThings)).filter((p) => /rhapsode/u.test(p));
    definition.avatars[prophet].prophesies = [10, 20, 40];
    expect(problems()).toEqual([]);
    for (const bad of [[], [0], [101], [1, 2, 3, 4, 5, 6], [1.5], "1"]) {
      definition.avatars[prophet].prophesies = bad;
      expect(problems().length).toBeGreaterThan(0);
    }
  });
});
