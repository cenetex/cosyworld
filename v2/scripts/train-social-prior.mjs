import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { writeFileSync } from "node:fs";
import { actors, advance, fork, scenario } from "./social-forks.mjs";
import { FACTION_BRAIN_IDS } from "../card-game/world/ranker.mjs";
import { SOCIAL_FORMAT, SOCIAL_FEATURES, SOCIAL_HIDDEN, predictSocial, socialChecksum, makeSocialPrior } from "../card-game/world/social-prior.mjs";

const draw = seed => () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 2**32);
const dot = (w, x) => w.reduce((sum, a, i) => sum + a * x[i], 0);
const snap = n => Math.min(127, Math.max(-127, Math.round(n * 64)));
function fit(groups, variant) {
  const rng = draw(509);
  const matrix = (n, m) => Array.from({length:n}, () => Array.from({length:m}, () => (rng() - .5) / 3));
  const hidden = () => matrix(variant === "linear" ? 0 : SOCIAL_HIDDEN, SOCIAL_FEATURES.length);
  const shared = hidden();
  const roles = {};
  for (const id of FACTION_BRAIN_IDS) roles[id] = {
    hidden: variant === "separate" ? hidden() : shared,
    heads: matrix(2, shared.length ? shared.length + 1 : SOCIAL_FEATURES.length),
  };
  for (let epoch = 0; epoch < 60; epoch++) for (const group of groups) {
    const {hidden, heads} = roles[group[0].role];
    const batch = group.map(row => {
      const x = row.x.map(v => v / 64);
      const h = hidden.length ? [...hidden.map(w => Math.min(1, Math.max(0, dot(w, x)))), 1] : x;
      const error = dot(heads[0], h) - row.reward / 24;
      const acceptance = typeof row.accepted === "boolean" ? dot(heads[1], h) - (row.accepted ? 1 : -1) : 0;
      return {x, h, error, acceptance};
    });
    const mean = batch.reduce((a, b) => a + b.error, 0) / batch.length;
    const rate = .025 / batch.length;
    for (const {x, h, error, acceptance} of batch) {
      const dv = 2 * error - mean, da = .25 * acceptance;
      hidden.forEach((w, j) => {
        if (h[j] <= 0 || h[j] >= 1) return;
        const grad = rate * (dv * heads[0][j] + da * heads[1][j]);
        for (let i = 0; i < w.length; i++) w[i] -= grad * x[i];
      });
      h.forEach((v,j) => { heads[0][j] -= rate * dv * v; heads[1][j] -= rate * da * v; });
    }
  }
  for (const net of Object.values(roles)) for (const key of ["hidden","heads"])
    net[key] = net[key].map(row => row.map(snap));
  for (const [role, net] of Object.entries(roles)) {
    const examples = groups.flat().filter(r => variant === "shared" || r.role === role);
    for (const row of net.hidden.length ? net.hidden : net.heads)
      row.forEach((_, i) => { if (!examples.some(r => r.x[i])) row[i] = 0; });
  }
  return { format: SOCIAL_FORMAT, features: SOCIAL_FEATURES, variant, roles };
}

function evaluate(model, groups) {
  let regret = 0, squared = 0, brier = 0, labels = 0;
  for (const group of groups) {
    const scores = group.map(({x,role,reward,accepted}) => {
      const p = predictSocial(model, role, x);
      squared += (p.value - reward) ** 2;
      if (typeof accepted === "boolean") { labels++; brier += (p.acceptance / 64 - Number(accepted)) ** 2; }
      return p.value;
    });
    regret += Math.max(...group.map(r => r.reward)) - group[scores.indexOf(Math.max(...scores))].reward;
  }
  return {variant:model.variant, regret:regret/groups.length, rmse:Math.sqrt(squared/groups.flat().length), brier:brier/labels};
}
const seal = data => ({...data, checksum:socialChecksum(data)});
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
