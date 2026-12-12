import { expect, it } from "vitest";
import { evaluateTravel, fitTravel, travelBranches, travelFeatures, travelPairs } from "../v2/scripts/v8-travel.mjs";

it("keeps matched controls in their split and masks hidden trust and private memories", () => {
  const seen = new Set();
  for (const split of ["train", "selection", "holdout"]) {
    const { original, trusted } = travelPairs(split);
    for (const { seed } of original) {
      expect(seen.has(seed)).toBe(false);
      seen.add(seed);
    }
    for (const copy of trusted) {
      const f = original.find(c => c.seed === copy.seed);
      const features = c => travelFeatures({ world: c.s, actor: c.actor, goal: c });
      expect(f.s.actors[f.target].trust[f.actor]).toBe(0);
      expect(copy.s.actors[f.target].trust[f.actor]).toBe(2);
      copy.s.memories[copy.target].learning = [{ reward: 20 }];
      expect(features(copy)).toEqual(features(f));
    }
  }
});

it("counts only the actor's latest resolved invitation to this companion and destination", () => {
  const { actor, target, destination, s: world } = travelPairs("train").original[0];
  const refused = () => travelFeatures({ world, actor, goal: { target, destination } })[3];
  const event = { actorId: actor, targetId: target, destinationId: destination, verb: "accompany", accepted: false };
  expect(refused()).toBe(0);
  world.log.push({ ...event, actorId: "vale" }, { ...event, destinationId: "elsewhere" }, { ...event, generated: true });
  expect(refused()).toBe(0);
  world.log.push(event, { ...event, accepted: undefined });
  expect(refused()).toBe(1);
  world.log.push({ ...event, accepted: true });
  expect(refused()).toBe(0);
});

it("learns from actual refusal, introduction and recovery branches, paying the trusted-control delay", () => {
  const { original, trusted } = travelPairs("train");
  const cases = [original[0], original[1], trusted[0]];
  const groups = cases.flatMap(travelBranches);
  const stage = name => groups.find(g => g.id === cases[0].id && g.stage === name);
  const choice = (group, kind) => group.rows.find(r => r.kind === kind);
  expect(choice(stage("opening"), "accompany")).toMatchObject({ refusals: 1, arrived: 0 });
  expect(choice(stage("opening"), "talk")).toMatchObject({ turns: 2, arrived: 1 });
  expect(choice(stage("talk"), "accompany")).toMatchObject({ turns: 1, arrived: 1 });
  expect(stage("refusal").features).toEqual([1, 1, 0, 1, 0, 0]);
  expect(choice(stage("refusal"), "accompany")).toBeUndefined();
  expect(choice(stage("refusal"), "talk").arrived).toBe(1);
  expect(stage("recovery").features).toEqual([1, 1, 1, 1, 1, 1]);
  expect(choice(stage("recovery"), "accompany").arrived).toBe(1);
  const { weights, prior } = fitTravel(groups);
  expect(fitTravel(groups).weights).toEqual(weights);
  expect(evaluateTravel(cases.slice(0, 2))).toMatchObject({ refusals: 1 });
  expect(evaluateTravel(cases.slice(0, 2), prior)).toMatchObject({ arrivals: 2, refusals: 0, turns: 3 });
  expect(evaluateTravel([trusted[0]])).toMatchObject({ arrivals: 1, turns: 1 });
  expect(evaluateTravel([trusted[0]], prior)).toMatchObject({ arrivals: 1, turns: 2 });
}, 30000);
