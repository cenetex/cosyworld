import {
  currentActor,
  humanAvatar,
} from "../human-cast.mjs";
import { recentOutcome } from "../knowledge.mjs";
import { learnedActionSignal } from "../learning.mjs";
import { levelReady, levelTier } from "../level-tiers.mjs";
import { keepReason } from "../life.mjs";
import { resentment, valueOf } from "../motives.mjs";
import { lanesFrom, transportPlace } from "../pack-transport.mjs";
import { entityActive, transports } from "../pack-registry.mjs";
import { knownRoute } from "../roaming-routes.mjs";
import {
  factions,
  factionMood,
  factionPost,
  membersOf,
} from "../faction.mjs";
import { gateGuardIds, gatePost, kingTrusts } from "../gate-presence.mjs";
import { guardAuthority } from "../guard-shields.mjs";
import { guardOf, guardPost } from "../resident-guard.mjs";
import {
  DREAM_FROM,
  heldOf,
  levelHome,
  levelOf,
  matchesWantedItem,
  wantOf,
} from "../want.mjs";
import { things, places } from "./catalog.mjs";
import {
  entityLevelOf,
  entityTierOf,
  itemDesireOf,
  placeDesireOf,
} from "./ecosystem.mjs";
import { hostile } from "./factions.mjs";
import { homeOf } from "./home.mjs";
import { carried, itemPlace, rootHolder } from "./items.mjs";
import { knownActors, planningReadsFor } from "./legal-actions.mjs";
import { routeBetween } from "./routing.mjs";
import { expects, nearbyWantedItem, needed } from "./social.mjs";
import { defaultRankerSlot, registerDefaultPlanRanker } from "./social-schema.mjs";
import { heardDelivery, wantedPlace } from "./talk-knowledge.mjs";
import { standoffFor } from "./standoffs.mjs";

export const RANKER_FORMAT = "cw-room-ranker-v4";
export const FACTION_BUNDLE_FORMAT = "cw-faction-brains-v4";
export const RANKER_IN = 48;
export const RANKER_H = 24;
export const RANKER_SHIFT = 9;

export const FACTION_BRAIN_IDS = [
  "natural",
  "crowned",
  "crownless",
];

export const FEATURE_NAMES = [
  "is_wait",
  "is_sleep",
  "is_move",
  "is_move_carry",
  "is_talk",
  "is_take",
  "is_drop",
  "is_give",
  "is_ask",
  "is_trade",
  "is_threaten",
  "is_attack",
  "is_guard",
  "is_intercept",
  "is_other",
  "level_ready",
  "at_home",
  "has_want",
  "carry_load",
  "in_standoff",
  "actor_level",
  "matches_want_item",
  "matches_want_person",
  "matches_want_place",
  "step_toward_want",
  "step_toward_home",
  "step_toward_unvisited",
  "is_transport",
  "item_value_me",
  "trade_net_value",
  "is_kept_item",
  "target_trust",
  "target_grievance",
  "level_diff",
  "social_signal",
  "combat_signal",
  "target_faction_relation",
  "target_faction_stakes",
  "guard_post_signal",
  "gate_tactic_signal",
  "tier_delta",
  "meets_place_desire",
  "meets_item_desire",
  "card_novelty",
  "card_is_treasure",
  "card_is_voyage",
  "near_tier_up",
  "world_tier_pressure",
];

function fnv1a32(text, seed = 2166136261) {
  let h = seed | 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const SCHEMA_HASH = fnv1a32(`${RANKER_FORMAT}:${FEATURE_NAMES.join(",")}`);

const clamp8 = (v) => (v < -127 ? -127 : v > 127 ? 127 : v | 0);

export function splitCastIncludes(actor, salt = 0) {
  return splitHash(actor, salt) >= 0x80000000;
}

function splitHash(actor, salt) {
  const h = fnv1a32(`lineage:${salt}:${actor}`);
  return Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
}

export function balancedSplit(s, salt, swap = false) {
  const groups = Object.groupBy(Object.keys(s.actors).filter(id =>
    id !== currentActor(s) && entityActive(s, id)), id => actorBrainKey(s, id));
  const chosen = new Set();
  for (const ids of Object.values(groups)) {
    ids.sort((a, b) => splitHash(a, salt) - splitHash(b, salt));
    ids.forEach((id, i) => { if ((i % 2 === 0) !== swap) chosen.add(id); });
  }
  return chosen;
}

export function createZeroWeights() {
  return {
    format: RANKER_FORMAT,
    inDim: RANKER_IN,
    hidden: RANKER_H,
    shift: RANKER_SHIFT,
    schemaHash: SCHEMA_HASH,
    w1: new Int8Array(RANKER_IN * RANKER_H),
    b1: new Int32Array(RANKER_H),
    w2: new Int8Array(RANKER_H),
    b2: new Int32Array(1),
  };
}

export function createRandomWeights(seed = 1, scale = 48) {
  const weights = createZeroWeights();
  let state = (seed | 0) ^ 0x9e3779b9;
  const nextInt = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return state;
  };
  const randRange = (limit) => {
    const span = limit * 2 + 1;
    return (((nextInt() >>> 0) % span) - limit) | 0;
  };
  for (let i = 0; i < weights.w1.length; i++) weights.w1[i] = clamp8(randRange(scale));
  for (let j = 0; j < weights.b1.length; j++) weights.b1[j] = Math.imul(randRange(scale), 64);
  for (let j = 0; j < weights.w2.length; j++) weights.w2[j] = clamp8(randRange(scale));
  weights.b2[0] = Math.imul(randRange(scale), 16);
  return weights;
}

