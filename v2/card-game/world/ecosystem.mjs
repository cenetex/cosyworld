import forest from "../forest.json" with { type: "json" };
import { LEVEL_CAP, cappedRank, levelTier, maddened, rankOf, trackLevel } from "../level-tiers.mjs";
import { fateAvatars, humanAvatarIds } from "../human-cast.mjs";
import { anchored, crossings, entityActive, packDefinitions, packOf, packPeople, packPlaces, packThings, transports } from "../pack-registry.mjs";
import { lanesFrom, transportPlace } from "../pack-transport.mjs";
import { usedUp } from "../item-use.mjs";
import { guardAuthority, shieldRecord } from "../guard-shields.mjs";
import { arcanaLevel } from "./arcana-record.mjs";
import { itemPlace, rootHolder } from "./items.mjs";
import { DESIRE_ROLES, actorRoleKey, factionMemo, getDesireRanker, itemRoleKey, placeRoleKey, rankDesire } from "./desire-ranker.mjs";
import { filterOathCandidates, settleMythicOaths } from "./mythic-oaths.mjs";
import { settleMythicWrath } from "./mythic-wrath.mjs";
import { filterOdysseyCandidates, settleMythicOdyssey } from "./mythic-odyssey.mjs";
import { settleMythicLabyrinth, threadDesireForItem, tributeDesireForPlace } from "./mythic-labyrinth.mjs";
import { shapeLean } from "./story-shapes.mjs";

const DONE_LIMIT = 12;
const TREASURE_LIMIT = 512;
export const DESIRE_STALE_TURNS = 48;

const fnv1a = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
};

export const rankXpValue = (r) => (r * (r - 1)) / 2;

const packIdOfEntity = (id) =>
  packOf(id)?.id ?? places?.[id]?.packId ?? things?.[id]?.packId ?? packPeople[id]?.packId ?? "core";

let indexBuilt = false;
let places = null;
let things = null;
const placesByPack = new Map();
const actorsByPack = new Map();
const itemsByPack = new Map();
const neighbors2 = new Map();
const crossLinks = new Map();
const packHarbors = new Map();
const highBaseItems = [];
const highBaseActors = [];
const stateCache = new WeakMap();

const countKeys = (o) => {
  let n = 0;
  for (const k in o) if (Object.hasOwn(o, k)) n++;
  return n;
};
const sumValues = (o) => {
  let n = 0;
  for (const k in o) if (Object.hasOwn(o, k)) n += o[k];
  return n;
};
function getCache(s) {
  let c = stateCache.get(s);
  const eco = s?.ecosystem, hook = getDesireRanker();
  const stamp = [s?.turn ?? 0, s?.eventSeq ?? 0, countKeys(eco?.itemDone), countKeys(eco?.placeDone), countKeys(eco?.itemDesire), countKeys(eco?.placeDesire), sumValues(eco?.itemLevel), sumValues(eco?.placeLevel)];
  if (!c || c.hook !== hook || c.eco !== eco || c.stamp.some((v, i) => String(v) !== String(stamp[i]))) {
    c = { stamp, hook, eco, item: new Map(), place: new Map() };
    stateCache.set(s, c);
  }
  return c;
}

