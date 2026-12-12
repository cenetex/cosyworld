import { describe, expect, it } from "vitest";
import { auditWorld, options, paired, summarize, trackChoices } from "../v2/scripts/audit-social-worlds.mjs";

describe("ordinary-world social audit", () => {
  it("counts only a matching outcome for each proposal and tracks reversals outside the log", () => {
    const t = trackChoices("player");
    const action = { key:"give:a:x:b", kind:"give", actor:"a", target:"b", item:"x" };
    const wait = { key:"wait:a::", kind:"wait", actor:"a" };
    const d = { world:{turn:4}, actor:"a", action, baseline:wait, schedulerExcluded:[wait], offstage:true };
    t.record(d);
    t.observe({...action,turn:3});
    t.observe({...action,turn:4,actor:"c"});
    t.observe({...action,turn:4,target:"c"});
    t.observe({...action,turn:4,item:"y"});
    expect(t.summary().executed).toBe(0);
    t.observe({...action,turn:4,accepted:true,useful:true});
    t.record({...d, action:wait, schedulerExcluded:[]});
    t.observe({kind:"ask",actor:"a",target:"b",item:"x",turn:5,accepted:true});
    t.observe({kind:"ask",actor:"c",target:"b",item:"x",turn:5,accepted:false});
    t.observe({kind:"ask",actor:"player",turn:6,accepted:false});
    expect(t.summary()).toMatchObject({proposed:2, executed:1, skipped:1, changes:1, refusals:1,
      excluded:{wait:1}, acceptedDeals:1, usefulDeals:0, reversals:1});
  });

  it("distinguishes executed requests from scheduler-skipped waits and keeps shadow saves identical", () => {
    const prefer = kind => ({socialPrior:({action}) => action.kind === kind ? 4 : 0});
    const rules = auditWorld("rules", null, 21000, 30);
    const wait = auditWorld("wait", prefer("wait"), 21000, 30);
    const shadow = auditWorld("shadow", {...prefer("wait"),shadow:true}, 21000, 30);
    const ask = auditWorld("ask", prefer("ask"), 21000, 30);
    expect(wait.skipped).toBeGreaterThan(0);
    expect(wait.proposals.some(p => !p.executed && p.kind === "wait")).toBe(true);
    expect(ask.proposals.some(p => p.executed && p.kind === "ask")).toBe(true);
    expect(shadow.proposed).toBeGreaterThan(0);
    expect(shadow.hash).toBe(rules.hash);
    expect(shadow.moves).toBe(rules.moves);
    expect(Object.keys(rules.firstGoals)).toHaveLength(rules.goals);
  }, 30000);

  it("pairs by seed regardless of completion order and rejects missing or duplicate results", () => {
    const config = options(["--policies","rules,trial","--count","3","--start","41"]);
    const rows = [0,1,2].flatMap(i => config.policies.map(policy => ({
      ...trackChoices("player").summary(), policy, seed:41+i, turns:32,
      firstGoals:{a:policy === "rules" ? 7 : 6}, goals:policy === "rules" ? 2 : i + 1,
    })));
    const summary = summarize(rows, config);
    expect(summarize([...rows].reverse(), config)).toEqual(summary);
    expect(summary[1].vsRules).toMatchObject({
      goals:{wins:1,ties:1,losses:1,meanDelta:0},
      matchedFirstGoals:{count:3,turnsSaved:3},
    });
    expect(paired([1,1,1]).bootstrap95).toEqual([1,1]);
    expect(() => summarize(rows.slice(1),config)).toThrow();
    expect(() => summarize([rows[1],...rows.slice(1)],config)).toThrow();
    expect(() => options(["--workers","0"])).toThrow();
    expect(() => options(["--policies","rules,rules"])).toThrow();
  });
});