export function weightsChecksum(weights) {
  let h = 2166136261 | 0;
  const mix = (v) => {
    h ^= v & 0xff;
    h = Math.imul(h, 16777619);
    h ^= (v >>> 8) & 0xff;
    h = Math.imul(h, 16777619);
    h ^= (v >>> 16) & 0xff;
    h = Math.imul(h, 16777619);
    h ^= (v >>> 24) & 0xff;
    h = Math.imul(h, 16777619);
  };
  mix(weights.inDim ?? RANKER_IN);
  mix(weights.hidden ?? RANKER_H);
  mix(weights.shift ?? RANKER_SHIFT);
  mix(weights.schemaHash ?? SCHEMA_HASH);
  for (let i = 0; i < weights.w1.length; i++) mix(weights.w1[i]);
  for (let i = 0; i < weights.b1.length; i++) mix(weights.b1[i]);
  for (let i = 0; i < weights.w2.length; i++) mix(weights.w2[i]);
  mix(weights.b2[0]);
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function serializeWeights(weights, meta = null) {
  return {
    format: RANKER_FORMAT,
    inDim: RANKER_IN,
    hidden: RANKER_H,
    shift: RANKER_SHIFT,
    schemaHash: SCHEMA_HASH,
    checksum: weightsChecksum(weights),
    w1: Array.from(weights.w1),
    b1: Array.from(weights.b1),
    w2: Array.from(weights.w2),
    b2: Array.from(weights.b2),
    ...(meta ? { meta } : {}),
  };
}

export function actorBrainKey(s, actor) {
  const f = factions().find((fac) => membersOf(s, fac).includes(actor));
  if (!f) return "natural";
  return guardAuthority(s, f.guard) ? "crowned" : "crownless";
}

export function createZeroFactionBundle(ids = FACTION_BRAIN_IDS) {
  const map = {};
  for (const id of ids) {
    if (id !== "natural" && id !== "default") map[id] = createZeroWeights();
  }
  return {
    format: FACTION_BUNDLE_FORMAT,
    inDim: RANKER_IN,
    hidden: RANKER_H,
    shift: RANKER_SHIFT,
    schemaHash: SCHEMA_HASH,
    default: createZeroWeights(),
    factions: map,
  };
}

export function bundleChecksum(bundle) {
  const keys = Object.keys(bundle.factions || {}).sort();
  let h = fnv1a32(weightsChecksum(bundle.default));
  for (const k of keys) {
    h = fnv1a32(`${k}:${weightsChecksum(bundle.factions[k])}`, h);
  }
  return h.toString(16).padStart(8, "0");
}

export function serializeFactionBundle(bundle, meta = null) {
  const map = {};
  for (const k of Object.keys(bundle.factions || {}).sort()) {
    map[k] = serializeWeights(bundle.factions[k]);
  }
  return {
    format: FACTION_BUNDLE_FORMAT,
    inDim: RANKER_IN,
    hidden: RANKER_H,
    shift: RANKER_SHIFT,
    schemaHash: SCHEMA_HASH,
    checksum: bundleChecksum(bundle),
    default: serializeWeights(bundle.default),
    factions: map,
    ...(meta ? { meta } : {}),
  };
}

export function deserializeWeights(raw) {
  if (!raw) throw new Error("Unsupported ranker format: empty");
  if (raw.format === FACTION_BUNDLE_FORMAT) {
    const map = {};
    for (const [k, v] of Object.entries(raw.factions || {})) {
      map[k] = deserializeWeights(v);
    }
    const bundle = {
      format: FACTION_BUNDLE_FORMAT,
      inDim: RANKER_IN,
      hidden: RANKER_H,
      shift: RANKER_SHIFT,
      schemaHash: SCHEMA_HASH,
      default: deserializeWeights(raw.default),
      factions: map,
    };
    if (raw.checksum && bundleChecksum(bundle) !== raw.checksum)
      throw new Error("Faction bundle checksum mismatch.");
    return bundle;
  }
  if (raw.format !== RANKER_FORMAT)
    throw new Error(`Unsupported ranker format: ${raw?.format}`);
  if (
    raw.inDim !== RANKER_IN ||
    raw.hidden !== RANKER_H ||
    raw.shift !== RANKER_SHIFT ||
    raw.schemaHash !== SCHEMA_HASH
  )
    throw new Error("Ranker weight schema mismatch.");
  const weights = {
    format: RANKER_FORMAT,
    inDim: RANKER_IN,
    hidden: RANKER_H,
    shift: RANKER_SHIFT,
    schemaHash: SCHEMA_HASH,
    w1: Int8Array.from(raw.w1),
    b1: Int32Array.from(raw.b1),
    w2: Int8Array.from(raw.w2),
    b2: Int32Array.from(raw.b2),
  };
  if (raw.checksum && weightsChecksum(weights) !== raw.checksum)
    throw new Error("Ranker weight checksum mismatch.");
  return weights;
}

export const PARAM_COUNT = RANKER_IN * RANKER_H + RANKER_H + RANKER_H + 1;

export function snapFloatParams(params) {
  const weights = createZeroWeights();
  let k = 0;
  for (let i = 0; i < weights.w1.length; i++, k++) {
    const q = Math.round(params[k] * 64);
    weights.w1[i] = clamp8(q);
  }
  for (let j = 0; j < weights.b1.length; j++, k++) {
    const q = Math.round(params[k] * 512);
    weights.b1[j] = q < -32768 ? -32768 : q > 32767 ? 32767 : q | 0;
  }
  for (let j = 0; j < weights.w2.length; j++, k++) {
    const q = Math.round(params[k] * 64);
    weights.w2[j] = clamp8(q);
  }
  const qOut = Math.round(params[k] * 512);
  weights.b2[0] = qOut < -32768 ? -32768 : qOut > 32767 ? 32767 : qOut | 0;
  return weights;
}

const hiddenScratch = new Int16Array(RANKER_H);
const featureScratch = new Int8Array(RANKER_IN);

export function scoreFeatures(weights, x) {
  const w1 = weights.w1;
  const b1 = weights.b1;
  const w2 = weights.w2;
  const H = RANKER_H;
  for (let j = 0; j < H; j++) {
    let acc = b1[j] | 0;
    for (let i = 0; i < RANKER_IN; i++) {
      const xi = x[i];
      if (xi !== 0) acc = (acc + Math.imul(w1[i * H + j], xi)) | 0;
    }
    if (acc <= 0) {
      hiddenScratch[j] = 0;
    } else {
      const shifted = acc >> RANKER_SHIFT;
      hiddenScratch[j] = shifted > 127 ? 127 : shifted;
    }
  }
  let score = weights.b2[0] | 0;
  for (let j = 0; j < H; j++) {
    const hj = hiddenScratch[j];
    if (hj !== 0) score = (score + Math.imul(w2[j], hj)) | 0;
  }
  return score | 0;
}

const itemIds = Object.keys(things);

function activeWantOf(s, actor) {
  if (!humanAvatar(actor)) return wantOf(s, actor) ?? heardDelivery(s, actor);
  const quests = heldOf(s.actors[actor]).filter((w) => w.from !== DREAM_FROM);
  return quests.length ? quests[quests.length - 1] : wantOf(s, actor);
}

function wantItemHolder(s, actor, want) {
  if (!want || want.kind !== "item") return null;
  const item = nearbyWantedItem(s, actor, want);
  if (!item || !s.items[item]) return null;
  const holder = rootHolder(s, item);
  return holder !== actor && s.actors[holder] && (humanAvatar(actor) || itemPlace(s, item) === s.actors[actor].place) ? holder : null;
}

function wantDestination(s, actor, want) {
  if (!want) return null;
  if (want.kind === "place") return want.target;
  if (want.kind === "person") return wantedPlace(s, actor, want);
  if (want.kind === "item") {
    const item = nearbyWantedItem(s, actor, want);
    if (!item || !s.items[item]) return null;
    if (rootHolder(s, item) === actor) {
      if (want.step?.verb === "give") return wantedPlace(s, actor, want, want.step.to);
      if (want.step?.at) return want.step.at;
      return null;
    }
    return wantedPlace(s, actor, want, item);
  }
  return null;
}

function nextHop(s, actor, here, dest, reads) {
  if (!dest || dest === here) return null;
  const known = s.routeKnowledge?.[actor];
  if (known) {
    const path = knownRoute(s, actor, here, dest);
    if (path && path.length >= 2) return path[1];
  }
  const route = routeBetween(s, here, dest, actor, reads);
  return route && route.length >= 2 ? route[1] : null;
}

function portBestTier(s, portId, excludeActor = null) {
  let best = entityTierOf(s, portId);
  for (const [id, a] of Object.entries(s.actors)) {
    if (id !== excludeActor && a.place === portId && !a.fate && entityActive(s, id)) {
      const t = entityTierOf(s, id);
      if (t > best) best = t;
    }
  }
  for (const [iid, item] of Object.entries(s.items)) {
    if (item.holder === portId && entityActive(s, iid)) {
      const t = entityTierOf(s, iid);
      if (t > best) best = t;
    }
  }
  return best;
}

function shipHorizon(s, shipPlace, actor, visited) {
  const entry = Object.entries(transports).find(([, t]) => t.place === shipPlace);
  if (!entry) return { bestTier: 0, hasUnvisited: false, hasIsland: false };
  const [tid, t] = entry;
  const dock = s.transports?.[tid]?.dock;
  if (!dock) return { bestTier: 0, hasUnvisited: false, hasIsland: false };
  let bestTier = 0;
  let hasUnvisited = false;
  let hasIsland = false;
  for (const dest of lanesFrom(t, dock)) {
    if (!entityActive(s, dest)) continue;
    const pt = portBestTier(s, dest, actor);
    if (pt > bestTier) bestTier = pt;
    if (!visited.has(dest)) {
      hasUnvisited = true;
      if (Array.isArray(places[dest]?.exits) && places[dest].exits.length === 0) hasIsland = true;
    }
  }
  return { bestTier, hasUnvisited, hasIsland };
}

function buildActorContext(s, actor) {
  const a = s.actors[actor];
  const here = a.place;
  const reads = planningReadsFor(s);
  const want = activeWantOf(s, actor);
  const home = levelHome(s, actor) ?? homeOf(actor, s) ?? null;
  const wantDest = wantDestination(s, actor, want);
  const wantHolder = wantItemHolder(s, actor, want);
  const held = carried(s, actor, itemIds);
  const conflict = standoffFor(s, actor);
  const myLevel = levelOf(s, actor);
  const myTier = levelTier(myLevel).rank;
  const ready = !humanAvatar(actor) && levelReady(a);
  const visited = new Set(a.visited || []);

  let roomPeers = 0;
  let guardHere = false;
  for (const id of knownActors(s, here)) {
    if (id !== actor && !s.actors[id]?.sleeping) {
      roomPeers++;
      if (s.actors[id]?.guarding) guardHere = true;
    }
  }

  let hasSpare = false;
  for (const item of held) {
    if (!needed(s, actor, item) && !keepReason(s, actor, item)) {
      hasSpare = true;
      break;
    }
  }

  const recentSet = new Set();
  const recentReceived = new Set();
  const recentGave = new Set();
  const log = s.log || [];
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (s.turn - e.turn > 12) break;
    if (e.kind !== "action") continue;
    if (s.turn - e.turn <= 4 && e.actorId === actor) {
      recentSet.add(`${e.verb}:${e.targetId ?? ""}:${e.itemId ?? ""}`);
    }
    if (e.accepted !== true) continue;
    if (e.verb === "give") {
      if (e.actorId === actor && e.targetId && e.itemId) recentGave.add(`${e.targetId}:${e.itemId}`);
      else if (e.targetId === actor && e.actorId && e.itemId) recentReceived.add(`${e.actorId}:${e.itemId}`);
    } else if (e.verb === "ask") {
      if (e.actorId === actor && e.targetId && e.itemId) recentReceived.add(`${e.targetId}:${e.itemId}`);
      else if (e.targetId === actor && e.actorId && e.itemId) recentGave.add(`${e.actorId}:${e.itemId}`);
    } else if (e.verb === "trade") {
      if (e.actorId === actor && e.targetId) {
        if (e.itemId) recentGave.add(`${e.targetId}:${e.itemId}`);
        if (e.receiveId) recentReceived.add(`${e.targetId}:${e.receiveId}`);
      } else if (e.targetId === actor && e.actorId) {
        if (e.itemId) recentReceived.add(`${e.actorId}:${e.itemId}`);
        if (e.receiveId) recentGave.add(`${e.actorId}:${e.receiveId}`);
      }
    }
  }

  const allGuards = gateGuardIds();
  const guardSet = new Set(allGuards);
  const isGuard = guardSet.has(actor);
  const myFaction = factions().find((f) => membersOf(s, f).includes(actor)) ?? null;
  const myMembers = myFaction ? new Set(membersOf(s, myFaction)) : null;
  const myPost = isGuard ? (guardPost(actor, s) ?? factionPost(s, actor)) : null;
  const atGate = gatePost(here);
  const atMyPost = Boolean(isGuard && atGate && (!myPost || myPost.from === here));
  const postHop = myPost && myPost.from !== here ? nextHop(s, actor, here, myPost.from, reads) : null;
  const myMood = myFaction ? factionMood(s, myFaction) : null;
  const troubleHop = myMood?.troubleAt && myMood.troubleAt !== here
    ? nextHop(s, actor, here, myMood.troubleAt, reads)
    : null;
  const blockingGuards = new Set();
  if (atGate && !isGuard) {
    const g = guardOf(s, here, atGate.to, actor);
    if (g) blockingGuards.add(g);
    const hopWantTmp = nextHop(s, actor, here, wantDest, reads);
    if (hopWantTmp) {
      const gw = guardOf(s, here, hopWantTmp, actor);
      if (gw) blockingGuards.add(gw);
    }
  }

  const hereDesire = placeDesireOf(s, here);
  const talked = new Set(a.talked || []);
  const treasures = new Set(s.ecosystem?.treasures || []);
  const carriedDesires = new Map();
  const itemDesireHops = new Set();
  for (const iid of held) {
    const d = itemDesireOf(s, iid);
    if (d) {
      carriedDesires.set(iid, d);
      const dest = d.kind === "visit" ? d.target : s.actors[d.target]?.place ?? null;
      const hop = dest && dest !== here ? nextHop(s, actor, here, dest, reads) : null;
      if (hop) itemDesireHops.add(hop);
    }
  }
  let roomHasAtTier = false;
  if (entityTierOf(s, here) >= myTier && hereDesire) roomHasAtTier = true;
  if (!roomHasAtTier) {
    for (const id of knownActors(s, here)) {
      if (id !== actor && entityTierOf(s, id) >= myTier) {
        roomHasAtTier = true;
        break;
      }
    }
  }
  if (!roomHasAtTier) {
    for (const iid of itemIds) {
      if (s.items[iid]?.holder === here && entityTierOf(s, iid) >= myTier) {
        roomHasAtTier = true;
        break;
      }
    }
  }

  return {
    a,
    here,
    want,
    home,
    wantDest,
    wantHolder,
    hopWant: nextHop(s, actor, here, wantDest, reads),
    hopHome: nextHop(s, actor, here, home, reads),
    carryCount: held.length,
    held,
    hereDesire,
    carriedDesires,
    itemDesireHops,
    roomHasAtTier,
    talked,
    treasures,
    hasSpare,
    conflict,
    resolve: conflict ? (conflict.resolve[actor] ?? 0) : 0,
    myLevel,
    myTier,
    levelReady: ready,
    atHome: Boolean(home && here === home),
    visited,
    roomPeers,
    guardHere,
    recentSet,
    recentReceived,
    recentGave,
    guardSet,
    isGuard,
    myFaction,
    myMembers,
    atGate,
    atMyPost,
    postHop,
    troubleHop,
    blockingGuards,
  };
}

