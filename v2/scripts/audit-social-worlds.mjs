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
  function record({ world, actor, action, baseline, schedulerExcluded = [] }) {
    const turn = world.turn;
    const row = { turn, actor, key: action.key, kind: action.kind, baseline: baseline.key, executed: false };
    proposals.push(row);
    const key = turn + ":" + actor;
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).push({ action, row });
    for (const entry of schedulerExcluded) increment(excluded, entry.action?.kind ?? entry.kind ?? String(entry).split(":")[0]);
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
