import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { isMainThread, Worker, workerData, parentPort } from "node:worker_threads";
import { createWorld, currentActor, encodeSave, validateWorld } from "../card-game/world.mjs";
import { createOutcomeCounter, withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { socialChecksum } from "../card-game/world/social-prior.mjs";
import { advance } from "./social-forks.mjs";

const increment = (counts, key) => { counts[key] = (counts[key] ?? 0) + 1; };
const matches = (action, event) => ["kind", "target", "item", "receive"].every(
  k => (event[k] ?? null) === (action[k] ?? null)
) && (!event.destination || action.destination === event.destination);

export function trackChoices(player) {
  const proposals = [], pending = new Map(), excluded = {};
  const outcomes = createOutcomeCounter(id => id !== player);
  let refusals = 0, cloth = 0;
  function record({ world, actor, action, baseline, offstage = false, schedulerExcluded = [] }) {
    const turn = world.turn;
    const row = { turn, actor, key: action.key, kind: action.kind, baseline: baseline.key, offstage, executed: false,
      schedulerExcluded: schedulerExcluded.map(a => a.key) };
    proposals.push(row);
    const key = turn + ":" + actor;
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).push({ action, row });
    for (const entry of schedulerExcluded) increment(excluded, entry.kind);
  }
  function observe(event, state) {
    outcomes.observe(event, state);
    if (!event.actor || event.actor === player) return;
    if (event.accepted === false) refusals++;
    if (event.kind === "give" && event.item === "cloth" && event.accepted &&
        [event.actor, event.target].sort().join() === "keeper,moth") cloth++;
    const entries = pending.get(event.turn + ":" + event.actor);
    const hit = entries?.find(({ action, row }) => !row.executed && matches(action, event));
    if (hit) hit.row.executed = true;
  }
  function summary() {
    const { verbs, acceptedDeals, usefulDeals, reversals } = outcomes.summary();
    const executed = proposals.filter(p => p.executed);
    return {
      proposals, excluded, proposed: proposals.length, executed: executed.length,
      skipped: proposals.length - executed.length, changes: executed.filter(p => p.key !== p.baseline).length,
      moves: verbs.move ?? 0, refusals, acceptedDeals, usefulDeals, reversals, cloth,
    };
  }
  return { record, observe, summary };
}

export function auditWorld(policy, config, seed, turns) {
  let world = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const player = currentActor(world);
  const trace = trackChoices(player);
  const hook = config && { ...config, onSocialChoice(d) {
    trace.record(d);
    config.onSocialChoice?.(d);
  }};
  const first = new Map(), residents = Object.keys(world.actors).filter(id => id !== player);
  withOutcomeTelemetry(trace.observe, () => {
    for (let i = 0; i < turns; i++) {
      world = advance(world, hook, seed % 2 === 1 && i % 6 === 0);
      for (const id of residents) {
        if (world.actors[id].metTurn > 0 && !first.has(id)) first.set(id, world.actors[id].metTurn);
      }
    }
  });
  validateWorld(world);
  return { policy, seed, turns, ...trace.summary(), goals: first.size,
    firstGoals: Object.fromEntries(first), hash: socialChecksum(encodeSave(world)) };
}

export function paired(deltas) {
  let state = 4470;
  const n = deltas.length;
  const samples = Array.from({ length: 10000 }, () => {
    let total = 0;
    for (let i = 0; i < n; i++) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      total += deltas[Math.floor(n * state / 2 ** 32)];
    }
    return total / n;
  }).sort((a, b) => a - b);
  return {
    wins: deltas.filter(d => d > 0).length, ties: deltas.filter(d => d === 0).length,
    losses: deltas.filter(d => d < 0).length, meanDelta: deltas.reduce((s,d) => s + d, 0) / n,
    bootstrap95: [samples[249], samples[9749]],
  };
}

