import { describe, expect, it } from "vitest";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { withOutcomeTelemetry } from "../v2/card-game/world/outcome-telemetry.mjs";
import { makeSocialPrior } from "../v2/card-game/world/social-prior.mjs";
import models from "../v2/card-game/world/social-curriculum-weights.json" with { type: "json" };
import { advance } from "../v2/scripts/social-forks.mjs";
import { travelCases } from "../v2/scripts/social-travel.mjs";

const v6 = { socialTravel: true, socialPrior: makeSocialPrior(models.neural) };

function observe(s, actor, options) {
  const decisions = [], outcomes = [];
  const w = withOutcomeTelemetry(e => {
    if (e.actor === actor) outcomes.push(e.kind);
  }, () => advance(s, {
    ...v6, ...options,
    filter: (_, id) => id === actor,
    onSocialChoice: d => decisions.push(d),
  }));
  expect(decisions).toHaveLength(1);
  const { action, offstage, choices, schedulerExcluded } = decisions[0];
  return {
    w, offstage, outcomes, proposed: action.kind,
    choices: choices.map(c => c.action.kind),
    excluded: schedulerExcluded.map(a => a.kind).sort(),
  };
}

function trip(offstage = true) {
  const c = travelCases("train")[2];
  if (offstage) {
    c.s.actors.vale.place = "station";
    c.s.turn = c.s.revision = DAYLIGHT_TURNS;
    c.s.offstageSchedule = { at: c.s.turn, ids: ["vale", c.actor] };
  }
  return c;
}

describe("social choices and scheduler execution", () => {
  it("distinguishes the skipped Wait on turn 48 of seed 21000 from a measured trial", () => {
    let s = createWorld({ seed: 21000, packScopes: { "greek-drama": "full" } });
    for (let i = 0; i < 47; i++) s = advance(s, v6);
    const actor = "hoppycat-glim-twice";
    const selectSocialAction = d => d.schedulerExcluded.find(a => a.kind === "wait").key;
    const prior = observe(s, actor, { selectSocialAction });
    expect(prior).toMatchObject({ proposed: "wait", offstage: true, excluded: ["wait"], outcomes: [] });
    expect(prior.w.memories[actor].learning).toEqual(s.memories[actor].learning);
    const active = observe(s, actor, {
      executableOnly: true,
      selectSocialAction,
    });
    expect(active.choices).not.toContain("wait");
    expect(active.outcomes).toEqual([active.proposed]);
    expect(active.w.memories[actor].learning.at(-1)).toMatchObject({
      turn: 48, action: { kind: active.proposed },
    });
    const shadow = observe(s, actor, { executableOnly: true, shadow: true });
    expect(shadow.choices).not.toContain("wait");
    expect(encodeSave(shadow.w)).toBe(encodeSave(advance(s, null)));
  });

  it("offers optional invitations only on schedules that carry them out", () => {
    const { s, actor } = trip();
    const socialPrior = ({ action }) => action.kind === "accompany" ? 4 : 0;
    const legacy = observe(s, actor, { socialPrior });
    expect(legacy).toMatchObject({ proposed: "accompany", outcomes: [], excluded: ["accompany", "wait"] });
    const ordinary = observe(s, actor, { socialPrior, executableOnly: true });
    expect(ordinary).toMatchObject({ choices: ["talk"], outcomes: ["talk"] });
    const expanded = observe(s, actor, { socialPrior, executableOnly: true, expandedSchedule: true });
    expect(expanded).toMatchObject({ proposed: "accompany", outcomes: ["accompany"], excluded: ["wait"] });
  });

  it.each(["wait", "accompany"])("keeps an onstage %s executable", kind => {
    const { s, actor } = trip(false);
    const result = observe(s, actor, {
      executableOnly: true,
      socialPrior: ({ action }) => action.kind === kind ? 4 : 0,
    });
    expect(result).toMatchObject({ offstage: false, proposed: kind, excluded: [], outcomes: [kind] });
  });
});
