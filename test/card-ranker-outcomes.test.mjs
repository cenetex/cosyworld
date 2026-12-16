import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createWorld, currentActor, encodeSave, plan, play } from "../v2/card-game/world.mjs";
import { actorBrainKey, balancedSplit, deserializeWeights, withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { createOutcomeCounter, withOutcomeTelemetry } from "../v2/card-game/world/outcome-telemetry.mjs";

const world = () => createWorld({ seed: 41001, packScopes: { "greek-drama": "full" } });
const weights = deserializeWeights(JSON.parse(readFileSync(new URL(
  "../v2/card-game/world/ranker-weights.json", import.meta.url
), "utf8")));

function run(hook) {
  let s = world();
  const counter = createOutcomeCounter((id, state) => id !== currentActor(state));
  withPlanRanker(hook, () => withOutcomeTelemetry(counter.observe, () => {
    for (let i = 0; i < 8; i++) {
      const result = play(s, plan(s, currentActor(s)).action);
      expect(result.ok).toBe(true);
      s = result.state;
    }
  }));
  return { save: encodeSave(s), ...counter.summary() };
}

describe("ranker simulations", () => {
  it("leaves the default schedule and results intact when no actor is ranked", () => {
    const baseline = run(null);
    expect(Object.keys(baseline.verbs).length).toBeGreaterThan(0);
    expect(run({ weights, filter: () => false })).toEqual(baseline);
    expect(run({ weights, shadow: true })).toEqual(baseline);
    expect(run({ weights, expandedSchedule: true, socialPrior: () => 0, shadow: true })).toEqual(baseline);
    const expanded = run({ expandedSchedule: true });
    expect(expanded.save).not.toEqual(baseline.save);
    expect(run({ weights, expandedSchedule: true, filter: () => false })).toEqual(expanded);
    expect(run({ weights, expandedSchedule: true }).verbs).toHaveProperty("move");
  });

  it("stratifies each role, swaps sides and changes the players across seeds", () => {
    const s = world(), splits = new Set();
    for (let salt = 0; salt < 6; salt++) {
      const a = balancedSplit(s, salt), b = balancedSplit(s, salt, true);
      expect([...a].some(id => b.has(id))).toBe(false);
      expect([...a, ...b]).not.toContain(currentActor(s));
      for (const role of ["natural", "crowned", "crownless"]) {
        const count = ids => [...ids].filter(id => actorBrainKey(s, id) === role).length;
        expect(Math.abs(count(a) - count(b))).toBeLessThanOrEqual(1);
      }
      splits.add([...a].sort().join(","));
    }
    expect(splits.size).toBe(6);
  });

  it("credits wanted, accepted deals once and removes credit on reversal", () => {
    const { observe, summary } = createOutcomeCounter();
    const gift = { kind: "give", actor: "a", target: "b", item: "x", useful: true, accepted: true };
    observe({ ...gift, accepted: false });
    observe({ ...gift, item: "y", useful: false });
    observe(gift);
    observe({ ...gift });
    expect(summary().usefulDeals).toBe(1);
    observe({ ...gift, kind: "ask" });
    observe({ ...gift, kind: "trade", item: "i", receive: "j" });
    observe({ ...gift, item: "j" });
    observe({ kind: "move", actor: "a", target: "ship" });
    observe({ kind: "voyage", ship: "ship" });
    expect(summary()).toMatchObject({ acceptedDeals: 5, usefulDeals: 0, voyages: 1, reversals: 2 });
  });
});
