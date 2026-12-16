import forest from "../forest.json" with { type: "json" };
import { factions, membersOf, siteHolder } from "../faction.mjs";
import { guardAuthority } from "../guard-shields.mjs";
import { humanAvatar, humanAvatarIds } from "../human-cast.mjs";
import { LEVEL_CAP, cappedRank, levelTier, trackLevel } from "../level-tiers.mjs";
import { packOf, packPeople, packPlaces, packThings } from "../pack-registry.mjs";
import { arcanaLevel } from "./arcana-record.mjs";
import { hostile } from "./factions.mjs";
import { rootHolder } from "./items.mjs";
import { kingOf, rivalries } from "./office-authority.mjs";
import { FACTION_BRAIN_IDS, defaultDesireRankerSlot, registerDefaultDesireRanker } from "./social-schema.mjs";

export const DESIRE_RANKER_FORMAT = "cw-desire-ranker-v1", DESIRE_BUNDLE_FORMAT = "cw-desire-brains-v1", DESIRE_ENTITIES = ["avatar", "item", "place"], DESIRE_ROLES = FACTION_BRAIN_IDS;
export const DESIRE_BRAIN_KEYS = DESIRE_ENTITIES.flatMap((e) => DESIRE_ROLES.map((r) => `${e}:${r}`));
export const DESIRE_IN = 20, DESIRE_H = 12, DESIRE_SHIFT = 8, DESIRE_PARAM_COUNT = DESIRE_IN * DESIRE_H + DESIRE_H + DESIRE_H + 1;
export const DESIRE_FEATURE_NAMES = [
  "is_kind_a", "is_kind_b", "is_kind_c", "local", "same_pack",
  "tier_equal", "tier_above_1", "tier_above_2", "tier_below", "near_tier_up",
  "self_near_tier_up", "undiscovered_treasure", "novel", "same_faction", "rival_faction",
  "crowned_target", "mobile_target", "mutual_synergy", "trust_or_friendly", "bias",
];
function fnv1a32(text, seed = 2166136261) {
  let h = seed | 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const DESIRE_SCHEMA_HASH = fnv1a32(DESIRE_FEATURE_NAMES.join(",")).toString(16).padStart(8, "0");

const placeOf = (id) => packPlaces[id] ?? forest.places[id], thingOf = (id) => forest.things[id] ?? packThings[id], personOf = (id) => packPeople[id] ?? forest.people[id];
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v | 0), isNearTierUp = (lv) => lv === 5 || lv === 10 || lv === 14 || lv === 18;
const packIdOf = (id) => packOf(id)?.id ?? placeOf(id)?.packId ?? thingOf(id)?.packId ?? packPeople[id]?.packId ?? "core";
const roleOfFaction = (s, f) => (f ? (guardAuthority(s, f.guard) ? "crowned" : "crownless") : "natural");
export function factionMemo(s) {
  const members = new Map(), roles = new Map(), placeInfo = new Map();
  const m = {
    members: (f) => members.get(f) ?? (members.set(f, membersOf(s, f)), members.get(f)),
    actor: (a) => factions().find((f) => m.members(f).includes(a)) ?? null,
    role: (f) => roles.has(f) ? roles.get(f) : (roles.set(f, roleOfFaction(s, f)), roles.get(f)),
    place: (id) => placeInfo.get(id) ?? (placeInfo.set(id, placeFactionInfo(s, id, m)), placeInfo.get(id)),
  };
  return m;
}
export const actorFaction = (s, actor, fm = factionMemo(s)) => fm.actor(actor);
export const actorRoleKey = (s, actor, fm = factionMemo(s)) => fm.role(fm.actor(actor));

function placeFactionInfo(s, placeId, fm = factionMemo(s)) {
  const list = factions(), r = rivalries().find((x) => x.place === placeId);
  if (r) return { faction: list.find((f) => f.guard === r.guard) ?? null, role: kingOf(s, r) ? "crowned" : "crownless" };
  const holder = siteHolder(s, placeId);
  const fDirect = (holder && list.find((x) => x.guard === holder)) || list.find((f) => s.actors?.[f.guard]?.place === placeId);
  if (fDirect) return { faction: fDirect, role: fm.role(fDirect) };
  let bestF = null, bestN = 0;
  for (const f of list) {
    let n = 0;
    for (const m of fm.members(f)) { const a = s.actors?.[m]; if (a && !a.fate && !humanAvatar(m) && a.place === placeId) n++; }
    if (n > bestN) { bestN = n; bestF = f; }
  }
  const fac = bestF ?? list.find((f) => f.shieldHome === placeId || f.posts?.some((p) => p.from === placeId || p.to === placeId)) ?? null;
  return { faction: fac, role: fm.role(fac) };
}
export const placeFaction = (s, placeId, fm = factionMemo(s)) => fm.place(placeId).faction;
export const placeRoleKey = (s, placeId, fm = factionMemo(s)) => fm.place(placeId).role;

