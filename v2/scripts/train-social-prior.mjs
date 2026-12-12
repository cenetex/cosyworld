import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { writeFileSync } from "node:fs";
import { actors, advance, fork, scenario } from "./social-forks.mjs";
import { FACTION_BRAIN_IDS } from "../card-game/world/ranker.mjs";
import { makeSocialPrior } from "../card-game/world/social-prior.mjs";

import { draw, snap, fit, evaluate, seal } from "./fit-social-prior.mjs";

const groups = (start, n) => Array.from({length:n}, (_, i) =>
  fork(scenario(start+i, actors[i%3], i%4, i%2 === 0, i%5===1)));

function fitness(model, worlds) {
  const socialPrior = makeSocialPrior(seal(model));
  return worlds.reduce((sum, {s, actor, target, item}) => {
    let w = s;
    for (let t = 0; t < 4; t++) {
      w = advance(w, {socialPrior});
      if (w.items[item].holder === actor) return sum + 20 * .7 ** t + (w.actors[target].trust[actor] || 0);
    }
    return sum - 4;
  }, 0);
}
function evolve(base) {
  const rng = draw(470);
  let best = base;
  for (let round = 0; round < 3; round++) for (const role of FACTION_BRAIN_IDS) {
    const worlds = actors.map((a,i) => scenario(6300 + round * 3 + i,a,round,round !== 1,round === 2));
    const noise = best.roles[role].heads[0].map(() => Math.round((rng() - .5) * 10));
    const candidates = [best, ...[-1,1].map(sign => {
      const model = structuredClone(best);
      model.roles[role].heads[0] = model.roles[role].heads[0].map((n,i) => snap((n + sign * noise[i])/64));
      return model;
    })];
    const scores = candidates.map(c => fitness(c, worlds));
    best = candidates[scores.indexOf(Math.max(...scores))];
  }
  return best;
}

const train = groups(6100, 24);
for (const actor of actors) {
  const p = scenario(6150 + actors.indexOf(actor), actor, 0, false, true);
  for (let i = 0; i < 2; i++) {
    p.s = advance(p.s, null);
    train.push(fork(p));
  }
}
const unseen = ["greek-antigone","greek-eteocles","greek-rhapsode"];
const validation = Array.from({length:12}, (_, i) =>
  fork(scenario(6200 + i, unseen[i%3], (i+1)%4, i%2 === 0, i%4 < 2)));
const models = ["linear","shared","separate"].map(v => fit(train, v));
const metrics = models.map(m => evaluate(m, validation));
const loss = r => r.regret + r.rmse / 24 + r.brier;
const best = loss(metrics[1]) <= loss(metrics[2]) ? 1 : 2;
const tuned = evolve(models[best]), after = evaluate(tuned, validation);
const improved = loss(after) < loss(metrics[best]);
const model = improved ? tuned : models[best];
const meta = { train:"6100-6123,6150-6152", selection:"6200-6211", evolution:"6300-6308", rounds:3,
  forks:train.flat().length, uniqueInputs:new Set(train.flat().map(r => r.role + r.x)).size,
  novelValidation:validation.flat().filter(r => !train.flat().some(t => t.role === r.role && t.x.join() === r.x.join())).length,
  linearWins:loss(metrics[0]) <= Math.min(loss(metrics[best]),loss(after)), reward:"social-return-v1", metrics, after, tuned:improved, rules:rulesVersion(await buildRules()) };
const artifact = seal({...model, meta});
makeSocialPrior(artifact);
console.log(JSON.stringify({variant:artifact.variant, checksum:artifact.checksum, meta}, null, 2));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ neural: artifact, linear: seal(models[0]) }) + "\n");