export function extractActionFeatures(s, actor, action, ctx, out = new Int8Array(RANKER_IN)) {
  out.fill(0);
  const kind = action.kind;

  if (kind === "wait") {
    if (action.sleep) out[1] = 64;
    else out[0] = 64;
  } else if (kind === "move" || kind === "course") {
    if (action.item) out[3] = 64;
    else out[2] = 64;
  } else if (kind === "talk") out[4] = 64;
  else if (kind === "take") out[5] = 64;
  else if (kind === "drop") out[6] = 64;
  else if (kind === "give") out[7] = 64;
  else if (kind === "ask") out[8] = 64;
  else if (kind === "trade") out[9] = 64;
  else if (kind === "threaten") out[10] = 64;
  else if (kind === "attack") out[11] = 64;
  else if (kind === "guard") out[12] = 64;
  else if (kind === "intercept") out[13] = 64;
  else out[14] = 64;

  out[15] = ctx.levelReady ? 96 : 0;
  out[16] = ctx.atHome ? 64 : 0;
  out[17] = ctx.want ? 64 : 0;
  out[18] = clamp8(ctx.carryCount * 32);
  out[19] = ctx.conflict ? (ctx.resolve <= 1 ? 127 : 64) : 0;
  out[20] = clamp8(ctx.myLevel * 6);

  const want = ctx.want;
  const gainItem = kind === "trade" ? action.receive : (kind === "take" || kind === "ask" || kind === "eat" ? action.item : null);
  const giveItem = kind === "drop" || kind === "give" || kind === "trade" ? action.item : null;

  if (want) {
    if (gainItem && matchesWantedItem(want, gainItem)) {
      out[21] = 96;
    } else if (
      (kind === "give" || (kind === "trade" && !s.actors[actor].want)) &&
      want.step?.verb === "give" &&
      matchesWantedItem(want, action.item) &&
      action.target === want.step.to
    ) {
      out[21] = 96;
    } else if (giveItem && needed(s, actor, giveItem)) {
      out[21] = -64;
    }

    if (
      action.target &&
      ((want.kind === "person" && action.target === want.target) ||
        (want.step?.to && action.target === want.step.to))
    ) {
      out[22] = 96;
    } else if (action.target && ctx.wantHolder && action.target === ctx.wantHolder) {
      out[22] = 64;
    }

    const dest = kind === "accompany" ? action.destination : (kind === "move" || kind === "course" ? action.target : null);
    if (dest && want.kind === "place" && dest === want.target) {
      out[23] = 96;
    } else if (dest && ctx.wantDest && dest === ctx.wantDest) {
      out[23] = 64;
    }
  }
  if (kind === "accept") out[23] = 96;

  const moveDest = kind === "accompany" ? action.destination : (kind === "move" || kind === "course" ? action.target : null);
  if (moveDest) {
    if (ctx.hopWant) out[24] = moveDest === ctx.hopWant ? 96 : -32;
    if (ctx.hopHome) out[25] = moveDest === ctx.hopHome ? 96 : -32;
    if (!ctx.visited.has(moveDest)) out[26] = 64;
    if (kind === "course" || transportPlace(moveDest) || transportPlace(ctx.here)) out[27] = 64;
  }

  if (gainItem) {
    const val = valueOf(s, actor, gainItem);
    out[28] = clamp8(val * 12);
    if (kind === "take" && !ctx.hasSpare && ctx.carryCount < 3) out[29] = 32;
  } else if (giveItem) {
    const val = valueOf(s, actor, giveItem);
    out[28] = clamp8(-val * 12);
  }
  if (kind === "trade" && action.item && action.receive) {
    const net = valueOf(s, actor, action.receive) - valueOf(s, actor, action.item);
    out[29] = clamp8(net * 16);
  }
  if (giveItem && (needed(s, actor, giveItem) || keepReason(s, actor, giveItem))) {
    out[30] = 96;
  } else if (kind === "drop" && (action.quest !== undefined || action.tarot !== undefined)) {
    out[30] = 96;
  }

  const targetActor = action.target && s.actors[action.target] ? action.target : null;
  let targetLevel = ctx.myLevel;
  let targetTier = ctx.myTier;
  if (targetActor) {
    const trust = s.actors[targetActor].trust?.[actor] || 0;
    const grudge = resentment(s, targetActor, actor) || 0;
    targetLevel = levelOf(s, targetActor);
    targetTier = levelTier(targetLevel).rank;
    out[31] = clamp8(trust * 24);
    out[32] = clamp8(grudge * 40);
    out[33] = clamp8((ctx.myLevel - targetLevel) * 16);
  }

  let social = 0;
  if (kind === "ask" || kind === "accompany") {
    social += expects(s, action) ? 48 : -32;
  } else if (kind === "trade" || kind === "give") {
    social += 48;
  }
  if (
    targetActor &&
    (ctx.recentSet.has(`${kind}:${targetActor}:${action.item ?? ""}`) ||
      ctx.recentSet.has(`${kind}:${targetActor}:`))
  ) {
    social -= 64;
  }
  if (
    targetActor &&
    (((kind === "give" || kind === "trade") && action.item && ctx.recentReceived.has(`${targetActor}:${action.item}`)) ||
      (kind === "ask" && action.item && ctx.recentGave.has(`${targetActor}:${action.item}`)) ||
      (kind === "trade" && action.receive && ctx.recentGave.has(`${targetActor}:${action.receive}`)))
  ) {
    social -= 96;
  }
  social += learnedActionSignal(s, actor, action);
  out[34] = clamp8(social);

  const isAlly = Boolean(targetActor && ctx.myMembers?.has(targetActor));
  const isWarEnemy = Boolean(targetActor && hostile(s, actor, targetActor));
  const targetHoldsForbids = Boolean(
    targetActor && ctx.myFaction?.forbids && s.items[ctx.myFaction.forbids] &&
    rootHolder(s, ctx.myFaction.forbids) === targetActor,
  );
  const targetAtGateClash = Boolean(
    targetActor && ctx.atGate && !isAlly &&
    (ctx.blockingGuards.has(targetActor) || ctx.atMyPost),
  );
  let combat = 0;
  if (kind === "threaten" && targetActor) {
    if (isWarEnemy || targetHoldsForbids) combat += 96;
    else if (targetAtGateClash) combat += 72;
    else if (ctx.wantHolder === targetActor) combat += 48;
    else combat -= 64;
    if (isAlly) combat -= 96;
    if (ctx.guardHere) combat -= 32;
  } else if (kind === "attack" && targetActor && ctx.conflict) {
    const tRes = ctx.conflict.resolve[targetActor] ?? 4;
    combat += (5 - tRes) * 24;
    if (ctx.conflict.hitBy?.[actor] === targetActor) combat += 32;
    if (isWarEnemy || targetHoldsForbids || targetAtGateClash) combat += 32;
    if (isAlly) combat -= 96;
  } else if (kind === "guard" && ctx.conflict) {
    combat += ctx.resolve <= 1 ? 96 : -32;
  } else if (kind === "intercept" && targetActor && ctx.conflict) {
    const myTrust = s.actors[actor].trust?.[targetActor] || 0;
    combat += ctx.conflict.hitBy?.[targetActor] ? 48 + myTrust * 16 : -32;
  }
  out[35] = clamp8(combat);

  out[36] = isAlly ? 96 : isWarEnemy ? -96 : 0;

  let stakes = 0;
  if (ctx.myFaction) {
    const fWant = ctx.myFaction.want;
    const fForbids = ctx.myFaction.forbids;
    if (targetActor && fForbids && s.items[fForbids] && rootHolder(s, fForbids) === targetActor)
      stakes += 96;
    if (targetActor && fWant && s.items[fWant] && rootHolder(s, fWant) === targetActor)
      stakes += 64;
    if (gainItem && fWant && gainItem === fWant) stakes += 64;
    if (giveItem && fForbids && giveItem === fForbids) stakes += 48;
  }
  out[37] = clamp8(stakes);

  let postSig = 0;
  if (ctx.isGuard) {
    if (moveDest) {
      if (ctx.postHop && moveDest === ctx.postHop) postSig += 96;
      else if (ctx.troubleHop && moveDest === ctx.troubleHop) postSig += 80;
      else if (ctx.atMyPost) postSig -= 64;
    } else if (ctx.atMyPost) {
      postSig += 64;
    }
  } else if (moveDest && ctx.troubleHop && moveDest === ctx.troubleHop) {
    postSig += 48;
  }
  out[38] = clamp8(postSig);

  let gateSig = 0;
  if (kind === "talk" && targetActor && ctx.atGate && ctx.guardSet.has(targetActor) && !ctx.isGuard) {
    if (kingTrusts(s, targetActor, actor)) gateSig += 96;
  } else if (
    targetActor &&
    ctx.blockingGuards.has(targetActor) &&
    (kind === "threaten" || kind === "attack")
  ) {
    gateSig += 80;
  } else if (
    ctx.atMyPost &&
    targetActor &&
    !isAlly &&
    (kind === "threaten" || kind === "attack")
  ) {
    gateSig += 80;
  } else if (kind === "intercept" && isAlly && ctx.conflict) {
    gateSig += 96;
  }
  out[39] = clamp8(gateSig);

  const primaryEntity =
    gainItem ||
    (kind === "drop" ? action.item : null) ||
    targetActor ||
    moveDest ||
    null;
  let cardTier = ctx.myTier;
  let cardLv = ctx.myLevel;
  let shipInfo = null;
  if (kind === "course" && moveDest) {
    cardLv = entityLevelOf(s, moveDest);
    cardTier = portBestTier(s, moveDest, actor);
    out[40] = clamp8((cardTier - ctx.myTier) * 40);
  } else if (kind === "move" && moveDest && transportPlace(moveDest)) {
    shipInfo = shipHorizon(s, moveDest, actor, ctx.visited);
    cardTier = shipInfo.bestTier;
    out[40] = clamp8((cardTier - ctx.myTier) * 40);
  } else if (primaryEntity) {
    cardLv = entityLevelOf(s, primaryEntity);
    cardTier = levelTier(cardLv).rank;
    out[40] = clamp8((cardTier - ctx.myTier) * 40);
  } else if (kind === "wait" || kind === "sleep") {
    out[40] = -32;
  }

  let meetsPlace = 0;
  if (kind === "drop" && action.item && ctx.hereDesire?.kind === "item" && ctx.hereDesire.target === action.item) {
    meetsPlace = 127;
  } else if (moveDest) {
    const destDesire = placeDesireOf(s, moveDest);
    if (destDesire?.kind === "visitor" && destDesire.target === actor) {
      meetsPlace = 127;
    } else if (destDesire?.kind === "item" && ctx.held.includes(destDesire.target)) {
      meetsPlace = 96;
    }
  } else if (gainItem && ctx.hereDesire?.kind === "item" && ctx.hereDesire.target === gainItem) {
    meetsPlace = 64;
  }
  out[41] = meetsPlace;

  let meetsItem = 0;
  if (moveDest) {
    for (const d of ctx.carriedDesires.values()) {
      if (d.kind === "visit" && d.target === moveDest) {
        meetsItem = 127;
        break;
      }
    }
    if (meetsItem === 0 && ctx.itemDesireHops.has(moveDest)) meetsItem = 80;
  } else if ((kind === "give" || kind === "trade") && giveItem && targetActor) {
    const d = ctx.carriedDesires.get(giveItem) ?? itemDesireOf(s, giveItem);
    if (d?.kind === "holder" && d.target === targetActor) meetsItem = 127;
  } else if (gainItem) {
    const d = itemDesireOf(s, gainItem);
    if (d?.kind === "holder" && d.target === actor) meetsItem = 127;
    else if (d) meetsItem = 64;
  }
  out[42] = meetsItem;

  let novelty = 0;
  if (moveDest && !ctx.visited.has(moveDest)) {
    novelty = ctx.treasures.has(`place:${moveDest}`) ? 80 : 127;
  } else if (targetActor && !ctx.talked.has(targetActor)) {
    novelty = ctx.treasures.has(`actor:${targetActor}`) ? 80 : 127;
  } else if (gainItem && rootHolder(s, gainItem) !== actor) {
    novelty = ctx.treasures.has(`item:${gainItem}`) ? 64 : 112;
  }
  out[43] = novelty;

  let treasure = 0;
  if (cardTier >= 2) treasure = 127;
  else if (cardTier === 1) treasure = 64;
  if (kind === "accept" && (action.box || action.place)) treasure = Math.max(treasure, 96);
  out[44] = treasure;

  let voyage = 0;
  if (kind === "course" && moveDest) {
    const isIsland = Array.isArray(places[moveDest]?.exits) && places[moveDest].exits.length === 0;
    if (!ctx.visited.has(moveDest) && isIsland) voyage = 127;
    else if (!ctx.visited.has(moveDest)) voyage = 112;
    else voyage = 48;
  } else if (moveDest) {
    const onShip = transportPlace(ctx.here);
    const toShip = transportPlace(moveDest);
    if (toShip && shipInfo) {
      if (shipInfo.hasIsland) voyage = 127;
      else if (shipInfo.hasUnvisited) voyage = 96;
      else voyage = 0;
    } else if (onShip && !ctx.visited.has(moveDest)) {
      voyage = 112;
    } else if (onShip) {
      voyage = 64;
    }
  }
  out[45] = voyage;

  out[46] =
    primaryEntity && (cardLv === 5 || cardLv === 10 || cardLv === 14 || cardLv === 18)
      ? 127
      : 0;

  let pressure = 0;
  if (ctx.myTier >= 1 && !ctx.roomHasAtTier) {
    if (moveDest || meetsPlace > 0 || meetsItem > 0 || voyage > 0) pressure = 96;
    else if (kind === "wait" || kind === "sleep") pressure = -64;
  }
  out[47] = pressure;

  return out;
}

