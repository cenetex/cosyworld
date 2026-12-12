import { pathToFileURL } from "node:url";
import { HORIZONS } from "../card-game/world/social-v7.mjs";
import { grievanceActive } from "../card-game/knowledge.mjs";
import { validateWorld } from "../card-game/world.mjs";
import { withOutcomeTelemetry,createOutcomeCounter } from "../card-game/world/outcome-telemetry.mjs";
import { advance } from "./social-forks.mjs";
import { crowdCases } from "./social-crowds.mjs";
import { policies } from "./v7-policies.mjs";
import { trackChoices } from "./audit-social-worlds.mjs";

function relations(w,participants) {
  let trust = 0, strain = 0;
  for (const id of participants) {
    for (const other of participants) if (id !== other) trust += w.actors[id].trust[other] || 0;
    for (const g of w.motives.grievances[id] || [])
      if (participants.includes(g.other) && grievanceActive(w,g)) strain += g.weight;
  }
  return {trust,strain};
}

export function playMarket(f,config) {
  const {participants,s,seed} = f, start = relations(s,participants);
  const trace = trackChoices("vale");
  const hook = config && {...config,onSocialChoice:trace.record};
  const counter = createOutcomeCounter(id => participants.includes(id));
  const first = participants.map(() => 0);
  let world = s, refusals = 0;
  withOutcomeTelemetry((event,state) => {
    counter.observe(event,state);
    trace.observe(event,state);
    if (participants.includes(event.actor) && event.accepted === false) refusals++;
  },() => {
    for (let i=1;i<=HORIZONS.at(-1);i++) {
      world = advance(world,hook);
      f.outcomes(world).forEach((met,j) => { if (met && !first[j]) first[j] = i; });
    }
  });
  validateWorld(world);
  const end = relations(world,participants);
  const {usefulDeals,reversals} = counter.summary();
  const {proposed,executed,skipped} = trace.summary();
  return {seed,first,refusals,usefulDeals,reversals,trust:end.trust-start.trust,
    strain:end.strain-start.strain,proposed,executed,skipped};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = {};
  const cases = crowdCases("holdout");
  for (const [name,hook] of Object.entries(policies)) {
    const rows = cases.map(f => playMarket(f,hook));
    const first = rows.flatMap(r => r.first);
    const totals = Object.fromEntries(Object.keys(rows[0]).slice(2).map(k => [k,rows.reduce((s,r) => s+r[k],0)]));
    const completed = HORIZONS.map(t => first.filter(n => n && n<=t).length);
    results[name] = {completed,possible:first.length,totals,rows};
  }
  console.log(JSON.stringify(results,null,2));
}