function ensureIndex() {
  if (indexBuilt) return;
  indexBuilt = true;
  places = { ...forest.places, ...packPlaces };
  things = { ...packThings, ...forest.things };
  const adj = new Map();
  const linkAdj = (a, b) => {
    if (!places[a] || !places[b] || a === b || transportPlace(a) || transportPlace(b)) return;
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a).add(b);
    adj.get(b).add(a);
  };
  const linkCross = (a, b, harbor = false) => {
    if (!places[a] || !places[b] || a === b || transportPlace(a) || transportPlace(b)) return;
    const pa = packIdOfEntity(a), pb = packIdOfEntity(b);
    if (pa === pb) return;
    if (!crossLinks.has(a)) crossLinks.set(a, new Set());
    if (!crossLinks.has(b)) crossLinks.set(b, new Set());
    crossLinks.get(a).add(b);
    crossLinks.get(b).add(a);
    if (harbor) {
      if (!packHarbors.has(pa)) packHarbors.set(pa, new Set());
      if (!packHarbors.has(pb)) packHarbors.set(pb, new Set());
      packHarbors.get(pa).add(b);
      packHarbors.get(pb).add(a);
    }
  };
  for (const [id, def] of Object.entries(places).sort(([a], [b]) => a.localeCompare(b))) {
    const p = packIdOfEntity(id);
    if (!placesByPack.has(p)) placesByPack.set(p, []);
    placesByPack.get(p).push(id);
    const exits = Array.isArray(def.exits) ? def.exits : [];
    if (!adj.has(id)) adj.set(id, new Set());
    for (const ex of exits) {
      if (!places[ex]) continue;
      adj.get(id).add(ex);
      if (!adj.has(ex)) adj.set(ex, new Set());
      adj.get(ex).add(id);
    }
  }
  for (const pack of packDefinitions) {
    for (const r of pack.routes || []) {
      linkAdj(r.from, r.to);
      linkCross(r.from, r.to);
    }
  }
  for (const c of crossings) {
    if (c.transport) continue;
    linkAdj(c.from, c.to);
    linkCross(c.from, c.to);
  }
  for (const t of Object.values(transports)) {
    for (const dock of t.docks || []) {
      for (const to of lanesFrom(t, dock)) linkCross(dock, to, true);
    }
  }
  for (const [k, v] of crossLinks) crossLinks.set(k, [...v].sort());
  for (const [k, v] of packHarbors) packHarbors.set(k, [...v].sort());
  for (const id of Object.keys(places)) {
    const hop1 = adj.get(id) ?? new Set();
    const near = new Set(hop1);
    for (const mid of hop1) {
      for (const far of adj.get(mid) ?? []) {
        if (far !== id) near.add(far);
      }
    }
    neighbors2.set(id, [...near].sort());
  }
  for (const [id, def] of Object.entries(things).sort(([a], [b]) => a.localeCompare(b))) {
    if (def.locked || def.sealed || def.fixed) continue;
    const p = packIdOfEntity(id);
    if (!itemsByPack.has(p)) itemsByPack.set(p, []);
    itemsByPack.get(p).push(id);
    if ((def.startLevel || 1) >= 6) highBaseItems.push(id);
  }
  for (const [id, def] of Object.entries(packPeople).sort(([a], [b]) => a.localeCompare(b))) {
    const p = def.packId ?? "core";
    if (!actorsByPack.has(p)) actorsByPack.set(p, []);
    actorsByPack.get(p).push(id);
    if ((def.startLevel || 1) >= 6) highBaseActors.push(id);
  }
}

export const isKnownThing = (id) => (ensureIndex(), Object.hasOwn(things, id));
export const isKnownPlace = (id) => (ensureIndex(), Object.hasOwn(places, id));

export function itemLevelOf(s, id) {
  ensureIndex();
  const base = things[id]?.startLevel || 1;
  const raised = s?.ecosystem?.itemLevel?.[id] || 0;
  const gemLevel = Number.isInteger(s?.items?.[id]?.level) ? s.items[id].level : 0;
  return Math.min(LEVEL_CAP, Math.max(base, raised, gemLevel));
}

export function placeLevelOf(s, id) {
  ensureIndex();
  const base = places[id]?.startLevel || 1;
  const met = s?.placeMet && Object.hasOwn(s.placeMet, id) ? 1 + s.placeMet[id].length : 1;
  const raised = s?.ecosystem?.placeLevel?.[id] || 0;
  return Math.min(LEVEL_CAP, Math.max(base, met, raised));
}

export function actorEffectiveLevel(s, id) {
  const a = s?.actors?.[id];
  if (!a) return 1;
  if (humanAvatarIds.includes(id)) return arcanaLevel(s, id);
  return trackLevel(a.level ?? cappedRank(a.xp));
}

export function entityLevelOf(s, id) {
  if (!id) return 1;
  ensureIndex();
  if (s?.actors && Object.hasOwn(s.actors, id)) return actorEffectiveLevel(s, id);
  if (Object.hasOwn(things, id)) return itemLevelOf(s, id);
  if (Object.hasOwn(places, id)) return placeLevelOf(s, id);
  return 1;
}

export const entityTierOf = (s, id) => levelTier(entityLevelOf(s, id)).rank;

export function tierLevelGain(actorTier, targetTier) {
  if (targetTier < actorTier) return 0;
  if (targetTier === actorTier) return 1;
  return 2;
}

const FATE_IDS = new Set(fateAvatars.map((f) => f.id));

export function grantTieredLevels(s, id, targetTier, bonus = 0) {
  if (!id || humanAvatarIds.includes(id) || FATE_IDS.has(id)) return 0;
  const a = s?.actors?.[id];
  if (!a || a.fate || maddened(a)) return 0;
  const curLevel = Math.max(actorEffectiveLevel(s, id), trackLevel(cappedRank(a.xp)));
  const actorTier = levelTier(curLevel).rank;
  const gain = tierLevelGain(actorTier, targetTier);
  if (gain <= 0) return 0;
  const nextLevel = Math.min(LEVEL_CAP, curLevel + gain + bonus);
  if (nextLevel <= curLevel) return 0;
  a.level ??= cappedRank(a.xp || 0);
  a.xp = Math.max(a.xp || 0, rankXpValue(rankOf(nextLevel)));
  return nextLevel - curLevel;
}

export function questTierOf(s, want, owner = null) {
  if (!want) return 0;
  ensureIndex();
  let best = 0;
  const check = (id) => {
    if (!id) return;
    const t = entityTierOf(s, id);
    if (t > best) best = t;
  };
  check(want.target);
  if (want.step) {
    check(want.step.to);
    check(want.step.at);
    if (Array.isArray(want.step.items)) {
      for (const item of want.step.items) check(item);
    }
  }
  if (owner && owner !== want.target && (places[owner] || s?.actors?.[owner] || things[owner])) {
    check(owner);
  }
  return best;
}

