import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { pick,utility } from "./train-social-v7.mjs";
import { assertGroups,assertVersions,versions } from "./v7-archive.mjs";
import { HORIZONS,makeV7 } from "../card-game/world/social-v7.mjs";
import archived from "../card-game/world/social-v7-weights.json" with {type:"json"};

function summarize(groups,choose) {
  const selected = [], delta = [];
  let changed = 0, gained = 0, lost = 0;
  for (const group of groups) {
    const r = choose(group);
    if (!r) continue;
    const base = group.rows[0];
    selected.push(r);
    delta.push(utility(r)-utility(base));
    if (r.key !== base.key) changed++;
    r.measurements.at(-1).goals.forEach((v,i) => {
      const before = base.measurements.at(-1).goals[i];
      if (v === 1 && before !== 1) gained++;
      if (v !== 1 && before === 1) lost++;
    });
  }
  const sum = fn => selected.reduce((s,r) => s+fn(r),0);
  const horizons = HORIZONS.map((turn,i) => {
    const results = selected.map(r => r.measurements[i]);
    const goals = results.flatMap(m => m.goals);
    const total = k => results.reduce((s,m) => s+m[k],0);
    return {turn, completed:goals.filter(v => v === 1).length, possible:goals.length,
      refusals:total("refusals"), usefulDeals:total("usefulDeals"), reversals:total("reversals"),
      delay:total("delay"),relationship:total("relationship")};
  });
  const wins = delta.filter(d => d>1e-8).length, losses = delta.filter(d => d< -1e-8).length;
  return {count:selected.length,changed,utility:sum(utility),vsV5:{wins,ties:delta.length-wins-losses,
    losses,gained,lost,delta:delta.reduce((s,v) => s+v,0)},horizons};
}

export function report(groups,models=archived) {
  assertGroups(groups,"holdout");
  for (const variant of ["linear","neural"]) {
    const model = models[variant];
    assertVersions(model?.meta?.versions,variant + " model");
    if (model.variant !== variant) throw Error("Wrong model variant for " + variant);
    makeV7(model,() => 0,versions.v5);
  }
  if (!models.linear.meta.data || models.linear.meta.data !== models.neural.meta.data)
    throw Error("Models trained on different replay data");
  return {
    worlds:new Set(groups.map(g => g.seed)).size,
    branches:groups.reduce((sum,g) => sum+g.rows.length,0),
    ruleOpening:summarize(groups,g => g.rows.find(r => r.key === g.baseline)),
    v5Travel:summarize(groups,g => g.rows[0]),
    linear:summarize(groups,g => pick(g.rows,models.linear)),
    neural:summarize(groups,g => pick(g.rows,models.neural)),
    hindsight:summarize(groups,g => g.rows.reduce((a,b) => utility(a)>=utility(b) ? a : b)),
  };
}

export function evaluate(data,models=archived) {
  assertVersions(data.versions,"Evaluation data");
  if (data.train || data.selection) throw Error("Expected only holdout data");
  assertGroups(data.holdout,"holdout");
  const markets = data.holdout.filter(g => g.family === "allocation");
  const regressions = data.holdout.filter(g => g.family !== "allocation");
  const results = {versions,neural:models.neural.checksum,linear:models.linear.checksum,
    regression:report(regressions,models)};
  for (const key of ["rules","v5","v6"]) results[key] = report(markets.filter(g => g.opponent === key),models);
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = file => JSON.parse(readFileSync(file,"utf8"));
  console.log(JSON.stringify(evaluate(read(process.argv[2]),process.argv[3] ? read(process.argv[3]) : archived),null,2));
}
