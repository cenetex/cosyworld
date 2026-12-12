import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { readFileSync } from "node:fs";
import { decodeSave, encodeSave, validateWorld } from "../card-game/world.mjs";
import { makeSocialPrior, socialChecksum } from "../card-game/world/social-prior.mjs";
import prior from "../card-game/world/social-prior-weights.json" with { type:"json" };
import { curriculum, decisionSignature, neutral, trajectory } from "./social-curriculum.mjs";
import { run } from "./evaluate-social-prior.mjs";
import { interval } from "./summarize-social-prior.mjs";

const path = new URL("../card-game/world/social-curriculum-weights.json", import.meta.url);
const name = process.argv[2];
const fixtures = curriculum("holdout");
const seeds = Array.from({length:6}, (_,i) => 19000+i);
const models = JSON.parse(readFileSync(path, "utf8"));
const rules = rulesVersion(await buildRules());
if (rules !== models.neural.meta.rules) throw Error("Rebuild the curriculum for the current rules");
const checksum = socialChecksum([rules, prior.neural.checksum, models.linear.checksum, models.neural.checksum,
  fixtures.map(f => [f.id,f.horizon,socialChecksum(encodeSave(f.s))])]);
const policies = {
  rules:null, v5:{socialPrior:makeSocialPrior(prior.neural)}, neutral,
  v5Travel:{...neutral,socialPrior:makeSocialPrior(prior.neural)},
  linear:{...neutral,socialPrior:makeSocialPrior(models.linear)},
  neural:{...neutral,socialPrior:makeSocialPrior(models.neural)},
};
function evaluate(policy) {
  if (!Object.hasOwn(policies, policy)) throw Error("Unknown policy " + policy);
  const config = policies[policy];
  const cases = fixtures.map(f => {
    const {w,reached} = trajectory(f, config && {...config,filter:(_,id) => id === f.actor});
    const save = encodeSave(w);
    validateWorld(decodeSave(save));
    return {id:f.id, family:f.family, seed:f.seed, reached, hash:socialChecksum(save)};
  });
  return {policy,cases,worlds:seeds.map(seed => run(policy,seed,null,config)),checksum};
}
function summary(results) {
  const names = Object.keys(policies);
  if (results.length !== names.length) throw Error("Expected one result per policy");
  const paired = names.map(policy => {
    const r = results.find(r => r.policy === policy);
    if (r?.checksum !== checksum || r.cases.length !== fixtures.length ||
      r.worlds.length !== seeds.length || r.worlds.some((w,i) => w.seed !== seeds[i] || w.turns !== 96 ||
        w.policy !== policy || !Number.isInteger(w.goals) || !Number.isInteger(w.cloth)) ||
      r.cases.some((c,i) => c.id !== fixtures[i].id || c.seed !== fixtures[i].seed ||
        c.family !== fixtures[i].family || !Number.isInteger(c.reached) || c.reached < 0 ||
        c.reached > fixtures[i].horizon)) throw Error("Incomplete or incompatible results for " + policy);
    return r;
  });
  return paired.map(({policy,cases,worlds}) => {
    const families = [...new Set(cases.map(c => c.family))];
    const byFamily = Object.fromEntries(families.map(f => {
      const group = cases.filter(c => c.family === f);
      return [f,{count:group.length, first:group.filter(c => c.reached === 1).length,
        completed:group.filter(c => c.reached).length}];
    }));
    const mean = key => worlds.reduce((n,w) => n + w[key],0) / seeds.length;
    return {policy, byFamily, completed:cases.filter(c => c.reached).length,
      first:cases.filter(c => c.reached === 1).length, goals:mean("goals"), treasures:mean("treasures"),
      reversals:mean("reversals"), maxCloth:Math.max(...worlds.map(w => w.cloth)),
      bootstrap95:interval(worlds.map((w,i) => w.goals - paired[0].worlds[i].goals))};
  });
}
if (name && name !== "summary") console.log(JSON.stringify(evaluate(name)));
else {
  const results = name ? process.argv.slice(3).map(file => JSON.parse(readFileSync(file,"utf8")))
    : Object.keys(policies).map(evaluate);
  const known = new Set(["train","selection"].flatMap(split => curriculum(split).map(decisionSignature)));
  const novel = fixtures.filter(c => !known.has(decisionSignature(c))).map(c => c.id);
  console.log(JSON.stringify({summary:summary(results),novel,results},null,2));
}
