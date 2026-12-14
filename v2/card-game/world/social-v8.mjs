import { heldByHuman } from "../human-cast.mjs";
import { keepReason } from "../life.mjs";
import { valueOf } from "../motives.mjs";
import { toldWant } from "../talk-quest.mjs";
import { matchesWantedItem } from "../want.mjs";
import { needed } from "./social.mjs";
import { things } from "./catalog.mjs";
import { makeSocialPrior, SOCIAL_HIDDEN, socialChecksum } from "./social-prior.mjs";
import { encodeV7, HORIZONS, TASKS, v7Context } from "./social-v7.mjs";
import { FEATURES_V8 } from "./social-schema.mjs";

export const FORMAT_V8 = "cw-social-prior-v8";
export { FEATURES_V8, HORIZONS, TASKS };
const scale = (n) => Math.max(0, Math.min(64, Math.round(64 * n)));

export function encodeV8(input) {
  const { world: s, actor, goal, action } = input, me = s.actors[actor];
  const { task, x } = encodeV7(input);
  const known = toldWant(s, actor, goal.target) && s.actors[goal.target]?.want;
  const knownItem = known?.kind === "item" ? known.target : null;
  const payment = ["trade", "give"].includes(action.kind) ? action.item : null;
  const knownPay = Boolean(payment && knownItem && knownItem === payment);
  const holdsKnownSpare = Boolean(knownItem && s.items[knownItem]?.holder === actor &&
    !needed(s, actor, knownItem) && !keepReason(s, actor, knownItem));
  const baseVal = goal.item ? valueOf(s, actor, goal.item) - (matchesWantedItem(me.want, goal.item) ? 6 : 0) : 0;
  const askCold = Boolean(action.kind === "ask" && baseVal >= 4 &&
    (me.trust?.[goal.target] || 0) <= 0 && !me.talked?.includes(goal.target));
  return { task, x: [...x, ...[
    action.kind === "trade" && knownPay, action.kind === "give" && knownPay,
    action.kind === "trade" && !knownPay && holdsKnownSpare, askCold,
  ].map(scale)] };
}

const dot = (w, x) => w.reduce((n, v, i) => n + Math.imul(v, x[i]), 0);
export function advantagesV8(model, { x, task }) {
  const hidden = model.hidden.length
    ? [...model.hidden.map((row) => Math.max(0, Math.min(64, dot(row, x) >> 6))), 64] : x;
  return model.heads[task].map((row) => Math.max(-24, Math.min(24, Math.round((dot(row, hidden) * 24) / 4096))));
}

export function correctionV8(model, input) {
  const [one, eight, late] = advantagesV8(model, input);
  const value = Math.round((one + 2 * eight + 3 * late) / 6);
  return Math.abs(value) <= model.thresholds[input.task] ? 0 : Math.max(-4, Math.min(4, value / 3));
}

export function makeV8(artifact, baseline, baseChecksum) {
  const { checksum, ...model } = structuredClone(artifact);
  const matrix = (m, n, k) => Array.isArray(m) && m.length === n && m.every(
    (row) => Array.isArray(row) && row.length === k && row.every((v) => Number.isInteger(v) && Math.abs(v) <= 127));
  const width = model.variant === "linear" ? 0 : SOCIAL_HIDDEN;
  if (model.format !== FORMAT_V8 || !["linear", "neural"].includes(model.variant) ||
      model.base !== baseChecksum || checksum !== socialChecksum(model) ||
      JSON.stringify(model.features) !== JSON.stringify(FEATURES_V8) ||
      JSON.stringify(model.horizons) !== JSON.stringify(HORIZONS) ||
      !matrix(model.hidden, width, FEATURES_V8.length) ||
      !TASKS.every((t) => matrix(model.heads?.[t], HORIZONS.length, width ? width + 1 : FEATURES_V8.length) &&
        Number.isInteger(model.thresholds?.[t]) && model.thresholds[t] >= 0 && model.thresholds[t] <= 24))
    throw Error("Incompatible v8 social model");
  return (input) => baseline(input) + correctionV8(model, encodeV8(input));
}

const allowAll = () => true;
const allowTrade = (action) => action.kind === "trade";

export function createGatedV8Hook(v8Artifact, v5Artifact, options = {}) {
  const { observe, ...overrides } = options;
  const socialPrior = makeV8(v8Artifact, makeSocialPrior(v5Artifact), v5Artifact.checksum);
  return {
    socialTravel: true, executableOnly: true, socialPrior,
    socialGate(world, actor, goal, candidates) {
      const { task } = v7Context(world, actor, goal);
      const reason = heldByHuman(world, goal.target) ? "player" :
        goal.item && (things[goal.item]?.office || things[goal.item]?.requires?.length) ? "story" :
          v8Artifact.thresholds[task] < 24 ? "supported" :
            candidates.some(allowTrade) ? "tradeOnly" : "disabled";
      observe?.({ actor, task, reason });
      if (reason === "supported") return allowAll;
      return reason === "tradeOnly" ? allowTrade : null;
    },
    ...overrides,
  };
}
