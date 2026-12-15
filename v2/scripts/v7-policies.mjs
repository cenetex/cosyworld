import models from "../card-game/world/social-v7-weights.json" with {type:"json"};
import { SOCIAL_HIDDEN, socialChecksum } from "../card-game/world/social-prior.mjs";
import { encodeV7, HORIZONS, TASKS, V7_FEATURES as FEATURES } from "../card-game/world/social-v8.mjs";
import { archives, eligible, versions } from "./v7-archive.mjs";

const FORMAT = "cw-social-prior-v7";
const dot = (w,x) => w.reduce((n,v,i) => n + Math.imul(v,x[i]),0);
function advantages(model,{x,task}) {
  const hidden = model.hidden.length
    ? [...model.hidden.map(row => Math.max(0, Math.min(64, dot(row,x) >> 6))),64] : x;
  return model.heads[task].map(row => Math.max(-24,Math.min(24,Math.round(dot(row,hidden)*24/4096))));
}

function correction(model,input) {
  const [one,eight,late] = advantages(model,input);
  const value = Math.round((one+2*eight+3*late)/6);
  const cutoff = model.thresholds[input.task];
  return Math.abs(value) <= cutoff ? 0 : Math.max(-2,Math.min(2,value/4));
}

function makeV7(artifact,baseline,baseChecksum) {
  const {checksum,...model} = structuredClone(artifact);
  const matrix = (m,n,k) => Array.isArray(m) && m.length === n && m.every(row =>
    Array.isArray(row) && row.length === k && row.every(v => Number.isInteger(v) && Math.abs(v)<=127));
  const width = model.variant === "linear" ? 0 : SOCIAL_HIDDEN;
  if (model.format !== FORMAT || !["linear","neural"].includes(model.variant) ||
      model.base !== baseChecksum || checksum !== socialChecksum(model) ||
      JSON.stringify(model.features) !== JSON.stringify(FEATURES) ||
      JSON.stringify(model.horizons) !== JSON.stringify(HORIZONS) ||
      !matrix(model.hidden,width,FEATURES.length) || !TASKS.every(t =>
        matrix(model.heads?.[t],HORIZONS.length,width ? width+1 : FEATURES.length) &&
        Number.isInteger(model.thresholds?.[t]) && model.thresholds[t]>=0 && model.thresholds[t]<=24))
    throw Error("Incompatible v7 social model");
  return input => baseline(input) + correction(model,encodeV7(input));
}

const policy = model => ({...eligible, socialPrior:makeV7(model,archives.v5,versions.v5)});
export const policies = {
  rules:null, v5Travel:{...eligible,socialPrior:archives.v5},
  linear:policy(models.linear), neural:policy(models.neural),
};
