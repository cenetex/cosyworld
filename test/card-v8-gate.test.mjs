import { expect, it } from "vitest";
import { learnedPlan } from "../v2/card-game/adaptive-learning.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave } from "../v2/card-game/world.mjs";
import { withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { advance, scenario } from "../v2/scripts/social-forks.mjs";
import { travelCases } from "../v2/scripts/social-travel.mjs";
import { crowdCases } from "../v2/scripts/social-crowds.mjs";
import { policies } from "../v2/scripts/v7-policies.mjs";
import { gatedPolicy, gatedV8Policy, hybridV8Policy } from "../v2/scripts/v8-gate.mjs";
import { opening } from "../v2/scripts/audit-v8-gate.mjs";

it.each([["moth","request"], ["greek-elder","faction"]])(
  "preserves the complete adaptive plan for a disabled %s goal", (actor, task) => {
    const {s} = scenario(1212, actor, 0, false);
    const gates = [];
    const hook = {
      ...gatedPolicy(d => gates.push(d)), filter: (_, id) => id === actor,
      socialPrior() { throw Error("Abstention should skip all model calls"); },
      onSocialChoice() { throw Error("Abstention should report no proposal"); },
    };
    let ordinary = s, gated = s;
    for (let i=0; i<4; i++) {
      ordinary = advance(ordinary, null);
      gated = advance(gated, hook);
      expect(encodeSave(gated)).toBe(encodeSave(ordinary));
    }
    expect(gates[0]).toEqual({actor, task, reason:"disabled"});
  },
);

it("preserves the ordinary ship caller, command sequence and save with the marked clue", () => {
  const baseline = opening(32000, "rules", 10);
  const gated = opening(32000, "gated", 10);
  expect(baseline.caller).toBeTruthy();
  expect(gated).toMatchObject({save:baseline.save, player:baseline.player, caller:baseline.caller, harbor:true, proposed:0});
});

it("leaves claimed travel partners to the adaptive planner, even while away", () => {
  const {s, actor, target, destination} = travelCases("selection")[1];
  const gates = [];
  const {socialGate} = gatedPolicy(d => gates.push(d));
  const goal = {kind:"accompany", target, destination};
  expect(socialGate(s, actor, goal, [])).toBeTypeOf("function");
  expect(socialGate({...s, heldActors:[target], controlledActors:[]}, actor, goal, [])).toBeNull();
  expect(gates.at(-1)).toEqual({actor, task:"travel", reason:"player"});
});

it("keeps supported travel and contested choices executable", () => {
  for (const [task, f] of [["travel", travelCases("selection")[1]], ["allocation", crowdCases("train")[0]]]) {
    const gates = [], choices = [];
    const filter = (_, id) => id === f.actor;
    const gated = advance(f.s, {
      ...gatedPolicy(d => gates.push(d)), filter, onSocialChoice:d => choices.push(d),
    });
    expect(gates).toEqual([{actor:f.actor, task, reason:"supported"}]);
    expect(choices).toHaveLength(1);
    expect(choices[0].action.key).not.toBe(choices[0].baseline.key);
    expect(encodeSave(gated)).toBe(encodeSave(advance(f.s, {...policies.neural, filter})));
  }
});

it("falls back when the scheduler excludes every alternative", () => {
  const f = travelCases("selection")[1];
  const hook = {...gatedPolicy(), filter:(_, id) => id === f.actor,
    onSocialChoice() { throw Error("No executable proposal expected"); }};
  const reject = () => false;
  const s = f.s;
  const {socialGate} = hook;
  expect(socialGate(s, f.actor, {kind:"accompany", target:f.target}, [])).toBeTypeOf("function");
  const actions = [ {kind:"talk", key:"talk", actor:f.actor, target:f.target} ];
  const selected = {action:actions[0]};
  const travelAction = {kind:"accompany", actor:f.actor, target:f.target, destination:f.destination};
  const result = learnedPlan(s, f.actor, selected, actions, () => "", {
    ...hook, eligible:() => true, canExecute:reject, travelAction,
  });
  expect(result).toBe(selected);
});

it("keeps a winning trade but rejects other overrides in the same request", () => {
  const {s, actor, item} = scenario(1212, "moth", 0, true);
  const gates = [];
  const hook = {...gatedPolicy(d => gates.push(d)), filter:(_, id) => id === actor};
  const traded = advance(s, hook);
  expect(gates[0].reason).toBe("tradeOnly");
  expect(traded.items[item].holder).toBe(actor);
  const abstained = advance(s, {...hook, socialPrior:({action}) => action.kind === "talk" ? 4 : -4,
    onSocialChoice() { throw Error("A non-trade override should be suppressed"); }});
  expect(encodeSave(abstained)).toBe(encodeSave(advance(s, null)));
});

it("gates v8 neural choices safely away from human targets while preserving opening play", () => {
  const {s, actor, target, destination} = travelCases("selection")[1];
  const gates = [];
  const {socialGate} = gatedV8Policy(d => gates.push(d));
  expect(socialGate(s, actor, {kind:"accompany", target, destination}, [])).toBeTypeOf("function");
  expect(socialGate({...s, heldActors:[target], controlledActors:[]}, actor, {kind:"accompany", target, destination}, [])).toBeNull();
  expect(gates.at(-1)).toEqual({actor, task:"travel", reason:"player"});
  const baseline = opening(32000, "rules", 10);
  const v8Gated = opening(32000, "v8Gated", 10);
  const v8Hybrid = opening(32000, "v8Hybrid", 10);
  expect(v8Gated).toMatchObject({player:baseline.player, caller:baseline.caller, harbor:true, reversals:0});
  expect(v8Hybrid).toMatchObject({player:baseline.player, caller:baseline.caller, harbor:true, reversals:0, refusals:baseline.refusals});
  expect(hybridV8Policy().idleOnly).toBe(true);
  expect(hybridV8Policy().socialPrior).toBeTypeOf("function");
});

it("applies hybrid v8 + idle ranker by default in live dispatchShared while honoring explicit null override", () => {
  const f = travelCases("selection")[1];
  const created = dispatchShared({ op: "create", save: encodeSave(f.s), seed: f.seed });
  const view = dispatchShared({ op: "view", world: created.world, actor: "vale", claimed: ["vale"], present: ["vale"] });
  const wait = view.actions.find(a => a.kind === "wait" && !a.sleep && !a.guards);
  const live = dispatchShared({ op: "play", world: created.world, action: wait, actor: "vale", claimed: ["vale"], present: ["vale"] });
  const explicitHybrid = withPlanRanker(hybridV8Policy(), () =>
    dispatchShared({ op: "play", world: created.world, action: wait, actor: "vale", claimed: ["vale"], present: ["vale"] }));
  const explicitRules = withPlanRanker(null, () =>
    dispatchShared({ op: "play", world: created.world, action: wait, actor: "vale", claimed: ["vale"], present: ["vale"] }));
  expect(encodeSave(live.world)).toBe(encodeSave(explicitHybrid.world));
  expect(encodeSave(live.world)).not.toBe(encodeSave(explicitRules.world));
});