function ensureEco(s) {
  return (s.ecosystem ??= {});
}

function recordTreasure(s, key, finder) {
  const eco = ensureEco(s);
  const list = (eco.treasures ??= []);
  if (list.includes(key) || list.length >= TREASURE_LIMIT) return false;
  list.push(key);
  if (finder && s.actors?.[finder]) {
    const finders = (eco.finders ??= {});
    finders[key] = finder;
  }
  return true;
}

function pickWeightedCandidate(s, candidates, actorTier, seedKey) {
  if (!candidates.length) return null;
  const atTier = candidates.filter((c) => c.tier >= actorTier);
  const pool = atTier.length ? atTier : candidates;
  const treasures = s?.ecosystem?.treasures ?? [];
  let total = 0;
  const weights = new Array(pool.length);
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i];
    const gap = Math.max(0, c.tier - actorTier);
    let w = gap === 0 ? 4 : gap === 1 ? 3 : 2;
    if (c.local) w *= 6;
    if (c.novel) w *= 2;
    if (!treasures.includes(`${c.tkey}:${c.target}`)) w *= 2;
    if (c.nearTierUp) w *= 2;
    weights[i] = w;
    total += w;
  }
  let pick = fnv1a(seedKey) % total;
  for (let i = 0; i < pool.length; i++) {
    pick -= weights[i];
    if (pick < 0) return pool[i];
  }
  return pool[0];
}

export function raiseItemLevel(s, iid, gain, actor = null) {
  if (!iid || gain <= 0 || !s?.items?.[iid]) return 0;
  ensureIndex();
  const curLv = itemLevelOf(s, iid);
  const curTier = levelTier(curLv).rank;
  const nextLv = Math.min(LEVEL_CAP, curLv + gain);
  if (nextLv <= curLv) return 0;
  const eco = ensureEco(s);
  (eco.itemLevel ??= {})[iid] = nextLv;
  const item = s.items[iid];
  if (item && Array.isArray(item.history)) {
    item.history = [
      ...item.history,
      `Turn ${s.turn}: Reached level ${nextLv} (${levelTier(nextLv).label}).`,
    ].slice(-DONE_LIMIT);
  }
  if (levelTier(nextLv).rank >= 2 && curTier < 2) {
    recordTreasure(s, `raised:item:${iid}`, actor);
  }
  return nextLv - curLv;
}

export function isPortableActiveItem(s, id) {
  ensureIndex();
  const def = things[id];
  if (!def || def.locked || def.sealed || def.fixed) return false;
  if (!s?.items?.[id]) return false;
  if (usedUp(s, id) || !entityActive(s, id)) return false;
  return true;
}

const isStaleDesire = (s, l) =>
  Boolean(l) && typeof l.since === "number" && (s?.turn ?? 0) - l.since >= DESIRE_STALE_TURNS;
function readLatched(s, map, id, done, role, okTarget) {
  const l = map?.[id];
  if (!l || isStaleDesire(s, l)) return null;
  return !done.includes(l.target) && (!l.role || l.role === role) && okTarget(l)
    ? { kind: l.kind, target: l.target, tier: entityTierOf(s, l.target) } : null;
}
const activeAssistSource = (s, kind, id) =>
  humanAvatarIds.some((h) => {
    const a = s.actors?.[h]?.levelQuest?.assist;
    return a && a.kind === kind && a.source === id;
  });
export function pinAssistDesire(s, assist) {
  if (!assist?.want?.step) return;
  const { kind, source, want } = assist;
  if (kind === "item" && want.step.verb === "bring")
    latchDesire(s, "itemDesire", source, { kind: "visit", target: want.step.at }, itemRoleKey(s, source), true);
  else if (kind === "item" && want.step.verb === "give")
    latchDesire(s, "itemDesire", source, { kind: "holder", target: want.step.to }, itemRoleKey(s, source), true);
  else if (kind === "place" && want.step.verb === "lay" && want.step.items?.length === 1)
    latchDesire(s, "placeDesire", source, { kind: "item", target: want.step.items[0] }, placeRoleKey(s, source), true);
}
function latchDesire(s, field, id, desire, role, clear = false) {
  const eco = ensureEco(s);
  if (clear && eco[field]) delete eco[field][id];
  if (clear) stateCache.delete(s);
  const cur = eco[field]?.[id], turn = s.turn ?? 0;
  if (desire && !desire.classic && (clear || !cur || cur.role !== role || isStaleDesire(s, cur) || cur.target !== desire.target)) {
    (eco[field] ??= {})[id] = { kind: desire.kind, target: desire.target, role, since: turn };
    stateCache.delete(s);
  }
}
function crossHubsFor(s, placeId, pack) {
  const hubs = new Set();
  for (const pid of crossLinks.get(placeId) ?? []) {
    if (!transportPlace(pid) && entityActive(s, pid)) hubs.add(pid);
  }
  for (const pid of packHarbors.get(placeId ? packIdOfEntity(placeId) : pack) ?? []) {
    if (!transportPlace(pid) && entityActive(s, pid)) hubs.add(pid);
  }
  return hubs;
}