export function summarize(rows, { start, count, turns, policies }) {
  const index = new Map(rows.map(r => [r.seed + ":" + r.policy, r]));
  if (index.size !== rows.length || rows.length !== count * policies.length)
    throw Error("Duplicate or missing world");
  const take = policy => Array.from({ length: count }, (_, i) => {
    const r = index.get(start + i + ":" + policy);
    if (!r || r.turns !== turns || r.proposed !== r.executed + r.skipped)
      throw Error("Invalid world " + policy + " seed " + (start + i));
    return r;
  });
  const baseline = policies.includes("rules") && take("rules");
  return policies.map(policy => {
    const worlds = take(policy);
    const sum = key => worlds.reduce((s, r) => s + r[key], 0);
    const totals = Object.fromEntries(["goals","moves","refusals","acceptedDeals","usefulDeals","reversals",
      "cloth","proposed","executed","skipped","changes"].map(k => [k, sum(k)]));
    const proposed = {}, executed = {}, skipped = {}, excluded = {};
    for (const w of worlds) {
      for (const [kind,n] of Object.entries(w.excluded)) excluded[kind] = (excluded[kind] ?? 0) + n;
      for (const p of w.proposals) {
        increment(proposed, p.kind);
        increment(p.executed ? executed : skipped, p.kind);
      }
    }
    const vsRules = baseline && {
      goals: paired(worlds.map((w,i) => w.goals - baseline[i].goals)),
      refusalsAvoided: paired(worlds.map((w,i) => baseline[i].refusals - w.refusals)),
      reversalsAvoided: paired(worlds.map((w,i) => baseline[i].reversals - w.reversals)),
      // Compare timing only for residents who met a goal under both policies in the same world.
      matchedFirstGoals: worlds.reduce((acc,w,i) => {
        for (const [id,t] of Object.entries(w.firstGoals)) {
          const b = baseline[i].firstGoals[id];
          if (b != null) {
            acc.count++;
            acc.turnsSaved += b - t;
          }
        }
        return acc;
      }, { count: 0, turnsSaved: 0 }),
    };
    return { policy, totals, goalsPerWorld: totals.goals / count, maxCloth: Math.max(...worlds.map(r => r.cloth)),
      byKind: { proposed, executed, skipped, excluded }, vsRules: vsRules || null };
  });
}

export function options(args) {
  const { values } = parseArgs({ args, options: {
    start: {type:"string", default:"30000"}, count: {type:"string", default:"200"},
    turns: {type:"string", default:"32"}, workers: {type:"string", default:"8"},
    policies: {type:"string", default:"rules,v5Travel,linear,neural"},
  }});
  const policies = values.policies.split(",");
  if (policies.some(p => !p) || new Set(policies).size !== policies.length) throw Error("Invalid policy list");
  const result = { policies };
  for (const field of ["start","count","turns","workers"]) {
    const n = Number(values[field]);
    if (!Number.isSafeInteger(n) || n < (field === "start" ? 0 : 1)) throw Error("Invalid --" + field);
    result[field] = n;
  }
  return result;
}

async function runBatch({ config, cursor }) {
  const { policies, start, count, turns } = config;
  const registry = policies.every(p => p === "rules") ? {rules:null} : (await import("./v7-policies.mjs")).policies;
  for (const name of policies) {
    if (!Object.hasOwn(registry, name) || (name === "rules" ? registry[name] !== null : !registry[name]))
      throw Error("Unknown or invalid policy " + name);
  }
  const rows = [];
  for (;;) {
    const i = Atomics.add(cursor, 0, 1);
    if (i >= count * policies.length) break;
    const policy = policies[i % policies.length];
    const seed = start + Math.floor(i / policies.length);
    rows.push(auditWorld(policy, registry[policy], seed, turns));
  }
  return rows;
}

async function main() {
  const { workers, ...config } = options(process.argv.slice(2));
  const cursor = new Int32Array(new SharedArrayBuffer(4));
  const size = Math.min(workers, config.count * config.policies.length);
  const pool = Array.from({length:size}, () => new Worker(new URL(import.meta.url), {
    workerData: { config, cursor, socialAudit: true },
  }));
  try {
    const batches = await Promise.all(pool.map(worker => new Promise((resolve, reject) => {
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", code => reject(Error("Worker exited before returning data: " + code)));
    })));
    const rows = batches.flat().sort((a,b) => a.seed - b.seed ||
      config.policies.indexOf(a.policy) - config.policies.indexOf(b.policy));
    console.log(JSON.stringify({config, summary: summarize(rows, config), rows}));
  } finally {
    await Promise.all(pool.map(w => w.terminate()));
  }
}

if (!isMainThread && workerData?.socialAudit) parentPort.postMessage(await runBatch(workerData));
else if (isMainThread && process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
