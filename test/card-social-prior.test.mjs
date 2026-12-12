import { describe, expect, it, vi } from "vitest";
import { createWorld, plan } from "../v2/card-game/world.mjs";
import { privateView } from "../v2/card-game/learning.mjs";
import { withPlanRanker, createZeroWeights } from "../v2/card-game/world/ranker.mjs";
import { newWant, REFUSAL_LIMIT } from "../v2/card-game/want.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { act, reload } from "./helpers/play.mjs";

function station() {
  const w = questing(createWorld());
  w.actors.keeper.place = "station";
  w.actors.keeper.want = newWant("item", "bell", w.turn);
  w.items.lamp.holder = w.items.bell.holder = "vale";
  w.items.cloth.holder = "keeper";
  w.actors.vale.want = newWant("place", "pond", w.turn);
  w.actors.moth.want = null;
  return w;
}

function afterRefusal() {
  return act(act(station(), "wait"), "wait");
}

function withoutTrials(w) {
  const clone = structuredClone(w);
  delete clone.memories.keeper.learning;
  return clone;
}

describe("resident social planning", () => {
  it("uses the Keeper's measured failures when the room and log are identical", () => {
    const w = reload(afterRefusal());
    expect(plan(w, "keeper").action.kind).toBe("talk");
    expect(plan(withoutTrials(w), "keeper").action.kind).toBe("wait");
  });
});

function propose(w, options = {}, actor = "keeper") {
  let decision;
  const result = withPlanRanker({
    socialPrior: ({ action }) => action.kind === "wait" ? 1 : 0,
    onSocialChoice: (d) => { decision = d; },
    ...options,
  }, () => plan(w, actor));
  return { result, decision };
}