export function itemDesireOf(s, id) {
  if (!isPortableActiveItem(s, id)) return null;
  if (shieldRecord(id)) return null;
  ensureIndex();
  // Levelable gems rise only by fusing fragments, never via passive ecosystem travel.
  if (things[id]?.gem) return null;
  const thread = threadDesireForItem(s, id);
  if (thread) return thread;
  const cache = getCache(s);
  if (cache.item.has(id)) return cache.item.get(id);
  const lv = itemLevelOf(s, id);
  const tier = levelTier(lv).rank;
  const done = s.ecosystem?.itemDone?.[id] ?? [];
  const hook = getDesireRanker();
  const rawLatched = s.ecosystem?.itemDesire?.[id];
  const expiredTarget = hook && isStaleDesire(s, rawLatched) ? rawLatched.target : null;
  const latched = hook && readLatched(s, s.ecosystem?.itemDesire, id, done, itemRoleKey(s, id), (l) =>
    l.kind === "visit" ? places[l.target] && !transportPlace(l.target) && entityActive(s, l.target) : l.kind === "holder" && s.actors?.[l.target] && !s.actors[l.target].fate && entityActive(s, l.target));
  if (latched) { cache.item.set(id, latched); return latched; }
  const startHolder = things[id]?.holder ?? null;
  const originPlace =
    places[startHolder]
      ? startHolder
      : packPeople[startHolder]?.place ?? forest.people[startHolder]?.place ?? itemPlace(s, id);
  const pack = packIdOfEntity(id);
  const candidates = [];
  const seenTargets = new Set();

  const addPlace = (pid, local = false) => {
    if (seenTargets.has(`p:${pid}`) || done.includes(pid)) return;
    if (done.length === 0 && pid === originPlace) return;
    if (!places[pid] || transportPlace(pid) || !entityActive(s, pid)) return;
    seenTargets.add(`p:${pid}`);
    const plv = placeLevelOf(s, pid);
    candidates.push({
      kind: "visit",
      tkey: "place",
      target: pid,
      tier: levelTier(plv).rank,
      local,
      novel: true,
      nearTierUp: plv === 5 || plv === 10 || plv === 14 || plv === 18,
    });
  };
  const addActor = (aid, local = false) => {
    if (seenTargets.has(`a:${aid}`) || done.includes(aid)) return;
    if (done.length === 0 && aid === startHolder) return;
    if (aid.startsWith("fate-")) return;
    const a = s.actors?.[aid];
    if (!a || a.fate || !entityActive(s, aid)) return;
    seenTargets.add(`a:${aid}`);
    const alv = actorEffectiveLevel(s, aid);
    candidates.push({
      kind: "holder",
      tkey: "actor",
      target: aid,
      tier: levelTier(alv).rank,
      local,
      novel: true,
      nearTierUp: alv === 5 || alv === 10 || alv === 14 || alv === 18,
    });
  };

  if (originPlace && neighbors2.has(originPlace)) {
    const nearPlaces = neighbors2.get(originPlace);
    const nearSet = new Set([originPlace, ...nearPlaces]);
    for (const pid of nearPlaces) addPlace(pid, true);
    for (const aid of Object.keys(s.actors)) {
      const startAt = packPeople[aid]?.place ?? forest.people[aid]?.place ?? null;
      if (nearSet.has(startAt)) addActor(aid, true);
    }
  }
  const crossHubs = crossHubsFor(s, originPlace, pack);
  if (crossHubs.size) {
    for (const pid of crossHubs) addPlace(pid, false);
    for (const [aid, a] of Object.entries(s.actors)) {
      if (crossHubs.has(a.place) && !anchored(aid, s)) addActor(aid, false);
    }
  }
  if (!candidates.some((c) => c.tier >= tier) || tier >= 1) {
    for (const pid of placesByPack.get(pack) ?? []) addPlace(pid, false);
    for (const aid of actorsByPack.get(pack) ?? []) addActor(aid, false);
    if (tier >= 1 && !candidates.some((c) => c.tier >= tier)) {
      for (const aid of highBaseActors) addActor(aid, false);
      for (const [pid, plv] of Object.entries(s.ecosystem?.placeLevel ?? {})) {
        if (levelTier(plv).rank >= tier) addPlace(pid, false);
      }
    }
  }

  const seed = s.run?.seed ?? 0;
  const filtered = expiredTarget && candidates.some((c) => c.target !== expiredTarget)
    ? candidates.filter((c) => c.target !== expiredTarget) : candidates;
  const atTier = filtered.filter((c) => c.tier >= tier);
  const chosen = (hook && rankDesire(s, "item", id, atTier.length ? atTier : filtered, hook)) ||
    pickWeightedCandidate(s, filtered, tier, `${seed}:item:${id}:${lv}:${done.length}`);
  const result = chosen ? { kind: chosen.kind, target: chosen.target, tier: chosen.tier } : null;
  cache.item.set(id, result);
  return result;
}

