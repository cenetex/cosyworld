import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, workerData, parentPort } from "node:worker_threads";
import { archives, assertGroups, eligible, versions } from "./v7-archive.mjs";
import { crowdCases } from "./social-crowds.mjs";
import { curriculum } from "./social-curriculum.mjs";
import { advance } from "./social-forks.mjs";
import { actorBrainKey } from "../card-game/world/ranker.mjs";
import { encodeV7, HORIZONS } from "../card-game/world/social-v7.mjs";
import { createOutcomeCounter, withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";

function simulate(f, hook, action) {
  const {actor,s,participants = [actor,f.target]} = f;
  const counter = createOutcomeCounter(id => participants.includes(id));
  const peaks = f.outcomes ? participants.map(() => 0) : [0];
  let first, w = s, refusals = 0, relationship = 0, delay = 0;
  const measurements = [];
  withOutcomeTelemetry((event,state) => {
    counter.observe(event,state);
    if (event.actor === actor) first ??= event;
    if (participants.includes(event.actor) && event.accepted === false) refusals++;
  }, () => {
    for (let t = 1; t <= HORIZONS.at(-1); t++) {
      const force = d => d.actor === actor ? action.key : undefined;
      w = advance(w, t === 1 ? {...hook, filter:(_,id) => id === actor, selectSocialAction:force} : hook);
      if (t === 1) {
        const trial = w.memories[actor].learning?.find(r => r.version === 2 && r.turn === first?.turn);
        if (!trial || first?.turn !== s.turn + 1 ||
            ["kind","target","item","receive"].some(k => first[k] !== action[k]) ||
            (action.destination && action.destination !== trial.action.destination))
          throw Error("Unexecuted choice " + f.id + " " + action.key);
        const {before:b,after:a} = trial;
        relationship = 2*(a.trust-b.trust+b.strain-a.strain)-4*Math.max(0,b.held-a.held);
      }
      const current = f.outcomes ? f.outcomes(w) : [f.progress(w)];
      current.forEach((n,i) => { peaks[i] = Math.max(peaks[i],n); });
      const progress = peaks.reduce((a,b) => a+b,0)/peaks.length;
      delay += 1-progress;
      if (!HORIZONS.includes(t)) continue;
      const {usefulDeals,reversals} = counter.summary();
      const value = 24*progress + relationship + 2*usefulDeals - 2*refusals - 3*reversals - delay/2;
      measurements.push({value, goals:[...peaks], delay, refusals, usefulDeals, reversals, relationship});
    }
  });
  return measurements;
}

export function opening(f) {
  const {actor,s,id} = f;
  let choices, baseline;
  const inputs = new Map();
  advance(s, {...eligible, filter:(_,id) => id === actor, socialPrior(input) {
    inputs.set(input.action.key,{...encodeV7(input),prior:archives.v5(input)});
    return 0;
  },selectSocialAction(d) {
    if (d.actor !== actor) return;
    if (choices || d.goal.target !== f.target || (f.destination ?
      d.goal.destination !== f.destination : d.goal.item !== f.item)) throw Error("Wrong decision " + id);
    choices = d.choices;
    baseline = d.baseline.key;
  }});
  if (!(choices?.length >= 2)) throw Error("No alternatives " + id);
  const score = r => r.baseScore + r.prior/(1+r.local);
  const rows = choices.map(({action,score:baseScore,tie,local}) => ({
    action, key:action.key, kind:action.kind, ...inputs.get(action.key), baseScore, tie, local,
  })).sort((a,b) => score(b)-score(a) || a.tie-b.tie);
  return {rows,baseline};
}

export function replay(f, opponent = "rules", split) {
  const {actor,s,id,seed,family} = f;
  const rival = archives[opponent];
  const hook = {...eligible, filter:(_,who) => who === actor || !!rival,
    socialPrior: input => (input.actor === actor ? archives.v5 : rival)(input)};
  const {rows:options,baseline} = opening(f);
  const rows = options.map(({action,...r}) => ({...r,measurements:simulate(f,hook,action)}));
  return {versions,split,id,seed,family,opponent,role:actorBrainKey(s,actor),baseline,rows};
}

function collect({split,index,count}) {
  const cases = [...curriculum(split), ...crowdCases(split)];
  return cases.flatMap((f,i) => {
    const rivals = f.family === "allocation" ? Object.keys(archives) :
      [split === "train" ? Object.keys(archives)[i%3] : "rules"];
    return rivals.flatMap((r,j) => (i+j*cases.length)%count === index ? [replay(f,r,split)] : []);
  });
}

if (!isMainThread && workerData?.collectV7) parentPort.postMessage(collect(workerData));
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, workers, ...splits] = process.argv;
  const count = Number(workers);
  if (!Number.isInteger(count) || count < 1 || !splits.length) throw Error("Supply output, worker count and splits");
  const data = {versions};
  for (const split of splits) {
    const batches = await Promise.all(Array.from({length:count}, (_,index) => new Promise((resolve,reject) => {
      const worker = new Worker(new URL(import.meta.url), {workerData:{collectV7:true,index,count,split}});
      worker.once("message", resolve).once("error", reject);
      worker.once("exit", code => { if (code) reject(Error("Worker exited " + code)); });
    })));
    data[split] = batches.flat().sort((a,b) => a.seed-b.seed || a.opponent.localeCompare(b.opponent));
    assertGroups(data[split],split);
    console.error(split, data[split].length, "decisions");
    writeFileSync(file,JSON.stringify(data)+"\n");
  }
}
