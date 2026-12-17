import { expect, it } from "vitest";
import { createWorld, encodeSave, play } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { carryUpgrades } from "../v2/card-game/local-carry.mjs";
import { LEVEL_CAP } from "../v2/card-game/level-tiers.mjs";
import { copiesForLevel } from "../v2/card-game/minor-arcana.mjs";
import { arcanaLevel, earnTarot, tarotLevels } from "../v2/card-game/world/arcana-record.mjs";
import { act, legal, lifeFor, reload } from "./helpers/play.mjs";

const go = { kind: "move", target: "behind-station" };
const back = { kind: "move", target: "station" };
const fresh = seed => createWorld({ opening: false, seed });

function deck(size = 22, seed = 17) {
  lifeFor(false);
  const s = fresh(seed), vale = s.actors.vale;
  vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  for (let n = 0; n < size; n++) earnTarot(vale, `arcanum-${n}`);
  return s;
}

it("requires every distinct Major, then grants at most one copy alongside a Minor play", () => {
  const s = deck(21);
  earnTarot(s.actors.vale, "arcanum-1");
  s.actors.vale.upgrades.push("scarf");
  const first = act(s, go);
  expect(first.actors.vale.majorCounts).toBeUndefined();
  expect(first.actors.vale.arcana.cards["arcanum-1"]).toBe(1);
  earnTarot(first.actors.vale, "arcanum-21");
  const complete = reload(first);
  expect(complete.actors.vale.majorCounts).toBeUndefined();
  const played = legal(complete, back);
  const after = reload(act(complete, back));
  expect(after.actors.vale.minorChart["six-of-moths"]).toBe(2);
  expect(Object.values(after.actors.vale.majorCounts)).toEqual([2]);
  expect(after.actors.vale.arcana).toEqual(complete.actors.vale.arcana);
  expect(after.actors.vale.upgrades).toEqual(complete.actors.vale.upgrades);
  expect(after.actors.mara.majorCounts).toBeUndefined();
  expect(act(reload(complete), back).actors.vale.majorCounts).toEqual(after.actors.vale.majorCounts);
  expect(play(after, played, complete.revision).ok).toBe(false);
  const retraced = reload(act(after, go));
  expect(retraced.actors.vale.minorCounts["six-of-moths"]).toBe(2);
  expect(retraced.actors.vale.majorCounts).toEqual(after.actors.vale.majorCounts);
  const ranked = reload(act(act(retraced, back), go));
  expect(ranked.actors.vale.minorCounts["six-of-moths"]).toBe(4);
  expect(Object.values(ranked.actors.vale.majorCounts).reduce((n, c) => n + c - 1, 0)).toBe(2);
});

it("keeps the carried collection separate from local progress and Vale's own level", () => {
  const old = act(deck(), go);
  const s = carryUpgrades(fresh(3), old);
  expect(s.actors.vale.majorCounts).toBeUndefined();
  expect(arcanaLevel(s, "vale")).toBe(0);
  const after = reload(act(s, go));
  expect(Object.values(after.actors.vale.majorCounts)).toEqual([2]);
  expect(arcanaLevel(after, "vale")).toBe(0);
  expect(after.actors.vale.arcana?.questCount).toBeUndefined();
  expect(Object.values(tarotLevels(after, "vale"))).toEqual(Array(22).fill(1));
  const imported = dispatchShared({ op: "create", save: encodeSave(after) }).world;
  expect(imported.actors.vale.majorCounts).toBeUndefined();
  expect(imported.actors.vale.upgrades).toBeUndefined();
});

it("preserves old card levels and spends the Minor thresholds without drawing capped cards", () => {
  let s = deck();
  const cards = s.actors.vale.arcana.cards;
  for (const id of Object.keys(cards)) cards[id] = LEVEL_CAP;
  const last = "arcanum-21";
  cards[last] = 1;
  s = reload(act(reload(s), go));
  expect(s.actors.vale.majorCounts).toEqual({ [last]: 2 });
  s = reload(act(s, back));
  expect(tarotLevels(s, "vale")[last]).toBe(1);
  s = reload(act(act(act(s, go), back), go));
  expect(tarotLevels(s, "vale")[last]).toBe(2);
  expect(arcanaLevel(s, "vale")).toBe(1);
  const max = copiesForLevel(LEVEL_CAP);
  s.turn = s.revision = max;
  s.actors.vale.majorCounts[last] = max - 1;
  const reachRank = (state, level) => {
    const prior = state.actors.vale.minorCounts["six-of-moths"];
    for (let i = prior; i < copiesForLevel(level); i++)
      state = act(state, state.actors.vale.place === "station" ? go : back);
    return reload(state);
  };
  s = reachRank(reload(s), 3);
  expect(tarotLevels(s, "vale")[last]).toBe(LEVEL_CAP);
  expect(reachRank(s, 4).actors.vale.majorCounts).toEqual({ [last]: max });
});

it("rejects unearned, over-cap and malformed copies on reload", () => {
  const s = act(deck(), go);
  for (const counts of [null, [], {}, { bogus: 2 }, { "arcanum-0": [2] }, { "arcanum-0": 1.5 }, { "arcanum-0": 1 },
    { "arcanum-0": 3 }, { "arcanum-0": 2, "arcanum-1": 2 }]) {
    s.actors.vale.majorCounts = counts;
    expect(() => encodeSave(s)).toThrow();
  }
  s.turn = s.revision = 1000;
  s.actors.vale.majorCounts = { "arcanum-0": copiesForLevel(LEVEL_CAP) + 1 };
  expect(() => encodeSave(s)).toThrow();
  s.actors.vale.majorCounts = { "arcanum-0": 2 };
  s.actors.vale.upgrades.pop();
  expect(() => encodeSave(s)).toThrow();
});

it("keeps the ordinary Minor for a declined request without granting a Major", () => {
  const s = deck();
  s.actors.keeper.place = "station";
  s.items.bell.holder = "keeper";
  const after = act(s, { kind: "ask", target: "keeper", item: "bell" });
  expect(after.log.find(e => e.verb === "ask" && e.actorId === "vale").accepted).toBe(false);
  expect(after.actors.vale.minorChart["seven-of-lamps"]).toBe(1);
  expect(after.actors.vale.majorCounts).toBeUndefined();
});
