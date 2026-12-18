import { afterEach, describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { applyPackChoice, entityActive, hub, packDefinition, packPeople, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { levelFor, levelOf } from "../v2/card-game/want.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { doomCount, foresight } from "../v2/card-game/world/prophecy.mjs";
import { fateAvatars, humanAvatarIds } from "../v2/card-game/human-cast.mjs";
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
  Object.assign(s.actors[prophet], { place: home, xp: xpFor(3), level: 3 });
  return s;
};
const wait = (s) => {
  const result = play(s, legalActions(s).find((a) => a.kind === "wait"));
  expect(result.ok, result.error).toBe(true);
  return result.state;
};
const ALL_FATES = fateAvatars.map((f) => f.fate);
const doomed = (s) => Object.keys(s.actors).filter((id) => s.actors[id].doom?.by === prophet ||
  laid(s, "death").some((card) => card.for === id && card.by === prophet)).sort();
const prophecyCards = (s) => ALL_FATES.flatMap((fate) => laid(s, fate).filter((card) => card.by === prophet));
const prophesied = (s) => [...new Set([
  ...doomed(s),
  ...prophecyCards(s).map((card) => card.for),
])].sort();
const laidFatesBy = (s) => ALL_FATES.filter((fate) => laid(s, fate).some((card) => card.by === prophet)).sort();
const settleDream = (s) => wait(s);
const rise = (s) => {
  s.actors[prophet].xp = xpFor(s.actors[prophet].level + 5);
  return settleDream(s);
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

  it("prophesies 10%, then 20%, then 40% across mixed early Fates and pure Death higher tiers, fixed by seed", () => {
    let s = settleDream(world());
    expect(s.actors[prophet].level).toBe(3);
    expect(prophesied(s)).toEqual([]);
    const [one, two, four] = [10, 20, 40].map((p) => doomCount(s, p));
    s = rise(s);
    expect(prophecyCards(s)).toHaveLength(one);
    expect(prophesied(s)).toHaveLength(one);
    expect(prophesied(s)).not.toContain(prophet);
    expect(laidFatesBy(s).length).toBeGreaterThan(2);
    expect(laidFatesBy(s)).toContain("death");
    const first = prophesied(s);
    const firstDeath = doomed(s).length;
    s = rise(s);
    expect(prophecyCards(s)).toHaveLength(one + two);
    expect(prophesied(s)).toEqual(expect.arrayContaining(first));
    expect(doomed(s)).toHaveLength(firstDeath + two);
    s = rise(s);
    expect(prophecyCards(s)).toHaveLength(one + two + four);
    expect(doomed(s)).toHaveLength(firstDeath + two + four);
    s = rise(s);
    expect(prophecyCards(s)).toHaveLength(one + two + four);
    let again = settleDream(world());
    again = rise(again);
    expect(prophesied(again)).toEqual(first);
    expect(prophesied(decodeSave(encodeSave(s)))).toEqual(prophesied(s));
  });

  it("spreads Tiresias's early tiers across all 6 Fates and keeps higher tiers pure Death", () => {
    let s = world();
    packPeople[prophet].prophesies = [2, 2, 2, 3];
    s = settleDream(s);
    s = rise(s);
    const tier0 = laidFatesBy(s);
    expect(tier0).toContain("death");
    expect(tier0.length).toBeGreaterThan(1);
    s = rise(s);
    expect(laidFatesBy(s)).toEqual([...ALL_FATES].sort());
    const deathAfter1 = doomed(s).length;
    const tier2Count = doomCount(s, 2);
    s = rise(s);
    expect(doomed(s)).toHaveLength(deathAfter1 + tier2Count);
    const tier3Count = doomCount(s, 3);
    s = rise(s);
    expect(doomed(s)).toHaveLength(deathAfter1 + tier2Count + tier3Count);
  });

  it("swaps a doomed mortal off an unfinishable lay want so their countdown ticks down", () => {
    let s = world();
    const id = "greek-baker";
    s.actors[id].doom = { by: prophet, turn: s.turn, remaining: 3 };
    s.actors[id].want = {
      kind: "place",
      target: "greek-courtyard",
      since: s.turn,
      refusals: 0,
      step: { verb: "lay", items: ["greek-wheat", "greek-oil-flask"] },
    };
    s = wait(s);
    expect(s.actors[id].want?.step?.verb).not.toBe("lay");
  });

  it("dooms any avatar, fixed by the seed", () => {
    const all = [];
    for (const seed of [3, 17, 29]) {
      let s = settleDream(world(seed)), again = settleDream(world(seed));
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
    let s = rise(rise(rise(settleDream(world()))));
    const one = doomed(s).find((id) => entityActive(s, id));
    const lines = foresight(s, prophet, (id) => id);
    expect(lines).toContain(`I know ${one} will die after 3 wants.`);
    expect(foresight(s, "moth", (id) => id)).toEqual([]);
    expect(s.knowledge?.facts ? Object.values(s.knowledge.facts).some((f) => f.text.includes(one)) : false).toBe(false);
  });

  it("names a doomed or death-cursed avatar nobody has found yet", () => {
    const s = wait(world());
    const [unfound, other] = humanAvatarIds.filter((id) => s.actors[id] && !entityActive(s, id) && !s.actors[id].doom);
    expect(other).toBeDefined();
    s.actors[unfound].doom = { by: prophet, turn: s.turn, remaining: 3 };
    s.actors[fateAvatarFor("death")].fateStack.push({ fate: "death", for: other, by: "moth", turn: s.turn });
    const lines = foresight(s, prophet, (id) => id);
    expect(lines).toContain(`I know ${unfound} will die after 3 wants.`);
    expect(lines).toContain(`I know ${other} will die after 3 wants.`);
  });

  it("kills a doomed resident on their 3rd want where that want happened, never at dawn", () => {
    let s = world();
    const id = "moth", away = "station";
    s.actors[id].doom = { by: prophet, turn: s.turn, remaining: 3 };
    s.actors[id].place = away;
    s.actors[id].want = null;
    // Passing dawn without fulfilling wants never kills them.
    s.turn = s.revision = 60;
    s = wait(s);
    expect(s.actors[id].fate).toBeUndefined();
    expect(s.actors[id].doom.remaining).toBe(3);
    // Fulfill 3 wants away from home: shade stays where the 3rd want happened, burial home stays home.
    for (let left = 2; left >= 0; left--) {
      s.actors[id].place = away;
      s.actors[id].want = { kind: "place", target: away, since: s.turn, refusals: 0 };
      s = wait(s);
      if (left > 0) {
        expect(s.actors[id].fate).toBeUndefined();
        expect(s.actors[id].doom.remaining).toBe(left);
      }
    }
    expect(s.actors[id].fate).toMatchObject({ state: "shade", place: away, home: homeOf(id, world()) });
    expect(s.actors[id].place).toBe(away);
    expect(s.actors[id].want).toBeNull();
  });

  it("dooms whoever takes the doom card for 3 wants, and the card returns when the prophet rises", () => {
    const card = "greek-figs";
    let s = settleDream(world());
    packPeople[prophet].doomCard = card;
    s.items[card].holder = "moth";
    s = wait(s);
    expect(s.actors.moth.doom).toMatchObject({ by: prophet, card, remaining: 3 });
    expect(s.actors.moth.fate).toBeUndefined();
    s = rise(s);
    expect(s.items[card].holder).toBe(prophet);
    expect(s.actors.moth.doom.card).toBe(card);
    s.actors.moth.doom.remaining = 0;
    s = wait(s);
    expect(s.actors.moth.fate).toMatchObject({ state: "shade" });
  });

  it("makes a doomed player a shade that only talks or waits and cannot be fought", () => {
    let s = world();
    const home = homeOf("vale", s);
    s.actors.vale.doom = { by: prophet, turn: 0, remaining: 0 };
    s.actors.vale.place = home;
    s = wait(s);
    expect(s.actors.vale.fate).toMatchObject({ state: "shade", place: home, home });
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
    // The buried player drops to the Underworld Landing and can only wait there.
    expect(s.actors.vale.place).toBe("greek-underworld");
    expect(entityActive(s, "vale")).toBe(true);
    expect(legalActions(s, "vale").map((a) => a.kind)).toEqual(["wait"]);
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