function rememberedHelpers(s, actor) {
  const helpers = new Map();
  for (const [id, memory] of Object.entries(s.knowledge?.known?.[actor] ?? {})) {
    const fact = s.knowledge.facts[id];
    if (!recentOutcome(s, fact)) continue;
    const helper = fact.source.actorId;
    if (helper === actor || hostile(s, actor, helper) || resentment(s, actor, helper)) continue;
    if (memory.kind === "witnessed") helpers.set(helper, 2);
    else if (memory.kind === "heard" && !helpers.has(helper) && s.actors[actor].trust?.[memory.teller] > 0 &&
      !hostile(s, actor, memory.teller) && !resentment(s, actor, memory.teller)) helpers.set(helper, 1);
  }
  return helpers;
}

export function rankAction(s, actor, actions, weights, onChoice = null) {
  if (!actions || !actions.length) return null;
  if (actions.length === 1) return actions[0];
  const ctx = buildActorContext(s, actor);
  const seed = s.run?.seed ?? 1;
  const turn = s.turn ?? 0;
  let bestAction = actions[0];
  let bestScore = -2147483648;
  let bestMemory = 0, bestTie = Infinity;
  let helpers;

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    extractActionFeatures(s, actor, action, ctx, featureScratch);
    const score = scoreFeatures(weights, featureScratch);
    const tie = fnv1a32(`${seed}:${turn}:${actor}:${action.key}`);
    let memory = 0;
    if (action.kind === "talk" && !ctx.recentSet.has(`talk:${action.target}:`)) {
      helpers ??= rememberedHelpers(s, actor);
      memory = helpers.get(action.target) ?? 0;
    }
    if (score > bestScore || (score === bestScore && (memory > bestMemory || (memory === bestMemory && tie < bestTie)))) {
      bestMemory = memory;
      bestScore = score;
      bestTie = tie;
      bestAction = action;
    }
  }
  if (onChoice) onChoice({ actor, turn, action: bestAction, score: bestScore, candidates: actions.length });
  return bestAction;
}

