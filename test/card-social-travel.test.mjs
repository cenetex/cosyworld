import { describe, expect, it, vi } from "vitest";
import { advance } from "../v2/scripts/social-forks.mjs";
import { travelCases } from "../v2/scripts/social-travel.mjs";
import { actorBrainKey, withPlanRanker } from "../v2/card-game/world/ranker.mjs";
import { startAttend, startDwell, startStay } from "../v2/card-game/world/dwell.mjs";
import { plan, validateWorld } from "../v2/card-game/world.mjs";

const splits = ["train", "selection", "holdout"];
const hook = c => ({
  socialTravel: true,
  socialPrior: ({ action }) => action.kind === "accompany" ? 1 : 0,
  filter: (_, actor) => actor === c.actor,
});

describe("cooperative travel", () => {
  it("keeps seeds and journeys disjoint and balances the three roles", () => {
    const seeds = new Set(), journeys = new Set();
    for (const split of splits) {
      const cases = travelCases(split);
      expect(cases).toHaveLength({ train: 9, selection: 3, holdout: 6 }[split]);
      const roles = {};
      for (const { s, actor, target, destination, seed } of cases) {
        const role = actorBrainKey(s, actor);
        roles[role] = (roles[role] || 0) + 1;
        seeds.add(seed);
        journeys.add([actor, target, destination].join("/"));
      }
      const n = cases.length / 3;
      expect(roles).toEqual({ natural: n, crowned: n, uncrowned: n });
    }
    expect(seeds.size).toBe(18);
    expect(journeys.size).toBe(18);
    expect(() => travelCases("unknown")).toThrow();
  });

  it.each(splits)("executes every first choice and reaches the destination in %s", split => {
    for (const c of travelCases(split)) {
      const { s, progress, actor, target, destination, id, horizon } = c;
      validateWorld(s);
      expect(progress(s)).toBe(0);
      let choices;
      advance(s, { ...hook(c), selectSocialAction: d => { choices = d.choices; } });
      expect(choices.map(c => c.action.kind), id).toEqual(expect.arrayContaining(["talk", "accompany", "wait"]));
      for (const { action } of choices) {
        let w = advance(s, { ...hook(c), selectSocialAction: () => action.key });
        const recorded = w.memories[actor].learning.at(-1);
        expect(recorded.action.kind, action.key).toBe(action.kind);
        expect(recorded.goal).toMatchObject({ kind: "accompany", target, destination });
        if (action.kind === "accompany") {
          expect(progress(w)).toBe(id.endsWith("-introduction") ? 0 : 1);
          expect(recorded.after.met).toBe(Boolean(progress(w)));
        }
        if (id.endsWith("-introduction") && action.kind === "talk") {
          for (let i = 1; i < horizon && !progress(w); i++) w = advance(w, null);
          expect(progress(w), id).toBe(1);
        }
      }
    }
  });

  it("keeps shadow and unflagged execution identical to the ordinary player turn", () => {
    const c = travelCases("train")[1];
    const ordinary = advance(c.s, null);
    expect(advance(c.s, { ...hook(c), socialTravel: false })).toEqual(ordinary);
    expect(advance(c.s, { ...hook(c), shadow: true })).toEqual(ordinary);
    expect(c.progress(advance(c.s, hook(c)))).toBe(1);
  });

  it.each([
    ["attending", startAttend], ["dwelling", startDwell], ["staying", startStay],
  ])("keeps the leader in place while %s", (_, start) => {
    const c = travelCases("train")[2];
    start(c.s, c.actor);
    const socialPrior = vi.fn(({ action }) => action.kind === "accompany" ? 4 : 0);
    const w = advance(c.s, { ...hook(c), socialPrior });
    expect(w.actors[c.actor].place).toBe(c.s.actors[c.actor].place);
    expect(socialPrior).not.toHaveBeenCalled();
  });

  it("does not divert a companion already walking home", () => {
    const c = travelCases("train")[2];
    c.s.actors[c.target].homeward = true;
    const socialPrior = vi.fn(() => 4);
    withPlanRanker({ ...hook(c), socialPrior }, () => plan(c.s, c.actor));
    expect(socialPrior).not.toHaveBeenCalled();
  });

  it("preserves the mandatory escort even when the prior asks to wait", () => {
    const c = travelCases("train")[0];
    c.s.actors["greek-rhapsode"].place = c.destination;
    c.s.actors[c.actor].want.step = { verb: "bring", to: "greek-rhapsode" };
    const socialPrior = vi.fn(({ action }) => action.kind === "wait" ? 4 : 0);
    const ordinary = plan(c.s, c.actor);
    expect(ordinary.action.kind).toBe("accompany");
    expect(withPlanRanker({ ...hook(c), socialPrior }, () => plan(c.s, c.actor))).toEqual(ordinary);
    expect(socialPrior).not.toHaveBeenCalled();
  });
});
