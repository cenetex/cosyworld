import { expect, it } from "vitest";
import { validateWorld } from "../v2/card-game/world.mjs";
import { actorBrainKey, FACTION_BRAIN_IDS } from "../v2/card-game/world/ranker.mjs";
import { withOutcomeTelemetry } from "../v2/card-game/world/outcome-telemetry.mjs";
import { advance } from "../v2/scripts/social-forks.mjs";
import { questCases } from "../v2/scripts/social-quests.mjs";

function branch(c, kind) {
  const events = [];
  let selected;
  const state = withOutcomeTelemetry(e => {
    if (e.actor === c.actor) events.push(e);
  }, () => advance(c.s, {
    filter: (_, id) => id === c.actor,
    socialPrior: () => 0,
    selectSocialAction({ choices, goal }) {
      expect(goal).toMatchObject({ target: c.target, item: c.item });
      const keys = new Set(choices.map(row => row.action.key));
      expect(keys.size).toBeGreaterThanOrEqual(2);
      selected = choices.find(row => row.action.kind === kind)?.action;
      return selected?.key;
    },
  }));
  expect(selected, c.id).toBeDefined();
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    kind, target: selected.target, item: selected.item, receive: selected.receive,
  });
  return state;
}

it.each([
  ["train", 8, 12000], ["selection", 3, 13000], ["holdout", 5, 14000],
])("replays both routes through every %s scenario", (split, count, base) => {
  const cases = questCases(split);
  expect(new Set(cases.map(c => c.seed)).size).toBe(2 * count);
  expect(new Set(cases.map(c => c.id)).size).toBe(2 * count);
  for (const family of ["delivery", "interruption"]) {
    const rows = cases.filter(c => c.family === family);
    expect(rows).toHaveLength(count);
    expect(new Set(rows.map(c => actorBrainKey(c.s, c.actor)))).toEqual(new Set(FACTION_BRAIN_IDS));
  }
  let longest = 0;
  for (const c of cases) {
    const { s, actor, item, target, progress, horizon } = c;
    expect(c.seed).toBeGreaterThanOrEqual(base);
    expect(c.seed).toBeLessThan(base + 1000);
    expect(Number.isInteger(horizon) && horizon >= 5 && horizon <= 12).toBe(true);
    expect(s.run.seed).toBe(c.seed);
    expect(validateWorld(s)).toBeTruthy();
    expect(progress(s)).toBe(0);
    expect(progress(branch(c, "wait"))).toBe(0);
    if (c.family === "interruption") {
      const refusal = s.log.find(e => e.actorId === actor && e.verb === "ask");
      expect(refusal).toMatchObject({ accepted: false, targetId: target, itemId: item });
      expect(s.memories[actor].learning[0]).toMatchObject({ seq: refusal.seq, after: { met: false } });
      const talk = s.log.find(e => e.actorId === "vale" && e.verb === "talk" && e.targetId === actor);
      expect(talk.seq).toBeGreaterThan(refusal.seq);
      const supply = s.log.find(e => e.actorId === "vale" && e.verb === "trade" && e.targetId === actor);
      expect(supply.turn - talk.turn).toBeGreaterThan(3);
      expect(s.items[c.payment].holder).toBe(actor);
      expect(progress(branch(c, "trade"))).toBe(1);
      continue;
    }
    let w = branch(c, actor === "moth" ? "trade" : "ask");
    expect(progress(w)).toBe(0.4);
    const path = [];
    while (w.turn - s.turn < horizon && progress(w) !== 1) {
      w = withOutcomeTelemetry(e => {
        if (e.actor === actor) path.push(e);
      }, () => advance(w, null));
    }
    expect(progress(w), c.id).toBe(1);
    expect(path.at(-1)).toMatchObject({ kind: "give", item, target: c.recipient, accepted: true });
    if (c.recipient !== "vale") expect(path.some(e => e.kind === "move")).toBe(true);
    longest = Math.max(longest, w.turn - s.turn);
  }
  expect(longest).toBeGreaterThan(split === "selection" ? 2 : 4);
});