export function placeDesireOf(s, id) {
  ensureIndex();
  if (!places[id] || !entityActive(s, id) || transportPlace(id)) return null;
  const tribute = tributeDesireForPlace(s, id);
  if (tribute) return tribute;
  if (s.placeCard?.[id] && s.items?.[s.placeCard[id]]) {
    return {
      kind: "item",
      target: s.placeCard[id],
      tier: entityTierOf(s, s.placeCard[id]),
      classic: true,
    };
  }
  const cache = getCache(s);
  if (cache.place.has(id)) return cache.place.get(id);
  const lv = placeLevelOf(s, id);
  const tier = levelTier(lv).rank;
  const done = s.ecosystem?.placeDone?.[id] ?? [];
  const hook = getDesireRanker();
  const rawLatched = s.ecosystem?.placeDesire?.[id];
  const expiredTarget = hook && isStaleDesire(s, rawLatched) ? rawLatched.target : null;
  const latched = hook && readLatched(s, s.ecosystem?.placeDesire, id, done, placeRoleKey(s, id), (l) =>
    l.kind === "item" ? isPortableActiveItem(s, l.target) && !shieldRecord(l.target) : l.kind === "visitor" && s.actors?.[l.target] && !s.actors[l.target].fate && entityActive(s, l.target));
  if (latched) { cache.place.set(id, latched); return latched; }
  const pack = packIdOfEntity(id);
  const candidates = [];
  const seenTargets = new Set();

  const addItem = (iid, local = false) => {
    if (seenTargets.has(`i:${iid}`) || done.includes(iid)) return;
    if (!isPortableActiveItem(s, iid)) return;
    if (shieldRecord(iid)) return;
    if (done.length === 0 && things[iid]?.holder === id) return;
    seenTargets.add(`i:${iid}`);
    const ilv = itemLevelOf(s, iid);
    candidates.push({
      kind: "item",
      tkey: "item",
      target: iid,
      tier: levelTier(ilv).rank,
      local,
      novel: true,
      nearTierUp: ilv === 5 || ilv === 10 || ilv === 14 || ilv === 18,
    });
  };
  const addVisitor = (aid, local = false) => {
    if (seenTargets.has(`a:${aid}`) || done.includes(aid)) return;
    if (aid.startsWith("fate-")) return;
    const a = s.actors?.[aid];
    if (!a || a.fate || !entityActive(s, aid)) return;
    const startAt = packPeople[aid]?.place ?? forest.people[aid]?.place ?? null;
    if (done.length === 0 && startAt === id) return;
    if ((packPeople[aid]?.home ?? forest.people[aid]?.home) === id) return;
    if (forest.people[aid]?.anchored === true) return;
    seenTargets.add(`a:${aid}`);
    const alv = actorEffectiveLevel(s, aid);
    candidates.push({
      kind: "visitor",
      tkey: "actor",
      target: aid,
      tier: levelTier(alv).rank,
      local,
      novel: true,
      nearTierUp: alv === 5 || alv === 10 || alv === 14 || alv === 18,
    });
  };

  if (neighbors2.has(id)) {
    const nearSet = new Set(neighbors2.get(id));
    for (const aid of Object.keys(s.actors)) {
      const startAt = packPeople[aid]?.place ?? forest.people[aid]?.place ?? null;
      if (nearSet.has(startAt)) addVisitor(aid, true);
    }
    for (const iid of itemsByPack.get(pack) ?? []) {
      const h = things[iid]?.holder;
      const startAt = places[h] ? h : packPeople[h]?.place ?? forest.people[h]?.place ?? null;
      if (nearSet.has(startAt)) addItem(iid, true);
    }
  }
  const crossHubs = crossHubsFor(s, id, pack);
  if (crossHubs.size) {
    for (const [aid, a] of Object.entries(s.actors)) {
      if (crossHubs.has(a.place) && !anchored(aid, s)) addVisitor(aid, false);
    }
    for (const iid of Object.keys(s.items)) {
      if (crossHubs.has(itemPlace(s, iid))) addItem(iid, false);
    }
  }
  if (!candidates.some((c) => c.tier >= tier) || tier >= 1) {
    for (const iid of itemsByPack.get(pack) ?? []) addItem(iid, false);
    for (const aid of actorsByPack.get(pack) ?? []) addVisitor(aid, false);
    if (tier >= 1 && !candidates.some((c) => c.tier >= tier)) {
      for (const iid of highBaseItems) addItem(iid, false);
      for (const aid of highBaseActors) addVisitor(aid, false);
      for (const [iid, ilv] of Object.entries(s.ecosystem?.itemLevel ?? {})) {
        if (levelTier(ilv).rank >= tier) addItem(iid, false);
      }
    }
  }

  const seed = s.run?.seed ?? 0;
  const filtered = expiredTarget && candidates.some((c) => c.target !== expiredTarget)
    ? candidates.filter((c) => c.target !== expiredTarget) : candidates;
  const atTier = filtered.filter((c) => c.tier >= tier);
  const chosen = (hook && rankDesire(s, "place", id, atTier.length ? atTier : filtered, hook)) ||
    pickWeightedCandidate(s, filtered, tier, `${seed}:place:${id}:${lv}:${done.length}`);
  const result = chosen ? { kind: chosen.kind, target: chosen.target, tier: chosen.tier } : null;
  cache.place.set(id, result);
  return result;
}

