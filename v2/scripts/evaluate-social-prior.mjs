import { pathToFileURL } from "node:url";
import { createWorld, encodeSave, decodeSave, validateWorld } from "../card-game/world.mjs";
import { actorEffectiveLevel } from "../card-game/world/ecosystem.mjs";
import { createOutcomeCounter, withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { grievanceActive } from "../card-game/knowledge.mjs";
import { makeSocialPrior, socialChecksum } from "../card-game/world/social-prior.mjs";
import { deserializeWeights } from "../card-game/world/ranker.mjs";
import models from "../card-game/world/social-prior-weights.json" with { type: "json" };
import raw from "../card-game/world/ranker-weights.json" with { type: "json" };
import { advance, scenario } from "./social-forks.mjs";

const socialPrior = makeSocialPrior(models.neural);
const policies = {
  rules: null, v4: { weights: deserializeWeights(raw), filter: (_, actor) => actor !== "vale" },
  linear: { socialPrior: makeSocialPrior(models.linear) },
  noTrials: { socialPrior, ignoreHistory: true },
  firstExact: { socialPrior: input => input.estimate.local ? 0 : socialPrior(input) },
  hybrid: { socialPrior },
};
const trust = s => Object.values(s.actors).flatMap(a => Object.values(a.trust || {})).reduce((a,b) => a+b,0);

export function run(policy, seed, fixture, config = policies[policy]) {
  const { s, actor, item } = fixture ?? {s:createWorld({seed,packScopes:{"greek-drama":"full"}})};
  const ids = Object.keys(s.actors).filter(id => id !== "vale");
  const counter = createOutcomeCounter(id => id !== "vale");
  let w = s, changes = 0, decisions = 0, cloth = 0, knockouts = 0, reached = 0;
  const times = [];
  const hook = config && {...config, onSocialChoice({action, baseline}) {
    decisions++;
    if (action.key !== baseline.key) changes++;
  }};
  const observe = e => {
    counter.observe(e);
    if (e.kind === "give" && e.item === "cloth" && e.accepted &&
        [e.actor,e.target].sort().join() === "keeper,moth") cloth++;
  };
  const turns = fixture ? 4 : 96;
  withOutcomeTelemetry(observe, () => {
    for (let i=0; i<turns; i++) {
      const before = w, start = performance.now();
      w = advance(w, hook, !fixture && seed % 2 === 1 && i % 6 === 0);
      times.push(performance.now() - start);
      if (fixture && w.items[item].holder === actor && !reached) reached = i + 1;
      for (const id of ids) if (w.actors[id].beatenAt != null &&
        w.actors[id].beatenAt !== before.actors[id].beatenAt) knockouts++;
    }
  });
  const save = encodeSave(w);
  validateWorld(decodeSave(save));
  const {acceptedDeals, usefulDeals, reversals, voyages} = counter.summary();
  const grievances = Object.values(w.motives.grievances).flat()
    .filter(g => grievanceActive(w,g)).reduce((v,g) => v + g.weight, 0);
  return {policy, seed, turns, reached, decisions, changes, acceptedDeals, usefulDeals, reversals, cloth, voyages,
    goals:ids.filter(id => w.actors[id].metTurn > 0).length,
    levels:ids.reduce((n,id) => n+Math.max(0,actorEffectiveLevel(w,id)-actorEffectiveLevel(s,id)),0),
    treasures:w.ecosystem?.treasures?.length || 0, trust:trust(w)-trust(s), grievances, knockouts,
    hash:socialChecksum(save), p95ms:times.sort((a,b) => a-b)[Math.ceil(.95*turns)-1]};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
for (const policy of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(policies)) {
  if (!Object.hasOwn(policies, policy)) throw Error("Unknown policy");
  const residents = ["moth", "greek-antigone", "greek-eteocles", "greek-rhapsode"];
  for (let i=0;i<16;i++) {
    const seed = 7400+i;
    console.log(JSON.stringify(run(policy, seed, scenario(seed,residents[i%4],i%3,i<8,i%8<4))));
  }
  for (let seed=7500;seed<7506;seed++) console.log(JSON.stringify(run(policy,seed)));
}
