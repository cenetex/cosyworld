import { valueOf } from "../motives.mjs";
import { actorBrainKey, FACTION_BRAIN_IDS } from "./ranker.mjs";

export const SOCIAL_FORMAT = "cw-social-prior-v5";
export const SOCIAL_HIDDEN = 24;
export const SOCIAL_ACTIONS = ["ask", "trade", "accompany", "give", "talk", "wait"];
export const SOCIAL_FEATURES = [
  ...SOCIAL_ACTIONS, "escortGoal", "selected", "alreadyTalking", "recentRefusal",
  "recentReverse", "repeatedExchange", "goalProgress", "deliveryCost",
  "samples", "local", "estimate", "lastFailure", "turnsSinceAttempt",
  "offeredForWant", "targetHere", "heldCount", "ownTrust", "paymentValue", "goalValue", "bias",
];
const clamp = n => Math.max(-64, Math.min(64, Math.round(n * 64)));
export function socialFeatures({world: s, actor, goal, action: a, estimate, selected}) {
  const me = s.actors[actor], target = goal.target;
  const recent = s.log.filter(e => !e.generated && e.kind === "action" &&
    s.turn - e.turn <= 8 && ((e.actorId === actor && e.targetId === target) ||
    (e.actorId === target && e.targetId === actor)));
  const own = recent.filter(e => e.actorId === actor);
  const last = own.findLast(e => e.verb === a.kind && e.itemId === a.item);
  const exchanges = recent.filter(e => e.accepted && ["give","trade"].includes(e.verb) &&
    a.item && (e.itemId === a.item || e.receiveId === a.item));
  return [
    ...SOCIAL_ACTIONS.map(k => k === a.kind), goal.kind === "accompany", selected?.key === a.key,
    own.some(e => e.verb === "talk"), own.some(e => e.accepted === false),
    exchanges.some(e => e.actorId === target), exchanges.length / 3,
    a.kind === "ask" || a.kind === "accompany" || a.kind === "trade",
    !!a.item && me.want?.step?.verb === "give" && me.want.target === a.item,
    estimate.samples / 4, estimate.local / 4, (estimate.value ?? 0) / 24,
    last?.accepted === false, last ? (s.turn - last.turn) / 8 : 1,
    !!a.item && recent.some(e => e.actorId === target && e.wantId === a.item),
    s.actors[target]?.place === me.place,
    Object.values(s.items).filter(i => i.holder === actor).length / 3, (me.trust?.[target] || 0) / 3,
    ["trade","give"].includes(a.kind) ? valueOf(s, actor, a.item) / 12 : 0,
    goal.item ? valueOf(s, actor, goal.item) / 12 : 0, 1,
  ].map(clamp);
}

export const CURRICULUM_FORMAT = "cw-social-prior-v6";
export const CURRICULUM_FEATURES = [...SOCIAL_FEATURES,
  "delivery", "recipientHere", "priorAttempt", "attemptAge", "interveningTrial",
  "changedIntent", "lastReward", "lastApproach", "priorContact",
];
export function curriculumFeatures(input) {
  const { world, actor, goal, action } = input;
  const me = world.actors[actor], step = me.want?.step;
  const delivery = step?.verb === "give" && me.want.target === goal.item;
  const trials = input.ignoreHistory ? [] : (world.memories[actor]?.learning || []).filter(t => t.version === 2);
  const prior = trials.findLast(t => t.goal.kind === goal.kind && t.goal.target === goal.target &&
    t.goal.item === goal.item && t.goal.destination === goal.destination);
  const intent = JSON.stringify([me.want?.kind ?? null, me.want?.target ?? null]);
  return [...socialFeatures(input), ...[
    delivery, delivery && world.actors[step.to]?.place === me.place,
    !!prior, prior ? (world.turn - prior.turn) / 8 : 0,
    !!prior && prior !== trials.at(-1), !!prior && prior.intent !== intent,
    (prior?.reward ?? 0) / 24, prior?.action.kind === action.kind,
    !!me.talked?.includes(goal.target),
  ].map(clamp)];
}

export function socialChecksum(data) {
  let h = 2166136261;
  for (const c of JSON.stringify(data)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}

const dot = (w, x) => w.reduce((v, n, i) => v + Math.imul(n, x[i]), 0);
export function predictSocial(model, role, x) {
  const { hidden, heads } = model.roles[role];
  const h = hidden.length ? [...hidden.map(w => Math.max(0, Math.min(64, dot(w, x) >> 6))), 64] : x;
  return { value: Math.max(-24, Math.min(24, Math.round(dot(heads[0], h) * 24 / 4096))),
    acceptance: Math.max(0, Math.min(64, (dot(heads[1], h) + 4096) >> 7)) };
}

export function makeSocialPrior(artifact) {
  const { checksum, ...model } = JSON.parse(JSON.stringify(artifact));
  const valid = (rows, count, width) => Array.isArray(rows) && rows.length === count &&
    rows.every(row => Array.isArray(row) && row.length === width &&
      row.every(n => Number.isInteger(n) && Math.abs(n) <= 127));
  const expanded = model.format === CURRICULUM_FORMAT;
  const features = expanded ? CURRICULUM_FEATURES : SOCIAL_FEATURES;
  if (!["linear", "shared", "separate"].includes(model.variant) || (!expanded && model.format !== SOCIAL_FORMAT) || checksum !== socialChecksum(model) ||
    JSON.stringify(model.features) !== JSON.stringify(features) ||
    !FACTION_BRAIN_IDS.every(role => {
      const net = model.roles?.[role], n = model.variant === "linear" ? 0 : SOCIAL_HIDDEN;
      return valid(net?.hidden, n, features.length) && valid(net.heads, 2, n ? n + 1 : features.length);
    })) throw Error("Invalid social prior");
  const encode = expanded ? curriculumFeatures : socialFeatures;
  return input => input.goal.kind === "ask" || (expanded && input.goal.kind === "accompany")
    ? predictSocial(model, actorBrainKey(input.world, input.actor), encode(input)).value / 6 : 0;
}
