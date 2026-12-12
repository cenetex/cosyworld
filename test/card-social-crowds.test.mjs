import { expect, it } from "vitest";
import { decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { toldWant } from "../v2/card-game/talk-quest.mjs";
import { actorBrainKey, FACTION_BRAIN_IDS } from "../v2/card-game/world/ranker.mjs";
import { withOutcomeTelemetry } from "../v2/card-game/world/outcome-telemetry.mjs";
import { advance } from "../v2/scripts/social-forks.mjs";
import { crowdCases } from "../v2/scripts/social-crowds.mjs";

function choose(c, kind, item, s = c.s) {
  let options, selected, executed;
  const state = withOutcomeTelemetry(e => {
    if (e.actor === c.actor) executed = e;
  }, () => advance(s, {
    filter: (_, id) => id === c.actor,
    socialPrior: () => 0,
    selectSocialAction({ choices, goal }) {
      expect(goal).toMatchObject({ target: c.target, item: c.item });
      options = choices.map(row => row.action);
      selected = options.find(a => a.kind === kind && (!item || a.item === item));
      return selected?.key;
    },
  }));
  expect(selected, c.id).toBeDefined();
  expect(executed).toMatchObject({
    kind, item: selected.item, target: selected.target, receive: selected.receive,
  });
  return { state, options };
}

it("exposes competing claims through known facts in disjoint markets", () => {
  const seeds = new Set(), places = new Set();
  for (const [split, count] of [["train", 18], ["selection", 6], ["holdout", 12]]) {
    const rows = crowdCases(split);
    expect(rows).toHaveLength(count);
    for (const role of FACTION_BRAIN_IDS)
      expect(rows.filter(c => actorBrainKey(c.s, c.actor) === role)).toHaveLength(count / 3);
    for (const c of rows) {
      const { seed, s, actor, participants, outcomes, progress } = c;
      expect(s.run.seed).toBe(seed);
      seeds.add(seed);
      const restored = decodeSave(encodeSave(s));
      expect(validateWorld(restored)).toBeTruthy();
      expect(encodeSave(restored)).toEqual(encodeSave(s));
      const here = restored.actors.vale.place;
      places.add(here);
      expect(participants).toEqual([actor, c.target, expect.any(String)]);
      expect(new Set(participants).size).toBe(3);
      expect(participants.every(id => restored.actors[id].place === here)).toBe(true);
      const goals = participants.map(id => restored.actors[id].want.target);
      expect(new Set(goals).size).toBe(2);
      for (const owner of participants.slice(1)) expect(toldWant(restored, actor, owner)).toBe(true);
      expect(outcomes(restored)).toEqual([0, 0, 0]);
      expect(progress(restored)).toBe(0);
      const { options } = choose(c, "wait", undefined, restored);
      expect(options.map(a => a.kind)).toEqual(expect.arrayContaining(["ask", "trade", "wait"]));
    }
  }
  expect(seeds.size).toBe(36);
  expect(places.size).toBe(3);
});

it("counts both borrowers when a trade makes a scarce item available", () => {
  for (const c of crowdCases("train").slice(0, 3)) {
    const rule = advance(c.s, null);
    const { state } = choose(c, "trade");
    expect(c.outcomes(rule)).toEqual([0, 1, 0]);
    expect(c.progress(rule)).toBeCloseTo(1 / 3);
    expect(state.items[c.item].holder).toBe(c.participants[2]);
    expect(c.outcomes(decodeSave(encodeSave(state)))).toEqual([1, 1, 1]);
    expect(c.progress(state)).toBe(1);
  }
});

it("distinguishes payment choices and keeps credit tied to the original item", () => {
  const c = crowdCases("train")[12];
  const shared = c.s.actors[c.target].want.target;
  const paid = choose(c, "trade", shared);
  const alternative = paid.options.find(a => a.kind === "trade" && a.item !== shared);
  const saved = choose(c, "trade", alternative.item);
  expect(c.outcomes(paid.state)).toEqual([1, 1, 0]);
  expect(c.outcomes(saved.state)).toEqual([1, 1, 1]);
  expect(c.progress(c.s)).toBe(0);
});