function itemFactionInfo(s, itemId, fm = factionMemo(s)) {
  const h = s.items?.[itemId] ? rootHolder(s, itemId) : null;
  for (const a of [h, s.ecosystem?.itemLastHolder?.[itemId], thingOf(itemId)?.holder])
    if (a && s.actors?.[a]) return { faction: fm.actor(a), role: fm.role(fm.actor(a)) };
  return h && placeOf(h) ? fm.place(h) : { faction: null, role: "natural" };
}
export const itemRoleKey = (s, itemId) => itemFactionInfo(s, itemId).role;
export const desireBrainKey = (s, kind, id, fm = factionMemo(s)) =>
  `${kind}:${kind === "avatar" ? actorRoleKey(s, id, fm) : kind === "item" ? itemFactionInfo(s, id, fm).role : kind === "place" ? placeRoleKey(s, id, fm) : "natural"}`;

const header = (format) => ({ format, inDim: DESIRE_IN, hidden: DESIRE_H, shift: DESIRE_SHIFT, schemaHash: DESIRE_SCHEMA_HASH });
export const createZeroDesireWeights = () => ({ ...header(DESIRE_RANKER_FORMAT), w1: new Int8Array(DESIRE_IN * DESIRE_H), b1: new Int32Array(DESIRE_H), w2: new Int8Array(DESIRE_H), b2: 0 });
export const createZeroDesireBundle = () => ({ ...header(DESIRE_BUNDLE_FORMAT), default: createZeroDesireWeights(), brains: Object.fromEntries(DESIRE_BRAIN_KEYS.map((k) => [k, createZeroDesireWeights()])) });

export function snapDesireParams(params) {
  const w = createZeroDesireWeights(); let k = 0;
  for (let i = 0; i < w.w1.length; i++, k++) w.w1[i] = clamp(Math.round(params[k] * 64), -127, 127);
  for (let j = 0; j < w.b1.length; j++, k++) w.b1[j] = clamp(Math.round(params[k] * 512), -32768, 32767);
  for (let j = 0; j < w.w2.length; j++, k++) w.w2[j] = clamp(Math.round(params[k] * 64), -127, 127);
  w.b2 = clamp(Math.round(params[k] * 512), -32768, 32767); return w;
}
export function desireWeightsChecksum(w) {
  let h = 2166136261 | 0;
  const mix = (v) => { for (let s = 0; s < 32; s += 8) h = Math.imul(h ^ ((v >>> s) & 0xff), 16777619); };
  mix(w.inDim ?? DESIRE_IN); mix(w.hidden ?? DESIRE_H); mix(w.shift ?? DESIRE_SHIFT);
  mix(fnv1a32(String(w.schemaHash ?? DESIRE_SCHEMA_HASH)));
  for (const arr of [w.w1, w.b1, w.w2]) for (let i = 0; i < arr.length; i++) mix(arr[i]);
  mix(w.b2 | 0);
  return (h >>> 0).toString(16).padStart(8, "0");
}
export function desireBundleChecksum(bundle) {
  let h = fnv1a32(bundle.default ? desireWeightsChecksum(bundle.default) : "none");
  for (const k of Object.keys(bundle.brains || {}).sort()) h = fnv1a32(`${k}:${desireWeightsChecksum(bundle.brains[k])}`, h);
  return (h >>> 0).toString(16).padStart(8, "0");
}
export const serializeDesireWeights = (w, meta = null) => ({
  ...header(DESIRE_RANKER_FORMAT), checksum: desireWeightsChecksum(w),
  w1: Array.from(w.w1), b1: Array.from(w.b1), w2: Array.from(w.w2), b2: w.b2 | 0, ...(meta ? { meta } : {}),
});
export const serializeDesireBundle = (bundle, meta = null) => ({
  ...header(DESIRE_BUNDLE_FORMAT), checksum: desireBundleChecksum(bundle),
  ...(bundle.default ? { default: serializeDesireWeights(bundle.default) } : {}),
  brains: Object.fromEntries(Object.keys(bundle.brains || {}).sort().map((k) => [k, serializeDesireWeights(bundle.brains[k])])),
  ...(meta ? { meta } : {}),
});
const sameSchema = (r) => r.inDim === DESIRE_IN && r.hidden === DESIRE_H && r.shift === DESIRE_SHIFT && r.schemaHash === DESIRE_SCHEMA_HASH;
export function deserializeDesireWeights(raw) {
  if (!raw) throw new Error("Unsupported desire ranker format: empty");
  if (raw.format === DESIRE_BUNDLE_FORMAT) {
    if (!sameSchema(raw)) throw new Error("Desire bundle schema mismatch.");
    const brains = Object.fromEntries(Object.entries(raw.brains || {}).map(([k, v]) => [k, deserializeDesireWeights(v)]));
    const bundle = { ...header(DESIRE_BUNDLE_FORMAT), ...(raw.default ? { default: deserializeDesireWeights(raw.default) } : {}), brains };
    if (raw.checksum && desireBundleChecksum(bundle) !== raw.checksum) throw new Error("Desire bundle checksum mismatch.");
    return bundle;
  }
  if (raw.format !== DESIRE_RANKER_FORMAT) throw new Error(`Unsupported desire ranker format: ${raw.format}`);
  if (!sameSchema(raw) || raw.w1?.length !== DESIRE_IN * DESIRE_H || raw.b1?.length !== DESIRE_H || raw.w2?.length !== DESIRE_H)
    throw new Error("Desire ranker schema mismatch.");
  const w = { ...header(DESIRE_RANKER_FORMAT), w1: Int8Array.from(raw.w1), b1: Int32Array.from(raw.b1), w2: Int8Array.from(raw.w2), b2: Array.isArray(raw.b2) ? raw.b2[0] | 0 : raw.b2 | 0 };
  if (raw.checksum && desireWeightsChecksum(w) !== raw.checksum) throw new Error("Desire ranker checksum mismatch.");
  return w;
}
export function scoreDesireFeatures(w, x) {
  const { w1, b1, w2 } = w;
  let score = w.b2 | 0;
  for (let j = 0; j < DESIRE_H; j++) {
    let acc = b1[j] | 0;
    for (let i = 0; i < DESIRE_IN; i++) { const xi = x[i] | 0; if (xi !== 0) acc = (acc + Math.imul(w1[i * DESIRE_H + j], xi)) | 0; }
    if (acc > 0) { const h = acc >> DESIRE_SHIFT; score = (score + Math.imul(w2[j], h > 127 ? 127 : h)) | 0; }
  }
  return score | 0;
}
function entityLevel(s, id) {
  if (!id) return 1;
  if (s?.actors && Object.hasOwn(s.actors, id)) return humanAvatarIds.includes(id) ? arcanaLevel(s, id) : trackLevel(s.actors[id].level ?? cappedRank(s.actors[id].xp));
  const th = thingOf(id), pl = !th ? placeOf(id) : null;
  if (th) return Math.min(LEVEL_CAP, Math.max(th.startLevel || 1, s?.ecosystem?.itemLevel?.[id] || 0, Number.isInteger(s?.items?.[id]?.level) ? s.items[id].level : 0));
  return pl ? Math.min(LEVEL_CAP, Math.max(pl.startLevel || 1, s?.placeMet && Object.hasOwn(s.placeMet, id) ? 1 + s.placeMet[id].length : 1, s?.ecosystem?.placeLevel?.[id] || 0)) : 1;
}