export function pickWeightedWant(s, actor, pool, roll) {
  if (!pool.length) return null;
  const a = s.actors?.[actor];
  const actorTier = entityTierOf(s, actor);
  const visited = new Set(a?.visited ?? []);
  const talked = new Set(a?.talked ?? []);
  const treasures = new Set(s.ecosystem?.treasures ?? []);

  const parsed = pool.map((entry) => {
    const idx = entry.indexOf(":");
    const kind = entry.slice(0, idx);
    const target = entry.slice(idx + 1);
    const lv = entityLevelOf(s, target);
    const tier = levelTier(lv).rank;
    const selfNovel =
      (kind === "place" && !visited.has(target)) ||
      (kind === "person" && !talked.has(target)) ||
      (kind === "item" && rootHolder(s, target) !== actor);
    const worldNovel = !treasures.has(`${kind === "person" ? "actor" : kind}:${target}`);
    const nearTierUp = lv === 5 || lv === 10 || lv === 14 || lv === 18;
    return { entry, kind, target, lv, tier, selfNovel, worldNovel, nearTierUp };
  });

  const atTier = parsed.filter((c) => c.tier >= actorTier);
  const poolTier = atTier.length ? atTier : parsed;
  const nonOwnGuard = poolTier.filter((c) =>
    !(c.kind === "person" && s.actors?.[c.target]?.guarding && guardAuthority(s, c.target) === actor));
  const baseActive = nonOwnGuard.length ? nonOwnGuard : poolTier;
  const oathActive = s.mythic?.oaths ? filterOathCandidates(s, actor, baseActive) : baseActive;
  const active = s.mythic?.odyssey && oathActive === baseActive ? filterOdysseyCandidates(s, actor, baseActive) : oathActive;
  const hook = getDesireRanker();
  if (hook) { const chosen = rankDesire(s, "avatar", actor, active, hook, roll); if (chosen) return chosen.entry; }

  let total = 0;
  const weights = new Array(active.length), leanOf = shapeLean(s, actor, actorTier);
  for (let i = 0; i < active.length; i++) {
    const c = active[i];
    let w = 1 << Math.min(5, c.tier);
    if (c.selfNovel) w *= 4;
    if (c.worldNovel) w *= 2;
    if (!atTier.length && c.nearTierUp) w *= 3;
    if (c.kind === "item" && packThings[c.target]?.startLevel >= 6) w *= 2;
    if (leanOf?.(c) > 0) w *= 2;
    weights[i] = w;
    total += w;
  }

  let pick = (roll >>> 0) % total;
  for (let i = 0; i < active.length; i++) {
    pick -= weights[i];
    if (pick < 0) return active[i].entry;
  }
  return active[0].entry;
}

