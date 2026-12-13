import { readFileSync } from "node:fs";
import { cpus } from "node:os";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { legalActions } from "../card-game/world.mjs";
import { expects } from "../card-game/world/social.mjs";
import { HORIZONS } from "../card-game/world/social-v7.mjs";
import { makeV8 } from "../card-game/world/social-v8.mjs";
import v8Models from "../card-game/world/social-v8-weights.json" with { type: "json" };
import { archives, eligible, versions } from "./v7-archive.mjs";
import { policies as v7Policies } from "./v7-policies.mjs";
import { crowdCases } from "./social-crowds.mjs";
import { advance } from "./social-forks.mjs";
import { playMarket } from "./audit-social-markets.mjs";
import { pickV8, utility } from "./train-social-v8.mjs";

const v8Policy = (model, handoff = false) => ({ ...eligible, ...(handoff ? { socialHandoff: true } : {}), socialPrior: makeV8(model, archives.v5, versions.v5) });
export const v8Policies = {
  rules: v7Policies.rules, v5Travel: v7Policies.v5Travel, v7Linear: v7Policies.linear, v7Neural: v7Policies.neural,
  v8Linear: v8Policy(v8Models.linear), v8Neural: v8Policy(v8Models.neural),
  v8LinearHandoff: v8Policy(v8Models.linear, true), v8NeuralHandoff: v8Policy(v8Models.neural, true),
};

export function auditHandoffLegality(cases, config) {
  let buyerMet = 0, rivalMissed = 0, legalCases = 0, legalTurns = 0, onstageTurns = 0, offstageTurns = 0, acceptedTurns = 0;
  for (const f of cases) {
    const [buyer, , rival] = f.participants;
    let w = f.s, firstBuyer = 0, firstRival = 0, caseLegal = 0;
    for (let t = 1; t <= HORIZONS.at(-1); t++) {
      w = advance(w, config);
      const out = f.outcomes(w);
      if (out[0] && !firstBuyer) firstBuyer = t;
      if (out[2] && !firstRival) firstRival = t;
      if (firstBuyer && !firstRival) {
        const give = legalActions(w, buyer).find((a) => a.kind === "give" && a.target === rival && a.item === f.item);
        if (give) { caseLegal++; legalTurns++; if (expects(w, give)) acceptedTurns++; if (w.actors[buyer].place === w.actors.vale.place) onstageTurns++; else offstageTurns++; }
      }
    }
    if (firstBuyer) buyerMet++;
    if (firstBuyer && !firstRival) { rivalMissed++; if (caseLegal > 0) legalCases++; }
  }
  return { buyerMet, rivalMissed, legalCases, legalTurns, onstageTurns, offstageTurns, acceptedTurns };
}

function summarizeReplays(groups, choose) {
  let wins = 0, ties = 0, losses = 0, gained = 0, lost = 0, delta = 0;
  const chosen = groups.map((g) => {
    const r = choose(g), base = g.rows[0], d = utility(r) - utility(base);
    delta += d; if (d > 1e-8) wins++; else if (d < -1e-8) losses++; else ties++;
    r.measurements.at(-1).goals.forEach((v, i) => { const b = base.measurements.at(-1).goals[i]; if (v === 1 && b !== 1) gained++; if (v !== 1 && b === 1) lost++; });
    return r;
  });
  const h = (idx, k) => chosen.reduce((s, r) => s + r.measurements[idx][k], 0);
  const done = (idx) => chosen.reduce((s, r) => s + r.measurements[idx].goals.filter((v) => v === 1).length, 0);
  return { wins, ties, losses, gained, lost, delta: Number(delta.toFixed(2)), t1: done(0), t8: done(1), t32: done(2), refusals: h(2, "refusals"), usefulDeals: h(2, "usefulDeals"), reversals: h(2, "reversals") };
}

if (!isMainThread && workerData?.auditV8) {
  const cases = crowdCases("holdout"), { kind, name } = workerData;
  if (kind === "market") {
    const rows = cases.map((f) => playMarket(f, v8Policies[name])), first = rows.flatMap((r) => r.first);
    const totals = Object.fromEntries(Object.keys(rows[0]).slice(2).map((k) => [k, rows.reduce((s, r) => s + r[k], 0)]));
    parentPort.postMessage({ kind, name, value: { completed: HORIZONS.map((t) => first.filter((n) => n && n <= t).length), possible: first.length, totals } });
  } else parentPort.postMessage({ kind, name, value: auditHandoffLegality(cases, v8Policies[name]) });
} else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const jobs = [...Object.keys(v8Policies).map((name) => ({ kind: "market", name })),
    ...["rules", "v5Travel", "v7Neural", "v8Neural"].map((name) => ({ kind: "legality", name }))];
  const limit = Math.min(cpus().length, jobs.length), results = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      results.push(await new Promise((resolve, reject) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { auditV8: true, ...job } });
        w.once("message", resolve).once("error", reject);
      }));
    }
  }));
  const markets = Object.fromEntries(Object.keys(v8Policies).map((k) => [k, results.find((r) => r.kind === "market" && r.name === k).value]));
  const handoffLegality = Object.fromEntries(["rules", "v5Travel", "v7Neural", "v8Neural"].map((k) => [k, results.find((r) => r.kind === "legality" && r.name === k).value]));
  const out = { markets, handoffLegality };
  if (process.argv[2]) {
    const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
    const alloc = data.holdout.filter((g) => g.family === "allocation"), reg = data.holdout.filter((g) => g.family !== "allocation");
    const run = (groups) => ({ v5: summarizeReplays(groups, (g) => g.rows[0]), v8Linear: summarizeReplays(groups, (g) => pickV8(g.rows, v8Models.linear)),
      v8Neural: summarizeReplays(groups, (g) => pickV8(g.rows, v8Models.neural)), hindsight: summarizeReplays(groups, (g) => g.rows.reduce((a, b) => (utility(a) >= utility(b) ? a : b))) });
    out.replays = { regression: run(reg), ...Object.fromEntries(["rules", "v5", "v6"].map((o) => [o, run(alloc.filter((g) => g.opponent === o))])) };
  }
  console.log(JSON.stringify(out, null, 2));
}
