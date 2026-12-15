import { questing } from "./helpers/first-quest.mjs";
import { describe, it, expect } from "vitest";
import {
  createWorld as baseCreateWorld,
  expects,
  legalActions,
  people,
  plan,
  play,
  encodeSave,
  decodeSave,
} from "../v2/card-game/world.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { act, reload } from "./helpers/play.mjs";
// Play here starts past the pond, where the first quest begins.
const createWorld = (...args) => questing(baseCreateWorld(...args));
import { enableMotives, recordReaction } from "../v2/card-game/motives.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import {
  reconsiderPlan,
  requestConditions,
} from "../v2/card-game/learning.mjs";
import {
  actionEstimate,
  TRIAL_LIMIT,
} from "../v2/card-game/adaptive-learning.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";

function setup() {
  const w = enableMotives(createWorld());
  w.actors.keeper.place = "station";
  w.actors.keeper.want = newWant("item", "bell", w.turn);
  w.items.lamp.holder = "vale";
  w.items.bell.holder = "vale";
  w.items.cloth.holder = "keeper";
  w.actors.vale.want = { kind: "place", target: "pond", since: 0, refusals: 0 };
  // Pip wants nothing for now, so it does not contest Vale's lamp.
  w.actors.moth.want = null;
  return w;
}
// The full flask stays on the station floor; the keeper’s least-valued spare is the lamp.
function spareWorld() {
  const w = setup();
  w.items.lamp.holder = "keeper";
  w.items.oil.holder = "station";
  return w;
}
// A ring leaves a grudge. The keeper refuses the lamp gift and can still trade for the bell.
function grudgeWorld() {
  const w = spareWorld();
  recordReaction(w, { kind: "ring", actor: "vale" }, ["keeper"], false, { seq: w.eventSeq });
  return w;
}
const history = (w) => w.memories.vale.learning || [];
function choice(w, item = "oil", kind = "ask") {
  const offers = legalActions(w).filter((a) => expects(w, a));
  const action = offers.find(
    (a) => a.kind === kind && (kind === "trade" ? a.receive : a.item) === item,
  );
  expect(action).toBeDefined();
  return reconsiderPlan(w, "vale", { action, reason: "Seek the item." }, offers);
}
// Each probe keeps the state and legal choices fixed and varies the retained play records.
function probe(records, start = setup) {
  const w = start();
  w.log = [];
  w.turn = records.length * 5 + 1;
  w.revision = w.turn;
  // Travellers far away may have acted already; their events stay counted.
  w.eventSeq = Math.max(w.eventSeq, records.length + 2);
  for (const g of w.motives.grievances.keeper) g.lastTouched = w.turn;
  w.memories.vale.learning = structuredClone(records).map((t, i) => ({
    ...t,
    seq: i + 2,
    turn: i * 5 + 1,
  }));
  return reload(w);
}
function estimate(w, trial) {
  return actionEstimate(w, "vale", trial.goal, trial.conditions, trial.action);
}
describe("adaptive action learning", () => {
  it("chooses different actions in the same situation from different measured histories", () => {
    const asked = act(spareWorld(), { kind: "ask", item: "lamp" });
    const traded = act(spareWorld(), { kind: "trade", item: "bell" });
    expect(history(asked)[0].reward).toBe(23);
    expect(history(traded)[0].reward).toBe(19);
    const byRequest = choice(probe(history(asked), spareWorld), "lamp");
    const byTrade = choice(probe(history(traded), spareWorld), "lamp");
    expect(byRequest.action.kind).toBe("ask");
    expect(byTrade.action.kind).toBe("trade");
    expect(byTrade.action.item).toBe("bell");
    expect(byTrade.learning.expected.samples).toBe(1);
    expect(byTrade.learning.expected.value).toBe(19);
  });
  it.each([false, true])(
    "keeps a ready trade above an old request success after a fresh refusal: %s",
    (withRefusal) => {
      const success = history(act(spareWorld(), { kind: "ask", item: "lamp" }));
      const refusal = withRefusal ? history(act(grudgeWorld(), { kind: "ask", item: "lamp" })) : [];
      const w = probe([...success, ...refusal], grudgeWorld);
      const before = structuredClone(w);
      const next = choice(w, "lamp", "trade");
      expect(next.action.kind).toBe("trade");
      expect(next.learning).toBeUndefined();
      expect(w).toEqual(before);
      const result = play(w, next.action);
      expect(result.ok).toBe(true);
      expect(result.state.items.lamp.holder).toBe("vale");
      expect(history(result.state).at(-1)).toMatchObject({
        action: { kind: "trade" },
        reward: 19,
        after: { met: true },
      });
    },
  );
  it("chooses a higher learned request value over a ready trade in matched conditions", () => {
    const w = probe(history(act(spareWorld(), { kind: "ask", item: "lamp" })), spareWorld);
    const next = choice(w, "lamp", "trade");
    expect(next.action.kind).toBe("ask");
    expect(next.learning.expected).toEqual({ value: 23, samples: 1, local: 1 });
    const result = play(w, next.action);
    expect(result.ok).toBe(true);
    expect(result.state.items.lamp.holder).toBe("vale");
    expect(history(result.state).at(-1).reward).toBe(23);
  });
  it("revises a successful approach after recent failures", () => {
    const success = history(act(spareWorld(), { kind: "ask", item: "lamp" }));
    expect(choice(probe(success, grudgeWorld), "lamp").action.kind).toBe("ask");
    const failures = Array.from(
      { length: 6 },
      () => history(act(grudgeWorld(), { kind: "ask", item: "lamp" })).at(-1),
    );
    const learned = probe([...success, ...failures], grudgeWorld);
    const next = choice(learned, "lamp");
    expect(next.action.kind).not.toBe("ask");
    expect(next.learning.exploring).toBe(true);
    const ask = next.learning.alternatives.find((a) => a.action.kind === "ask");
    expect(ask.samples).toBe(7);
    expect(ask.value).toBeLessThan(0);
  });
it("gives an earlier helpful gift credit when the later request reaches the goal", () => {
    let w = act(setup(), { kind: "ask", item: "cloth" });
    w = act(w, { kind: "give", item: "bell", target: "keeper" });
    const gift = history(w).at(-1);
    expect(gift.action.kind).toBe("give");
    expect(gift.reward).toBe(-3);
    expect(estimate(w, gift).value).toBe(-3);
    w = act(w, { kind: "ask", item: "cloth" });
    expect(w.items.cloth.holder).toBe("vale");
    expect(estimate(w, gift).value).toBe(13.1);
    expect(history(w).at(-1).after.met).toBe(true);
  });
  it("keeps a changed situation outside the earlier action's credit chain", () => {
    let w = act(setup(), { kind: "ask", item: "cloth" });
    w = act(w, { kind: "give", item: "bell", target: "keeper" });
    const gift = history(w).at(-1);
    w = act(w, { kind: "drop", item: "lamp" });
    w = act(w, { kind: "ask", item: "cloth" });
    expect(history(w).at(-1).after.met).toBe(true);
    expect(estimate(w, gift).value).toBe(-3);
  });
  it("records an idle attempt's actual result and lowers its value as time passes", () => {
    let w = setup();
    w.items.bell.holder = "keeper";
    w = act(w, { kind: "ask", item: "oil" });
    w = act(w, "wait");
    const first = history(w).at(-1);
    expect(first.action.kind).toBe("wait");
    expect(first.reward).toBe(-1);
    w = act(w, "wait");
    expect(history(w).at(-1).expected.samples).toBe(1);
    expect(estimate(w, first).value).toBeLessThan(-1);
  });
  it("keeps exploration, values and measured outcomes through a save round trip", () => {
    let w = act(setup(), { kind: "ask", item: "oil" });
    w = act(w, { kind: "talk", target: "keeper" });
    const before = structuredClone(w);
    const next = choice(w);
    expect(next.learning.alternatives.length).toBeGreaterThan(1);
    expect(next.action.key).toBeDefined();
    expect(choice(reload(w))).toEqual(next);
    expect(w).toEqual(before);
  });
  it("learns independently for each avatar and target", () => {
    const traded = act(setup(), { kind: "trade", item: "bell" });
    const w = probe(history(traded));
    expect(choice(w).action.kind).toBe("trade");
    expect(w.memories.keeper.learning || []).toEqual([]);
    const action = legalActions(w).find(
      (a) => a.kind === "talk" && a.target === "moth",
    );
    if (action)
      expect(reconsiderPlan(w, "vale", { action }, legalActions(w))).toEqual({
        action,
      });
  });
  it("keeps a bounded recent history with usable source evidence", () => {
    let w = setup();
    w.items.bell.holder = "keeper";
    w.turn = w.revision = 10;
    w.actors.keeper.want = null;
    w.actors.keeper.completedQuest = {
      want: { ...people.keeper.want, since: 0, refusals: 0 },
      by: "vale",
      turn: w.turn,
    };
    w.actors.moth.metTurn = 10;
    w = act(w, { kind: "ask", item: "oil" });
    for (let i = 0; i < TRIAL_LIMIT + 2; i++) w = act(w, "wait");
    const trials = history(w);
    expect(trials.map(({ turn }) => turn)).toEqual(
      Array.from({ length: TRIAL_LIMIT }, (_, i) => w.turn - TRIAL_LIMIT + 1 + i),
    );
    for (const { seq, turn, evidence, before, after } of trials) {
      const event = w.log.find((entry) => entry.seq === seq);
      expect(event).toMatchObject({ turn, actorId: "vale", verb: "wait", text: evidence });
      expect(before.met).toBe(false);
      expect(after.met).toBe(false);
    }
  });
  it("checks rewards, observations, action fields and source events in saves", () => {
    const w = act(setup(), { kind: "ask", item: "oil" });
    for (const change of [
      (t) => (t.reward = 19),
      (t) => (t.before.trust = 3),
      (t) => (t.after.met = true),
      (t) => (t.action.receive = "bell"),
      (t) => (t.expected.samples = 33),
      (t) => (t.conditions = "[]"),
      (t) => (t.afterConditions = "invalid"),
      (t) => (t.evidence = "A different event."),
    ]) {
      const broken = structuredClone(w);
      change(history(broken)[0]);
      expect(() => decodeSave(JSON.stringify(broken))).toThrow();
    }
  });
  it("keeps measured trials private in shared views", () => {
    const w = act(setup(), { kind: "ask", item: "oil" });
    const shared = dispatchShared({ op: "create", save: encodeSave(w) }).world;
    for (const actor of ["vale", "mara"]) {
      const view = dispatchShared({
        op: "view",
        world: shared,
        actor,
        claimed: ["vale", "mara"],
        present: ["vale", "mara"],
      }).world;
      expect(Boolean(view.memories.vale.learning)).toBe(actor === "vale");
    }
  });
  it("starts a fresh local estimate after conditions change", () => {
    const w = act(setup(), { kind: "ask", item: "oil" });
    const previous = requestConditions(w, {
      kind: "ask",
      actor: "vale",
      target: "keeper",
      item: "oil",
    });
    w.actors.keeper.trust.vale = 2;
    const next = choice(w);
    const ask = next.learning.alternatives.find((a) => a.action.kind === "ask");
    expect(ask.local).toBe(0);
    expect(ask.samples).toBe(1);
    expect(
      requestConditions(w, {
        kind: "ask",
        actor: "vale",
        target: "keeper",
        item: "oil",
      }),
    ).not.toBe(previous);
  });
  it("keeps an older open goal out of a new want", () => {
    const w = act(setup(), { kind: "ask", item: "oil" });
    const action = legalActions(w).find(
      (a) => a.kind === "talk" && a.target === "keeper",
    );
    const selected = { action, reason: "Wait for the next meeting." };
    expect(
      reconsiderPlan(w, "vale", selected, legalActions(w)).learning,
    ).toBeDefined();
    w.actors.vale.want = { kind: "place", target: "attic", since: w.turn, refusals: 0 };
    expect(reconsiderPlan(w, "vale", selected, legalActions(w))).toEqual(
      selected,
    );
  });
  it("records explored offstage trials and excludes unexecutable offstage waits", () => {
    let w = baseCreateWorld({ seed: 30001, packScopes: { "greek-drama": "full" } });
    for (let i = 0; i < 80; i++) {
      const wait = legalActions(w).find((a) => a.kind === "wait" && !a.sleep);
      const res = play(w, wait);
      expect(res.ok).toBe(true);
      w = res.state;
    }
    const trials = Object.entries(w.memories)
      .filter(([id]) => id !== "vale")
      .flatMap(([, m]) => m?.learning || [])
      .filter((t) => t.version === 2);
    expect(trials.length).toBeGreaterThanOrEqual(2);
    expect(trials.map((t) => t.action.kind)).toContain("talk");
    expect(trials.map((t) => t.action.kind)).not.toContain("wait");
    expect(decodeSave(encodeSave(w))).toEqual(w);
  });
  it("credits an offstage resident's helpful gift across a full daylight cycle", () => {
    const w = setup();
    w.actors.vale.place = "pond";
    w.actors.keeper.place = "station";
    w.actors.moth.place = "station";
    w.actors.moth.want = newWant("item", "cloth", w.turn);
    w.items.bell.holder = "moth";
    w.items.cloth.holder = "keeper";
    const goal = { kind: "ask", target: "keeper", item: "cloth", destination: null };
    const beforeGive = requestConditions(w, { ...goal, actor: "moth" });
    const giveTrial = {
      version: 2,
      seq: 2,
      turn: 29,
      goal,
      intent: JSON.stringify(["item", "cloth"]),
      conditions: beforeGive,
      before: { met: false, trust: 0, held: 1, strain: 0 },
      expected: { value: null, samples: 0, local: 0 },
      action: { kind: "give", target: "keeper", item: "bell", receive: null, destination: null },
      after: { met: false, trust: 1, held: 0, strain: 0 },
      afterConditions: beforeGive,
      reward: -3,
      evidence: "Pip gives Bell to The Keeper.",
    };
    w.actors.keeper.trust.moth = 1;
    w.items.bell.holder = "keeper";
    const afterGive = requestConditions(w, { ...goal, actor: "moth" });
    giveTrial.afterConditions = afterGive;
    const askTrial = {
      version: 2,
      seq: 3,
      turn: 29 + DAYLIGHT_TURNS,
      goal,
      intent: JSON.stringify(["item", "cloth"]),
      conditions: afterGive,
      before: { met: false, trust: 1, held: 0, strain: 0 },
      expected: { value: null, samples: 0, local: 0 },
      action: { kind: "ask", target: "keeper", item: "cloth", receive: null, destination: null },
      after: { met: true, trust: 1, held: 1, strain: 0 },
      afterConditions: afterGive,
      reward: 23,
      evidence: "Pip asks The Keeper for Black cloth.",
    };
    w.memories.moth.learning = [giveTrial, askTrial];
    expect(actionEstimate(w, "moth", goal, beforeGive, giveTrial.action).value).toBe(13.1);
    askTrial.turn = 29 + DAYLIGHT_TURNS + 7;
    expect(actionEstimate(w, "moth", goal, beforeGive, giveTrial.action).value).toBe(-3);
  });
  it("respects canExecute in live reconsiderPlan when no social prior is set", () => {
    const w = act(setup(), { kind: "ask", item: "oil" });
    const offers = legalActions(w).filter((a) => expects(w, a));
    const ask = offers.find((a) => a.kind === "ask" && a.item === "oil");
    const onlyTalkOrAsk = (a) => a.kind === "ask" || a.kind === "talk";
    const revised = reconsiderPlan(w, "vale", { action: ask }, offers, null, onlyTalkOrAsk);
    expect(revised.action.kind).toBe("talk");
    expect(revised.learning.alternatives.every((c) => onlyTalkOrAsk(c.action))).toBe(true);
    expect(plan(w, "vale", onlyTalkOrAsk).action.kind).not.toBe("wait");
  });
  it("adapts after a single refusal when relationship strain shifts from an earlier success", () => {
    const success = history(act(spareWorld(), { kind: "ask", item: "lamp" }));
    const oneFailure = history(act(grudgeWorld(), { kind: "ask", item: "lamp" }));
    const learned = probe([...success, ...oneFailure], grudgeWorld);
    const next = choice(learned, "lamp");
    expect(next.action.kind).not.toBe("ask");
    const ask = next.learning.alternatives.find((a) => a.action.kind === "ask");
    expect(ask.local).toBe(1);
    expect(ask.value).toBeLessThan(1);
    const twoFailures = [...oneFailure, ...oneFailure];
    const afterTwo = choice(probe([...success, ...twoFailures], grudgeWorld), "lamp");
    expect(afterTwo.learning.alternatives.find((a) => a.action.kind === "ask").value).toBeLessThan(0);
  });
  it("transfers same-partner experience to a new wanted item in the same trust and strain regime", () => {
    const failedAsk = history(act(grudgeWorld(), { kind: "ask", item: "lamp" }));
    const goodTrade = history(act(grudgeWorld(), { kind: "trade", item: "bell" }));
    const w = probe([...failedAsk, ...goodTrade], () => {
      const s = grudgeWorld();
      s.items.lamp.holder = "station";
      s.items.oil.holder = "keeper";
      s.actors.keeper.want = newWant("item", "bell", s.turn);
      return s;
    });
    const next = choice(w, "oil", "ask");
    expect(next.action.kind).toBe("trade");
    expect(next.action.receive).toBe("oil");
    expect(next.lessonSeq).toBe(history(w).at(-1).seq);
    const freshRegime = probe([...failedAsk, ...goodTrade], () => {
      const s = spareWorld();
      s.items.lamp.holder = "station";
      s.items.oil.holder = "keeper";
      return s;
    });
    expect(choice(freshRegime, "oil", "ask").action.kind).toBe("ask");
  });
  it("explores an untried legal trade before idle ties after an ask refusal", () => {
    const w = act(grudgeWorld(), { kind: "ask", item: "lamp" });
    const next = choice(w, "lamp", "ask");
    expect(next.action.kind).toBe("trade");
    expect(next.action.receive).toBe("lamp");
    expect(next.learning.exploring).toBe(true);
  });
  it("generalizes grudge-regime lessons across partners using only private memory", () => {
    const failedAsk = history(act(grudgeWorld(), { kind: "ask", item: "lamp" }));
    const goodTrade = history(act(grudgeWorld(), { kind: "trade", item: "bell" }));
    const w = probe([...failedAsk, ...goodTrade], () => {
      const s = spareWorld();
      s.actors.moth.place = "station";
      s.actors.moth.want = newWant("item", "bell", s.turn);
      s.items.oil.holder = "moth";
      recordReaction(s, { kind: "threaten", actor: "vale", target: "moth" }, ["moth"], false, { seq: s.eventSeq });
      return s;
    });
    for (const g of w.motives.grievances.moth) g.lastTouched = w.turn;
    const offers = legalActions(w).filter((a) => expects(w, a));
    const askMoth = offers.find((a) => a.kind === "ask" && a.target === "moth" && a.item === "oil");
    expect(askMoth).toBeDefined();
    const next = reconsiderPlan(w, "vale", { action: askMoth }, offers);
    expect(next.action.kind).toBe("trade");
    expect(next.action.target).toBe("moth");
    expect(next.action.receive).toBe("oil");
    expect(w.memories.moth.learning || []).toEqual([]);
  });
});