export function settleEcosystem(s, action, from) {
  settleMythicOdyssey(s, action);
  if (!action || action.kind === "wait") { settleMythicLabyrinth(s, action, from); return; }
  ensureIndex();
  const actor = action.actor;
  const a = s.actors?.[actor];
  if (!a || a.fate) { settleMythicLabyrinth(s, action, from); return; }
  const here = a.place;

  if (action.item && s.items?.[action.item]) {
    if (entityTierOf(s, action.item) >= 2) {
      recordTreasure(s, `item:${action.item}`, actor);
    }
  }
  if (action.kind === "talk" && action.target && s.actors?.[action.target]) {
    if (entityTierOf(s, action.target) >= 2) {
      recordTreasure(s, `actor:${action.target}`, actor);
    }
  }
  if (here && here !== from) {
    const isIsland = Array.isArray(places[here]?.exits) && places[here].exits.length === 0;
    if (isIsland || entityTierOf(s, here) >= 2) {
      recordTreasure(s, `place:${here}`, actor);
    }
  }

  const hook = getDesireRanker();
  if (here && places[here]) {
    const pDesire = placeDesireOf(s, here);
    if (pDesire && !pDesire.classic) {
      const metVisitor = pDesire.kind === "visitor" && pDesire.target === actor && here !== from;
      const metItem =
        pDesire.kind === "item" &&
        action.kind === "drop" &&
        action.item === pDesire.target &&
        s.items[pDesire.target]?.holder === here;
      if (metVisitor || metItem) {
        const curLv = placeLevelOf(s, here);
        const curTier = levelTier(curLv).rank;
        const targetTier = entityTierOf(s, pDesire.target);
        const gain = tierLevelGain(curTier, targetTier);
        const eco = ensureEco(s);
        const done = (eco.placeDone ??= {});
        done[here] = [...(done[here] ?? []), pDesire.target].slice(-DONE_LIMIT);
        if (gain > 0) {
          const nextLv = Math.min(LEVEL_CAP, curLv + gain);
          (eco.placeLevel ??= {})[here] = nextLv;
          if (levelTier(nextLv).rank >= 2 && curTier < 2) {
            recordTreasure(s, `raised:place:${here}`, actor);
          }
        }
        if (metItem) grantTieredLevels(s, actor, Math.max(curTier, targetTier));
        latchDesire(s, "placeDesire", here, null, null, true);
        if (hook) latchDesire(s, "placeDesire", here, placeDesireOf(s, here), placeRoleKey(s, here));
      } else if (hook) latchDesire(s, "placeDesire", here, pDesire, placeRoleKey(s, here));
    }
  }
  if (hook) {
    const pMap = s.ecosystem?.placeDesire;
    let fm = factionMemo(s);
    const refreshPlace = (pid) => {
      stateCache.delete(s);
      const role = placeRoleKey(s, pid);
      latchDesire(s, "placeDesire", pid, placeDesireOf(s, pid), role, true);
      fm = factionMemo(s);
    };
    if (from && from !== here && places[from] && pMap?.[from] && !activeAssistSource(s, "place", from)) {
      const cur = pMap[from];
      if (cur.role !== placeRoleKey(s, from, fm) || isStaleDesire(s, cur)) refreshPlace(from);
    }
    for (const [pid, entry] of Object.entries(pMap ?? {})) {
      if (!places[pid] || !entry || activeAssistSource(s, "place", pid)) continue;
      if ((entry.role && entry.role !== placeRoleKey(s, pid, fm)) || isStaleDesire(s, entry)) refreshPlace(pid);
    }
  }

  const checkItems = new Set();
  if (action.item && s.items?.[action.item]) checkItems.add(action.item);
  if (action.receive && s.items?.[action.receive]) checkItems.add(action.receive);
  if (here !== from) {
    for (const [iid, item] of Object.entries(s.items)) {
      if (item.holder === actor) checkItems.add(iid);
    }
  }
  const beforeHolders = s.mythic?.oaths ? {} : null;
  for (const iid of checkItems) {
    const holder = rootHolder(s, iid);
    const lastActor = s.actors?.[holder] ? holder : action.kind === "drop" && action.item === iid ? actor : null;
    if (beforeHolders) beforeHolders[iid] = s.ecosystem?.itemLastHolder?.[iid] ?? null;
    if ((hook || beforeHolders) && Object.hasOwn(things, iid) && lastActor) {
      const eco = ensureEco(s), prev = eco.itemLastHolder?.[iid];
      if (prev !== lastActor) {
        const prevRole = eco.itemDesire?.[iid]?.role ?? (prev && s.actors?.[prev] ? actorRoleKey(s, prev) : null);
        (eco.itemLastHolder ??= {})[iid] = lastActor;
        if (hook && prevRole && prevRole !== itemRoleKey(s, iid) && !activeAssistSource(s, "item", iid))
          latchDesire(s, "itemDesire", iid, null, null, true);
      }
    }
    const iDesire = itemDesireOf(s, iid);
    if (!iDesire) continue;
    const metVisit = iDesire.kind === "visit" && itemPlace(s, iid) === iDesire.target;
    const metHolder = iDesire.kind === "holder" && rootHolder(s, iid) === iDesire.target;
    if (!metVisit && !metHolder) { if (hook) latchDesire(s, "itemDesire", iid, iDesire, itemRoleKey(s, iid)); continue; }
    const curLv = itemLevelOf(s, iid);
    const curTier = levelTier(curLv).rank;
    const targetTier = entityTierOf(s, iDesire.target);
    const gain = tierLevelGain(curTier, targetTier);
    const eco = ensureEco(s);
    const done = (eco.itemDone ??= {});
    done[iid] = [...(done[iid] ?? []), iDesire.target].slice(-DONE_LIMIT);
    if (gain > 0) {
      const nextLv = Math.min(LEVEL_CAP, curLv + gain);
      (eco.itemLevel ??= {})[iid] = nextLv;
      const item = s.items[iid];
      if (item && Array.isArray(item.history)) {
        item.history = [
          ...item.history,
          `Turn ${s.turn}: Reached level ${nextLv} (${levelTier(nextLv).label}).`,
        ].slice(-DONE_LIMIT);
      }
      if (levelTier(nextLv).rank >= 2 && curTier < 2) {
        recordTreasure(s, `raised:item:${iid}`, actor);
      }
    }
    if (metHolder && action.kind === "give") grantTieredLevels(s, actor, curTier);
    latchDesire(s, "itemDesire", iid, null, null, true);
    if (hook) latchDesire(s, "itemDesire", iid, itemDesireOf(s, iid), itemRoleKey(s, iid));
  }
  if (beforeHolders) settleMythicOaths(s, action, beforeHolders);
  settleMythicWrath(s, action);
  settleMythicLabyrinth(s, action, from);
}