let activeHook = undefined;
export { registerDefaultDesireRanker };
export const getDesireRanker = () => (activeHook !== undefined ? activeHook : defaultDesireRankerSlot.factory ? defaultDesireRankerSlot.factory() : null);
export function withDesireRanker(hook, fn) { const prev = activeHook; activeHook = hook || null; try { return fn(); } finally { activeHook = prev; } }
export const createDesireRankerHook = (opts, extra = null) =>
  opts && typeof opts === "object" && !extra && ("weights" in opts || "overrideBrain" in opts || "overrideWeights" in opts || "onChoice" in opts)
    ? { ...opts } : { weights: opts || null, ...(extra || {}) };
function resolveWeights(hook, brainKey) {
  if (!hook) return null;
  if (hook.overrideBrain === brainKey && hook.overrideWeights) return hook.overrideWeights;
  const w = hook.weights ?? (hook.w1 || hook.brains ? hook : null);
  return !w ? null : w.format === DESIRE_BUNDLE_FORMAT || w.brains ? (w.brains?.[brainKey] ?? w.default ?? null) : (w.w1 ? w : null);
}

const feat = new Int32Array(DESIRE_IN);
export function rankDesire(s, entityKind, entityId, candidates, hook = getDesireRanker(), roll = undefined) {
  if (!candidates?.length) return null;
  const fm = factionMemo(s), brainKey = desireBrainKey(s, entityKind, entityId, fm), weights = resolveWeights(hook, brainKey);
  if (!weights) return null;
  const selfLv = entityLevel(s, entityId), selfTier = levelTier(selfLv).rank, selfNear = isNearTierUp(selfLv) ? 64 : 0;
  const selfPack = packIdOf(entityId), treasures = new Set(s.ecosystem?.treasures ?? []);
  const selfFac = entityKind === "avatar" ? fm.actor(entityId) : entityKind === "item" ? itemFactionInfo(s, entityId, fm).faction : fm.place(entityId).faction;
  const actorPlace = entityKind === "avatar" ? s.actors?.[entityId]?.place ?? null : null;
  const itemHolder = entityKind === "item" && s.items?.[entityId] ? rootHolder(s, entityId) : null;
  const seed = s.run?.seed ?? 0, turn = s.turn ?? 0;
  const scored = new Array(candidates.length);
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i], t = c.target;
    const isPlace = c.kind === "place" || c.kind === "visit", isItem = c.kind === "item", isActor = !isPlace && !isItem;
    const candLv = c.lv ?? entityLevel(s, t), candTier = c.tier ?? levelTier(candLv).rank, delta = candTier - selfTier;
    const tInfo = isActor ? { faction: fm.actor(t), role: fm.role(fm.actor(t)) } : isItem ? itemFactionInfo(s, t, fm) : fm.place(t);
    const tPlace = isPlace ? t : isActor ? s.actors?.[t]?.place : s.items?.[t] ? (s.actors[rootHolder(s, t)]?.place ?? rootHolder(s, t)) : null;
    const isLocal = c.local !== undefined ? Boolean(c.local) : Boolean(actorPlace && tPlace && (tPlace === actorPlace || placeOf(actorPlace)?.exits?.includes(tPlace)));
    const tkey = c.tkey ?? (isActor ? "actor" : isItem ? "item" : "place"), th = isItem ? thingOf(t) : null;
    const mutual = isItem ? s.ecosystem?.itemDesire?.[t]?.target === entityId : isPlace ? s.ecosystem?.placeDesire?.[t]?.target === entityId : s.actors?.[t]?.want?.target === entityId;
    let friendly = 0;
    if (isActor && (entityKind === "avatar" || (itemHolder && s.actors?.[itemHolder]))) {
      const ref = entityKind === "avatar" ? entityId : itemHolder;
      friendly = Math.min(64, Math.max(0, s.actors[ref]?.trust?.[t] || 0, s.actors[t]?.trust?.[ref] || 0) * 24);
    } else if (isActor && entityKind === "place") friendly = selfFac && fm.members(selfFac).includes(t) ? 64 : s.actors[t]?.visited?.includes(entityId) ? 32 : 0;
    else if (selfFac && tInfo.faction && selfFac.id === tInfo.faction.id) friendly = 32;
    feat[0] = (isPlace || (entityKind === "place" && isItem)) ? 64 : 0;
    feat[1] = isActor ? 64 : 0; feat[2] = entityKind === "avatar" && isItem ? 64 : 0;
    feat[3] = isLocal ? 64 : 0; feat[4] = packIdOf(t) === selfPack ? 64 : 0;
    feat[5] = delta === 0 ? 64 : 0; feat[6] = delta === 1 ? 64 : 0; feat[7] = delta >= 2 ? 64 : 0; feat[8] = delta < 0 ? 64 : 0;
    feat[9] = (c.nearTierUp ?? isNearTierUp(candLv)) ? 64 : 0; feat[10] = selfNear;
    feat[11] = (c.worldNovel ?? !treasures.has(`${tkey}:${t}`)) ? 64 : 0; feat[12] = (c.selfNovel ?? c.novel) ? 64 : 0;
    feat[13] = selfFac && tInfo.faction && selfFac.id === tInfo.faction.id ? 64 : 0;
    feat[14] = selfFac && tInfo.faction && selfFac.id !== tInfo.faction.id ? (hostile(s, selfFac.guard, tInfo.faction.guard) ? 64 : 32) : 0;
    feat[15] = tInfo.role === "crowned" ? 64 : 0;
    feat[16] = isActor ? (!personOf(t)?.anchored && !s.actors?.[t]?.fate ? 64 : 0) : th ? (!th.fixed && !th.locked && !th.sealed ? 64 : 0) : 0;
    feat[17] = mutual ? 64 : 0; feat[18] = friendly; feat[19] = 64;
    const score = scoreDesireFeatures(weights, feat);
    const tie = fnv1a32(`${seed}:${turn}:${entityKind}:${entityId}:${c.kind}:${t}`);
    scored[i] = { c, score, tie };
  }
  scored.sort((a, b) => b.score - a.score || a.tie - b.tie);
  let pick = scored[0];
  if (entityKind === "avatar" && scored.length > 1) {
    const k = Math.min(3, scored.length);
    const weights3 = k === 3 ? [6, 3, 1] : [7, 3];
    const rollVal = roll !== undefined ? (roll >>> 0) : fnv1a32(`${seed}:${turn}:${entityId}`);
    let r = rollVal % weights3.reduce((a, b) => a + b, 0);
    for (let i = 0; i < k; i++) { r -= weights3[i]; if (r < 0) { pick = scored[i]; break; } }
  }
  if (hook.onChoice) hook.onChoice({ entityKind, entityId, brainKey, turn, chosen: pick.c, score: pick.score, candidates: candidates.length });
  return pick.c;
}