let activeHook = undefined;

export { registerDefaultPlanRanker };

export function getPlanRanker() {
  if (activeHook !== undefined) return activeHook;
  return defaultRankerSlot.factory ? defaultRankerSlot.factory() : null;
}

export function withPlanRanker(hook, fn) {
  const prev = activeHook;
  activeHook = hook || null;
  try {
    return fn();
  } finally {
    activeHook = prev;
  }
}

export function rankerFor(s, actor) {
  const hook = getPlanRanker();
  if (!hook || hook.shadow || hook.idleOnly || typeof hook.socialPrior === "function") return null;
  if (typeof hook === "function") return hook(s, actor);
  if (hook.filter && !hook.filter(s, actor)) return null;
  const w = hook.weights || null;
  if (!w) return null;
  if (w.format === FACTION_BUNDLE_FORMAT) {
    const key = actorBrainKey(s, actor);
    return w.factions?.[key] ?? w.default ?? null;
  }
  return w;
}

export function idleRankerFor(s, actor) {
  const hook = getPlanRanker();
  if (!hook || hook.shadow || !hook.idleOnly) return null;
  if (hook.filter && !hook.filter(s, actor)) return null;
  const w = hook.weights || null;
  if (!w) return null;
  if (w.format === FACTION_BUNDLE_FORMAT) {
    const key = actorBrainKey(s, actor);
    return w.factions?.[key] ?? w.default ?? null;
  }
  return w;
}

export function createIdleRankerHook(weights, overrides = {}) {
  return { weights, idleOnly: true, filter: (_s, id) => !humanAvatar(id), ...overrides };
}

export function createHybridRankerHook(weights, socialHook, overrides = {}) {
  const baseFilter = socialHook?.filter;
  return {
    ...(socialHook || {}),
    weights,
    idleOnly: true,
    filter: (s, id) => !humanAvatar(id) && (!baseFilter || baseFilter(s, id)),
    ...overrides,
  };
}

export function recordRankerTelemetry(entry) {
  if (activeHook?.onChoice) activeHook.onChoice(entry);
}