const validLevelMap = (map, validKey) =>
  map === undefined ||
  (map &&
    typeof map === "object" &&
    !Array.isArray(map) &&
    Object.entries(map).every(
      ([k, v]) => validKey(k) && Number.isInteger(v) && v >= 1 && v <= LEVEL_CAP,
    ));

const validDoneMap = (map, validKey) =>
  map === undefined ||
  (map &&
    typeof map === "object" &&
    !Array.isArray(map) &&
    Object.entries(map).every(
      ([k, v]) =>
        validKey(k) &&
        Array.isArray(v) &&
        v.length <= DONE_LIMIT &&
        v.every((x) => typeof x === "string"),
    ));

export function migrateEcosystem(s) {
  const eco = s?.ecosystem;
  if (!eco || typeof eco !== "object" || Array.isArray(eco)) return;
  for (const field of ["itemDesire", "placeDesire"]) {
    const map = eco[field];
    if (!map || typeof map !== "object" || Array.isArray(map)) continue;
    for (const entry of Object.values(map)) {
      if (entry && typeof entry === "object" && entry.role === "uncrowned")
        entry.role = "crownless";
    }
  }
}

export function validEcosystem(s) {
  const eco = s?.ecosystem;
  if (eco === undefined) return true;
  ensureIndex();
  if (!eco || typeof eco !== "object" || Array.isArray(eco)) return false;
  const keys = Object.keys(eco);
  const allowed = new Set([
    "itemLevel",
    "placeLevel",
    "itemDone",
    "placeDone",
    "treasures",
    "finders",
    "itemLastHolder",
    "itemDesire",
    "placeDesire",
  ]);
  if (keys.some((k) => !allowed.has(k))) return false;
  if (!validLevelMap(eco.itemLevel, (k) => Object.hasOwn(things, k))) return false;
  if (!validLevelMap(eco.placeLevel, (k) => Object.hasOwn(places, k))) return false;
  if (!validDoneMap(eco.itemDone, (k) => Object.hasOwn(things, k))) return false;
  if (!validDoneMap(eco.placeDone, (k) => Object.hasOwn(places, k))) return false;
  const validDesire = (map, okK, okE) => map === undefined || (map && typeof map === "object" && !Array.isArray(map) &&
    Object.entries(map).every(([k, v]) => okK(k) && v && typeof v === "object" && !Array.isArray(v) &&
      Object.keys(v).every((x) => x === "kind" || x === "target" || x === "role" || x === "since") &&
      (v.role === undefined || DESIRE_ROLES.includes(v.role)) &&
      (v.since === undefined || (Number.isInteger(v.since) && v.since >= 0 && v.since <= (s.turn ?? 0))) &&
      okE(v.kind, v.target)));
  if (eco.itemLastHolder !== undefined && (!eco.itemLastHolder || typeof eco.itemLastHolder !== "object" || Array.isArray(eco.itemLastHolder) ||
      Object.entries(eco.itemLastHolder).some(([k, v]) => !Object.hasOwn(things, k) || typeof v !== "string" || !Object.hasOwn(s.actors, v)))) return false;
  if (!validDesire(eco.itemDesire, (k) => Object.hasOwn(things, k), (kind, t) => (kind === "visit" && Object.hasOwn(places, t)) || (kind === "holder" && Object.hasOwn(s.actors, t)))) return false;
  if (!validDesire(eco.placeDesire, (k) => Object.hasOwn(places, k), (kind, t) => (kind === "item" && Object.hasOwn(things, t)) || (kind === "visitor" && Object.hasOwn(s.actors, t)))) return false;
  if (
    eco.treasures !== undefined &&
    (!Array.isArray(eco.treasures) ||
      eco.treasures.length > TREASURE_LIMIT ||
      new Set(eco.treasures).size !== eco.treasures.length ||
      eco.treasures.some((x) => typeof x !== "string"))
  )
    return false;
  if (
    eco.finders !== undefined &&
    (!eco.finders ||
      typeof eco.finders !== "object" ||
      Array.isArray(eco.finders) ||
      Object.entries(eco.finders).some(
        ([k, v]) =>
          typeof k !== "string" ||
          typeof v !== "string" ||
          !Object.hasOwn(s.actors, v),
      ))
  )
    return false;
  return true;
}
