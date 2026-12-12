import { describe, expect, it } from "vitest";
import { summarize } from "../v2/scripts/summarize-social-prior.mjs";
import { advance, fork, scenario } from "../v2/scripts/social-forks.mjs";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { makeSocialPrior, socialChecksum, SOCIAL_FEATURES } from "../v2/card-game/world/social-prior.mjs";
import models from "../v2/card-game/world/social-prior-weights.json" with { type: "json" };
import { withOutcomeTelemetry } from "../v2/card-game/world/outcome-telemetry.mjs";

const socialPrior = makeSocialPrior(models.neural);
describe("trained social prior", () => {
  it("requires paired gains and rejects incomplete evaluation sets", () => {
    const rows = ["rules", "v4", "linear", "noTrials", "firstExact", "hybrid"].flatMap(policy =>
      Array.from({length:22}, (_,i) => ({
        policy, seed:i < 16 ? 7400+i : 7500+i-16, turns:i < 16 ? 4 : 96, reached:0, cloth:0, goals:3,
      })));
    expect(summarize(rows).passesGoalCheck).toBe(false);
    for (const row of rows) if (row.policy === "hybrid") row.goals++;
    const result = summarize(rows);
    expect(result.passesGoalCheck).toBe(true);
    expect(result.summary.at(-1).bootstrap95).toEqual([1,1]);
    expect(() => summarize(rows.slice(1))).toThrow(/Incomplete/);
    expect(() => summarize([...rows, rows[0]])).toThrow(/duplicate/);
  });

  it("checks every role and rejects incompatible or corrupted snapshots", () => {
    expect(makeSocialPrior(models.linear)).toBeTypeOf("function");
    const broken = structuredClone(models.neural);
    broken.roles.crowned.hidden[0][0] += 1;
    expect(() => makeSocialPrior(broken)).toThrow();
    const { checksum, ...wrong } = broken;
    wrong.roles.uncrowned.heads[0].pop();
    expect(() => makeSocialPrior({...wrong, checksum:socialChecksum(wrong)})).toThrow();
    expect(checksum).toMatch(/^[0-9a-f]{8}$/);
  });

  it("forks legal alternatives without changing the input world", () => {
    const setup = scenario(6160, "moth", 0, true);
    const start = encodeSave(setup.s);
    const rows = fork(setup);
    expect(rows.length).toBeGreaterThan(2);
    expect(rows.some(r => r.accepted === false)).toBe(true);
    expect(rows.some(r => r.accepted && r.reward > 0)).toBe(true);
    expect(rows.every(r => r.x.length === SOCIAL_FEATURES.length && r.x.every(Number.isInteger))).toBe(true);
    expect(encodeSave(setup.s)).toBe(start);
  });

  it("proposes a trade in shadow but executes the original plan and saves identical experience", () => {
    const {s} = scenario(2101, "moth", 0, true);
    let comparison;
    const shadow = advance(s, {socialPrior, shadow:true, onSocialChoice:d => {comparison = d;}});
    expect(comparison.action.kind).toBe("trade");
    expect(comparison.baseline.kind).toBe("ask");
    expect(encodeSave(shadow)).toBe(encodeSave(advance(s, null)));
    const actual = advance(s, {socialPrior});
    expect(actual.items.oil.holder).toBe("moth");
    expect(actual.memories.moth.learning.at(-1).action.kind).toBe("trade");
    expect(encodeSave(advance(decodeSave(encodeSave(actual)), {socialPrior})))
      .toBe(encodeSave(advance(actual, {socialPrior})));
  });

  it("avoids the 96-turn Cloth loop under the normal schedule", () => {
    let s = createWorld({seed:2101, packScopes:{"greek-drama":"full"}});
    let passes = 0;
    withOutcomeTelemetry(e => {
      if (e.item === "cloth" && e.kind === "give" && e.accepted &&
          [e.actor,e.target].sort().join() === "keeper,moth") passes++;
    }, () => {
      for (let i = 0; i < 96; i++) s = advance(s, {socialPrior});
    });
    expect(s.turn).toBe(96);
    expect(passes).toBeLessThan(2);
  });
});
