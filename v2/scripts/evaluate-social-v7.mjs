import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { deepStrictEqual } from "node:assert";
import { pick,utility } from "./train-social-v7.mjs";
import { versions } from "./v7-archive.mjs";
import { buildRules,rulesVersion } from "./build-card-shared-engine.mjs";
import { HORIZONS,makeV7 } from "../card-game/world/social-v7.mjs";
import models from "../card-game/world/social-v7-weights.json" with {type:"json"};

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

export function report(groups) {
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(process.argv[2],"utf8"));
  deepStrictEqual(data.versions,versions);
  deepStrictEqual(versions.rules,rulesVersion(await buildRules()));
  for (const model of Object.values(models)) {
    deepStrictEqual(model.meta.versions,versions);
    makeV7(model,() => 0,versions.v5);
  }
  const markets = data.holdout.filter(g => g.family === "allocation");
  const regressions = data.holdout.filter(g => g.family !== "allocation");
  const results = {versions,neural:models.neural.checksum,linear:models.linear.checksum,
    regression:report(regressions)};
  for (const key of ["rules","v5","v6"]) results[key] = report(markets.filter(g => g.opponent === key));
  console.log(JSON.stringify(results,null,2));
}