describe("optional social prior", () => {
  it("scores a cold start only within the selected goal and never invents trials", () => {
    const w = station();
    const before = structuredClone(w);
    const { result, decision } = propose(w, { weights: createZeroWeights() });
    expect(result.action.kind).toBe("wait");
    expect(result.learning).toBeUndefined();
    expect(decision.baseline.key).toBe("ask:keeper:bell:vale");
    expect(decision.choices.map((c) => c.action.key).sort()).toEqual([
      "ask:keeper:bell:vale", "give:keeper:cloth:vale", "give:keeper:oil:vale",
      "talk:keeper::vale", "wait:keeper::",
    ]);
    expect(decision.choices.every((c) => c.value === null && c.samples === 0)).toBe(true);
    expect(w).toEqual(before);
  });

  it.each(["wait", "give", "talk"])("measures a cold-start %s against the selected goal", (kind) => {
    const hook = {
      filter: (_, actor) => actor === "keeper",
      socialPrior: ({ action }) => action.kind === kind ? 1 : 0,
    };
    let w = station();
    for (let i = 1; i <= 3; i++) {
      w = reload(withPlanRanker(hook, () => act(w, "wait")));
      const records = w.memories.keeper.learning;
      expect(records).toHaveLength(i);
      expect(records.at(-1).goal).toMatchObject({ kind: "ask", item: "bell", target: "vale" });
      expect(records.at(-1)).not.toHaveProperty("prior");
    }
    const [first, second] = w.memories.keeper.learning;
    expect(first.action.kind).toBe(kind);
    expect(first.reward).toBeLessThan(0);
    expect(first.expected).toEqual({ value: null, samples: 0, local: 0 });
    expect(second.action.kind).toBe("ask");
  });

  it("records only executed actions when a shadow choice differs", () => {
    const w = station();
    const options = {
      socialPrior: ({ action }) => action.kind === "wait" ? 1 : 0,
      filter: (_, actor) => actor === "keeper",
      shadow: true,
    };
    expect(propose(w, options).decision.action.kind).toBe("wait");
    const played = reload(withPlanRanker(options, () => act(w, "wait")));
    expect(played.memories.keeper.learning.map((t) => t.action.kind)).toEqual(["ask"]);
    expect(played).toEqual(reload(act(w, "wait")));
  });

  it("damps the prior after a local sample and keeps the evidence private through replay", () => {
    const w = afterRefusal();
    const { result, decision } = propose(w);
    expect(result.action.kind).toBe("talk");
    expect(propose(withoutTrials(w)).result.action.kind).toBe("wait");
    expect(propose(reload(w)).result).toEqual(result);
    const wait = (d) => d.choices.find((c) => c.action.kind === "wait");
    const zero = propose(w, { socialPrior: () => 0 }).decision;
    expect(wait(decision)).toMatchObject({ prior: 1, value: -1, local: 1, samples: 1 });
    expect(wait(decision).score - wait(zero).score).toBeCloseTo(0.5);
    expect(w.memories.keeper.learning.at(-1)).not.toHaveProperty("prior");
    expect(privateView(w, "vale").memories.keeper.learning).toBeUndefined();
  });

  it("compares a bounded prediction with the adaptive baseline in shadow", () => {
    const w = afterRefusal();
    const selectSocialAction = vi.fn();
    const { result, decision } = propose(w, {
      shadow: true, selectSocialAction,
      socialPrior: ({ action }) => action.item === "oil" ? 999 : NaN,
    });
    expect(result).toEqual(plan(w, "keeper"));
    expect(decision.baseline.kind).toBe("talk");
    expect(decision.action.key).toBe("give:keeper:oil:vale");
    expect(decision.choices[0].prior).toBe(4);
    expect(decision.choices[1].prior).toBe(0);
    expect(selectSocialAction).not.toHaveBeenCalled();
  });

  it("removes inferred goals and measured estimates in the history ablation", () => {
    const w = afterRefusal();
    expect(propose(w, { ignoreHistory: true }).decision).toBeUndefined();
    w.log = w.log.filter((e) => e.actorId !== "keeper");
    const { result, decision } = propose(w, { ignoreHistory: true });
    expect(result.action.kind).toBe("wait");
    expect(result.learning).toBeUndefined();
    expect(decision.choices.every((c) => c.local === 0 && c.samples === 0 && c.value === null)).toBe(true);
    expect(propose(w).result.action.kind).toBe("talk");
  });

  it("permits replay only among safe choices after a refusal", () => {
    const w = afterRefusal();
    w.life.actors.keeper.attachments.oil = { from: "vale", turn: 0 };
    const { decision } = propose(w, { selectSocialAction: () => "ask:keeper:bell:vale" });
    expect(decision.choices.some((c) => c.action.kind === "ask" || c.action.item === "oil")).toBe(false);
    expect(decision.action.kind).toBe("talk");
    const { result } = propose(w, { selectSocialAction: () => "give:keeper:cloth:vale" });
    expect(result.action.key).toBe("give:keeper:cloth:vale");
  });

  it("retains a ready trade over unmeasured alternatives and replay overrides", () => {
    const w = station();
    w.actors.moth.place = "station";
    w.actors.moth.want = newWant("item", "oil", w.turn);
    w.items.bell.holder = "moth";
    w.log.push({ kind: "action", verb: "ask", actorId: "keeper", targetId: "moth", turn: w.turn });
    const trade = plan(w, "keeper").action;
    w.log.push({
      kind: "action", verb: "trade", actorId: "keeper", targetId: "moth", turn: w.turn,
      itemId: trade.item, receiveId: trade.receive, locationId: "station", accepted: false,
    });
    const selectSocialAction = vi.fn(() => "wait:keeper::");
    const { result, decision } = propose(w, { selectSocialAction });
    expect(result.action.kind).toBe("trade");
    expect(decision.choices).toHaveLength(1);
    expect(selectSocialAction).not.toHaveBeenCalled();
  });

  it("leaves quiet wants, deliveries, human and away plans, and filtered actors alone", () => {
    const w = station();
    const socialPrior = vi.fn(() => 0);
    const options = { socialPrior, weights: createZeroWeights() };
    expect(propose(w, { ...options, filter: () => false }).result).toEqual(plan(w, "keeper"));
    w.actors.vale.want = newWant("item", "oil", w.turn);
    expect(propose(w, options, "vale").result).toEqual(plan(w, "vale"));
    w.actors.keeper.want.refusals = REFUSAL_LIMIT;
    expect(propose(w, options).result.action.kind).toBe("wait");
    w.actors.keeper.want = { ...newWant("item", "bell", 0), step: { verb: "give", to: "vale" } };
    w.items.bell.holder = "keeper";
    expect(propose(w, options).result.action.key).toBe("give:keeper:bell:vale");
    Object.assign(w, { sharedVersion: 1, controlledActors: [], heldActors: ["vale"] });
    expect(propose(w, options, "vale").result).toEqual(plan(w, "vale"));
    expect(socialPrior).not.toHaveBeenCalled();
  });
});
