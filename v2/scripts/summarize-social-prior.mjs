import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const mean = v => v.reduce((sum, n) => sum + n, 0) / v.length;
export function interval(deltas) {
  let sums = [0];
  for (let i = 0; i < deltas.length; i++)
    sums = sums.flatMap(sum => deltas.map(delta => sum + delta));
  sums.sort((a,b) => a - b);
  return [.025,.975].map(q => sums[Math.floor(q * sums.length)] / deltas.length);
}

export function summarize(rows) {
  const policies = ["rules", "v4", "linear", "noTrials", "firstExact", "hybrid"];
  const take = (name, start, count, turns) => {
    const group = rows.filter(r => r.policy === name && r.turns === turns).sort((a,b) => a.seed - b.seed);
    if (group.length !== count || group.some((r,i) => r.seed !== start + i ||
        !Number.isInteger(r.goals) || !Number.isInteger(r.reached) || !Number.isInteger(r.cloth)))
      throw Error("Incomplete or duplicate evaluation for " + name);
    return group;
  };
  const baseline = take("rules", 7500, 6, 96);
  const summary = policies.map(policy => {
    const cases = take(policy, 7400, 16, 4), worlds = take(policy, 7500, 6, 96);
    const deltas = worlds.map((r,i) => r.goals - baseline[i].goals);
    const metrics = ["goals","levels","treasures","trust","grievances","knockouts","p95ms",
      "decisions","changes","acceptedDeals","usefulDeals","reversals","cloth"];
    return {policy, metBy4:cases.filter(r => r.reached > 0).length,
      metBy1:cases.filter(r => r.reached === 1).length, goalsDiff:deltas, bootstrap95:interval(deltas),
      ...Object.fromEntries(metrics.map(key => [key, mean(worlds.map(r => r[key]))]))};
  });
  const hybrid = summary.find(r => r.policy === "hybrid");
  const passesGoalCheck = hybrid.bootstrap95[0] > 0;
  const passesLoopCheck = take("hybrid",7500,6,96).every(r => r.cloth < 2);
  return {passesGoalCheck, passesLoopCheck, summary};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runs = process.argv.slice(2).flatMap(path => readFileSync(path,"utf8").trim().split("\n").map(line => JSON.parse(line)));
  console.log(JSON.stringify({...summarize(runs), runs}, null, 2));
}
