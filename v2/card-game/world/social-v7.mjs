import { toldWant } from "../talk-quest.mjs";
import { actorBrainKey, FACTION_BRAIN_IDS } from "./ranker.mjs";
import { curriculumFeatures, CURRICULUM_FEATURES, SOCIAL_HIDDEN, socialChecksum } from "./social-prior.mjs";

export const FORMAT = "cw-social-prior-v7";
export const TASKS = ["request", "travel", "allocation", "faction"];
export const HORIZONS = [1,8,32];
export const FEATURES = [...CURRICULUM_FEATURES, ...FACTION_BRAIN_IDS,
  "reciprocalAsk", "claimants", "paymentClaimants", "knownPayment", "knownDestination", "recentRefusals"];
const scale = n => Math.max(0, Math.min(64, Math.round(64*n)));

export function v7Context(s, actor, goal) {
  const me = s.actors[actor];
  const role = actorBrainKey(s,actor);
  const claims = [];
  for (const [id, person] of Object.entries(s.actors)) {
    if (id === actor || id === goal.target || person.place !== me.place || person.sleeping) continue;
    if (toldWant(s,actor,id) && person.want?.kind === "item") claims.push(person.want.target);
  }
  const contest = claims.some(item => item === goal.item || s.items[item]?.holder === actor);
  const task = goal.kind === "accompany" ? "travel" : contest ? "allocation" :
    role === "natural" ? "request" : "faction";
  return {role, claims, task};
}

export function encodeV7(input) {
  const {world:s, actor, goal, action} = input;
  const {role, claims, task} = v7Context(s, actor, goal);
  const payment = ["trade","give"].includes(action.kind) ? action.item : null;
  const known = toldWant(s,actor,goal.target) && s.actors[goal.target].want;
  const recent = s.log.filter(e => !e.generated && e.kind === "action" && s.turn-e.turn <= 8);
  const x = [...curriculumFeatures(input), ...[
    ...FACTION_BRAIN_IDS.map(id => role === id),
    recent.some(e => e.actorId === goal.target && e.targetId === actor && e.verb === "ask" && e.accepted),
    claims.filter(i => i === goal.item).length / 3, claims.filter(i => i === payment).length / 3,
    !!payment && known?.kind === "item" && known.target === payment,
    known?.kind === "place" && known.target === goal.destination,
    recent.filter(e => e.actorId === actor && e.targetId === goal.target && e.accepted === false).length / 3,
  ].map(scale)];
  return {task, x};
}

const dot = (w,x) => w.reduce((n,v,i) => n + Math.imul(v,x[i]),0);
export function advantages(model,{x,task}) {
  const hidden = model.hidden.length
    ? [...model.hidden.map(row => Math.max(0, Math.min(64, dot(row,x) >> 6))),64] : x;
  return model.heads[task].map(row => Math.max(-24,Math.min(24,Math.round(dot(row,hidden)*24/4096))));
}

export function correction(model,input) {
  const [one,eight,late] = advantages(model,input);
  const value = Math.round((one+2*eight+3*late)/6);
  const cutoff = model.thresholds[input.task];
  return Math.abs(value) <= cutoff ? 0 : Math.max(-2,Math.min(2,value/4));
}

export function makeV7(artifact,baseline,baseChecksum) {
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
