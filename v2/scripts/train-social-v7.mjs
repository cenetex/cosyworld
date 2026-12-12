import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { draw, snap, seal } from "./fit-social-prior.mjs";
import { archives, versions } from "./v7-archive.mjs";
import { socialChecksum, SOCIAL_HIDDEN } from "../card-game/world/social-prior.mjs";
import { FORMAT, FEATURES, TASKS, HORIZONS, advantages, correction, makeV7 } from "../card-game/world/social-v7.mjs";

const dot = (w,x) => w.reduce((sum,v,i) => sum+v*x[i],0);
const table = fn => Object.fromEntries(TASKS.map(t => [t,fn(t)]));
const clamp = (v,n) => Math.max(-n,Math.min(n,v));
const target = (r,base) => r.measurements.map(({value},i) => clamp(value-base.measurements[i].value,24));
export const utility = r => dot([1,2,3],r.measurements.map(m => m.value))/6;

export function pick(rows,model) {
  if (!model) return rows[0];
  const ranked = rows.map(row => {
    const prior = clamp(row.prior + correction(model,row),4);
    return {row,score:row.baseScore + prior/(1+row.local)};
  });
  return ranked.sort((a,b) => b.score-a.score || a.row.tie-b.row.tie)[0].row;
}

function fit(groups,variant,seed) {
  const rng = draw(seed);
  const matrix = (n,k) => Array.from({length:n},() => Array.from({length:k},() => (rng()-.5)/3));
  const hidden = matrix(variant === "linear" ? 0 : SOCIAL_HIDDEN, FEATURES.length);
  const heads = table(() => matrix(HORIZONS.length,hidden.length ? hidden.length+1 : FEATURES.length));
  const batches = groups.map(({rows}) => rows.map(r => ({
    x:r.x.map(v => v/64), task:r.task, y:target(r,rows[0]).map(v => v/24),
  })));
  for (let epoch=0;epoch<90;epoch++) {
    for (let i=batches.length-1;i>0;i--) {
      const j = Math.floor(rng()*(i+1));
      [batches[i],batches[j]] = [batches[j],batches[i]];
    }
    for (const batch of batches) {
      const rate = .04 / batch.length;
      const head = heads[batch[0].task];
      const records = batch.map(({x,y}) => {
        const h = hidden.length ? [...hidden.map(w => Math.max(0,Math.min(1,dot(w,x)))),1] : x;
        return {x,h,errors:head.map((w,i) => dot(w,h)-y[i])};
      });
      const mean = HORIZONS.map((_,i) => records.reduce((s,r) => s+r.errors[i],0)/batch.length);
      for (const {x,h,errors} of records) {
        const step = errors.map((e,i) => rate*(2*e-mean[i]));
        hidden.forEach((w,j) => {
          if (h[j] <= 0 || h[j] >= 1) return;
          const grad = head.reduce((s,row,k) => s+step[k]*row[j],0);
          for (let i=0;i<x.length;i++) w[i] -= grad*x[i];
        });
        head.forEach((w,k) => { for (let i=0;i<h.length;i++) w[i] -= step[k]*h[i]; });
      }
    }
  }
  function quantize(weights,task) {
    const inputs = batches.flat().filter(r => !task || r.task === task);
    const used = FEATURES.map((_,i) => inputs.some(r => r.x[i]));
    return weights.map(row => row.map((v,i) => used[i] ? snap(v) : 0));
  }
  return {format:FORMAT,variant,base:versions.v5,features:FEATURES,horizons:HORIZONS,
    hidden:quantize(hidden), heads:table(t => hidden.length ? heads[t].map(w => w.map(snap)) : quantize(heads[t],t)),
    thresholds:table(() => 24)};
}

function calibrate(model,selection) {
  let gain = 0, mse = 0, count = 0;
  for (const task of TASKS) {
    const cases = selection.filter(g => g.rows[0].task === task);
    let best = 0, cutoff = 24;
    for (const threshold of [4,2,0]) {
      model.thresholds[task] = threshold;
      let score = 0, safe = true;
      for (const {rows} of cases) {
        const choice = pick(rows,model);
        const goals = choice.measurements.at(-1).goals;
        if (rows[0].measurements.at(-1).goals.some((v,i) => v === 1 && goals[i] !== 1)) safe = false;
        score += utility(choice)-utility(rows[0]);
      }
      if (safe && score > best + 1e-8) { best = score; cutoff = threshold; }
    }
    model.thresholds[task] = cutoff;
    gain += best;
    for (const {rows} of cases) for (const r of rows) {
      const y = target(r,rows[0]);
      advantages(model,r).forEach((v,i) => { mse += (v-y[i])**2; count++; });
    }
  }
  return {gain,rmse:Math.sqrt(mse/count)};
}

export function train({train,selection,versions:source},variant) {
  if (socialChecksum(source) !== socialChecksum(versions) || !train.length || !selection.length)
    throw Error("Missing data or archive mismatch");
  const seeds = new Set(train.map(g => g.seed));
  if (selection.some(g => seeds.has(g.seed))) throw Error("Overlapping selection");
  for (const {rows} of [...train,...selection]) {
    if (rows.length<2 || rows.some(r => r.task !== rows[0].task || !TASKS.includes(r.task) ||
        !Number.isFinite(r.baseScore) || r.x.length !== FEATURES.length || r.x.some(v => !Number.isInteger(v) || Math.abs(v)>64) ||
        r.measurements.length !== HORIZONS.length || r.measurements.some(m => !Number.isFinite(m.value))))
      throw Error("Invalid decision");
  }
  const candidates = [509,1021,2053].map(seed => {
    const model = fit(train,variant,seed);
    return {seed,model,...calibrate(model,selection)};
  }).sort((a,b) => b.gain-a.gain || a.rmse-b.rmse);
  const {seed,model,gain,rmse} = candidates[0];
  const meta = {versions,seed,gain,rmse,reward:"shared-goals-v1",train:train.length,selection:selection.length,
    data:socialChecksum({train,selection})};
  const artifact = seal({...model,meta});
  makeV7(artifact,archives.v5,versions.v5);
  return artifact;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(readFileSync(process.argv[2],"utf8"));
  if (data.holdout || versions.rules !== rulesVersion(await buildRules())) throw Error("Wrong dataset or stale rules");
  const models = {};
  for (const variant of ["linear","neural"]) {
    const model = models[variant] = train(data,variant);
    console.log(variant,model.checksum,model.thresholds,model.meta);
  }
  writeFileSync(process.argv[3],JSON.stringify(models)+"\n");
}
