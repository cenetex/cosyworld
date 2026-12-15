import forest from "../forest.json" with { type: "json" };
import { factions, membersOf, siteHolder } from "../faction.mjs";
import { packPeople, packPlaces, packThings } from "../pack-registry.mjs";
import { rootHolder } from "./items.mjs";

export const MAX_OATH_GRIEVANCES = 32;
const MAX_CONTESTED = 64, MAX_ALLIES = 32;
const OATH_VERBS = new Set(["take", "steal", "give", "trade", "threaten", "ask", "attack", "accompany", "move"]);

const ensureOaths = (s) => ((s.mythic ??= {}).oaths ??= {});
const nonEmpty = (v) => typeof v === "string" && v.length > 0 && v.length <= 120;
const thingHolder = (id) => packThings[id]?.holder ?? forest.things[id]?.holder ?? null;
const labelOf = (id) =>
  packThings[id]?.name ?? forest.things[id]?.name ?? packPeople[id]?.name ?? forest.people[id]?.name ?? packPlaces[id]?.name ?? forest.places[id]?.name ?? id;

const actorFactionId = (s, actorId) =>
  actorId && s?.actors?.[actorId] ? factions().find((f) => membersOf(s, f).includes(actorId))?.id ?? null : null;

const placeFactionId = (s, placeId) => {
  if (!placeId) return null;
  const list = factions();
  const direct = list.find(
    (f) =>
      siteHolder(s, placeId) === f.guard || s?.actors?.[f.guard]?.place === placeId ||
      f.shieldHome === placeId || f.posts?.some((p) => p.from === placeId || p.to === placeId),
  );
  if (direct) return direct.id;
  let best = null, bestN = 0;
  for (const f of list) {
    let n = 0;
    for (const m of membersOf(s, f)) {
      const a = s?.actors?.[m];
      if (a && !a.fate && a.place === placeId) n++;
    }
    if (n > bestN) { bestN = n; best = f.id; }
  }
  return best;
};

const holderFactionId = (s, h) => (!h ? null : s?.actors?.[h] ? actorFactionId(s, h) : placeFactionId(s, h));

export const isContestedTarget = (s, id) => Boolean(id && s?.mythic?.oaths?.contested?.includes(id));

export function registerContested(s, id) {
  const o = ensureOaths(s), list = (o.contested ??= []);
  if (nonEmpty(id) && !list.includes(id) && list.length < MAX_CONTESTED) list.push(id);
  if (s?.items?.[id]) {
    const h = rootHolder(s, id);
    if (s.actors?.[h]) ((s.ecosystem ??= {}).itemLastHolder ??= {})[id] = h;
  }
  return o;
}

export function swearCoalition(s, factionA, factionB) {
  const col = (ensureOaths(s).coalitions ??= {});
  if (!nonEmpty(factionA) || !nonEmpty(factionB) || factionA === factionB) return col;
  for (const [a, b] of [[factionA, factionB], [factionB, factionA]]) {
    const list = (col[a] ??= []);
    if (!list.includes(b) && list.length < MAX_ALLIES) list.push(b);
  }
  return col;
}

export function recordOathGrievance(s, fromFaction, againstFaction, target) {
  const o = ensureOaths(s), list = (o.grievances ??= []);
  if (!nonEmpty(fromFaction) || !nonEmpty(againstFaction) || !nonEmpty(target) || fromFaction === againstFaction) return list;
  const kept = list.filter((g) => !(g.fromFaction === fromFaction && g.againstFaction === againstFaction && g.target === target));
  kept.push({ fromFaction, againstFaction, target, turn: s?.turn ?? 0 });
  o.grievances = kept.length > MAX_OATH_GRIEVANCES ? kept.slice(-MAX_OATH_GRIEVANCES) : kept;
  return o.grievances;
}

export function grievancesForActor(s, actorId) {
  const list = s?.mythic?.oaths?.grievances;
  if (!Array.isArray(list) || !list.length) return [];
  const fid = actorFactionId(s, actorId);
  return fid ? list.filter((g) => g.fromFaction === fid) : [];
}

export function filterOathCandidates(s, actorId, candidates) {
  if (!Array.isArray(candidates) || !candidates.length) return candidates;
  const list = grievancesForActor(s, actorId);
  if (!list.length) {
    const fid = actorFactionId(s, actorId);
    if (!fid || !s?.mythic?.oaths?.contested?.length) return candidates;
    const contested = candidates.filter((c) =>
      c.kind === "item" && isContestedTarget(s, c.target) && s.items?.[c.target] &&
      holderFactionId(s, rootHolder(s, c.target)) !== fid);
    return contested.length ? contested : candidates;
  }
  const targets = new Set(list.map((g) => g.target));
  const prize = candidates.filter((c) => targets.has(c.target));
  if (prize.length) return prize;
  const foes = new Set(list.map((g) => g.againstFaction));
  const hostile = candidates.filter((c) => {
    if (c.kind === "person" || c.kind === "actor" || (!c.kind && s?.actors?.[c.target])) {
      const tf = actorFactionId(s, c.target);
      return foes.has(tf) || foes.has(c.target);
    }
    if (c.kind === "place" || c.kind === "visit") return foes.has(placeFactionId(s, c.target));
    return false;
  });
  return hostile.length ? hostile : candidates;
}

function propagateGrievance(s, prevFac, against, target) {
  if (!prevFac || !against || prevFac === against) return;
  recordOathGrievance(s, prevFac, against, target);
  for (const ally of s.mythic?.oaths?.coalitions?.[prevFac] ?? [])
    if (ally && ally !== prevFac && ally !== against) recordOathGrievance(s, ally, against, target);
}

function clearResolved(s, factionId, target) {
  const list = s.mythic?.oaths?.grievances;
  if (!Array.isArray(list) || !list.length || !factionId) return false;
  const mine = list.filter((g) => g.target === target && g.fromFaction === factionId);
  if (!mine.length) return false;
  const allies = new Set(s.mythic.oaths.coalitions?.[factionId] ?? []);
  const foes = new Set(mine.map((g) => g.againstFaction));
  s.mythic.oaths.grievances = list.filter(
    (g) => !(g.target === target && (g.fromFaction === factionId || (allies.has(g.fromFaction) && foes.has(g.againstFaction)))),
  );
  return true;
}

export function settleMythicOaths(s, action, beforeHolder = null) {
  if (!s?.mythic?.oaths || !action || !OATH_VERBS.has(action.kind)) return;
  const prevOf = (iid) => {
    const explicit = typeof beforeHolder === "string" ? beforeHolder : beforeHolder?.[iid];
    if (explicit) return explicit;
    if (action.kind === "give" || (action.kind === "trade" && iid === action.item)) return action.actor;
    if ((action.kind === "trade" && iid === action.receive) || action.kind === "ask" || action.kind === "threaten") return action.target;
    return s.ecosystem?.itemLastHolder?.[iid] ?? thingHolder(iid);
  };
  for (const iid of [action.item, action.receive]) {
    if (!iid || !s.items?.[iid] || !isContestedTarget(s, iid)) continue;
    if (action.kind === "threaten" && action.item === iid) {
      const prevFac = actorFactionId(s, action.target), nextFac = actorFactionId(s, action.actor);
      if (prevFac && nextFac !== prevFac) propagateGrievance(s, prevFac, nextFac ?? action.actor, iid);
      continue;
    }
    const next = rootHolder(s, iid);
    if (!s.actors?.[next]) continue;
    const nextFac = actorFactionId(s, next), resolved = nextFac ? clearResolved(s, nextFac, iid) : false;
    const prev = prevOf(iid);
    if (!prev || prev === next) continue;
    const prevFac = holderFactionId(s, prev);
    if (!resolved && prevFac && prevFac !== nextFac) propagateGrievance(s, prevFac, nextFac ?? next, iid);
  }
  if (action.kind === "accompany" && action.target && isContestedTarget(s, action.target) && s.actors?.[action.target]) {
    const prevFac = actorFactionId(s, action.target), nextFac = actorFactionId(s, action.actor);
    if (prevFac && nextFac !== prevFac && s.actors[action.target].place === s.actors[action.actor]?.place)
      propagateGrievance(s, prevFac, nextFac ?? action.actor, action.target);
  }
}

export function oathNarrativeFacts(s, entityId, nameFn = labelOf) {
  if (!s?.mythic?.oaths) return [];
  const facts = [];
  if (isContestedTarget(s, entityId)) facts.push("Contested prize sought by rival factions.");
  if (s.actors?.[entityId]) {
    for (const g of grievancesForActor(s, entityId)) {
      const f = factions().find((x) => x.id === g.againstFaction);
      const foe = f ? f.name : s.actors?.[g.againstFaction] ? nameFn(g.againstFaction) : g.againstFaction;
      facts.push(`Bound by coalition oath against ${foe} over ${nameFn(g.target)}.`);
    }
  }
  return facts.slice(0, 3);
}

export function validMythicOaths(s) {
  const o = s?.mythic?.oaths;
  if (o === undefined) return true;
  if (!o || typeof o !== "object" || Array.isArray(o)) return false;
  if (Object.keys(o).some((k) => k !== "contested" && k !== "coalitions" && k !== "grievances")) return false;
  const factionIds = new Set(factions().map((f) => f.id));
  const hasEntity = (id) => nonEmpty(id) && (Object.hasOwn(s.items || {}, id) || Object.hasOwn(s.actors || {}, id));
  const hasFaction = (id) => nonEmpty(id) && factionIds.has(id);
  if (o.contested !== undefined && (!Array.isArray(o.contested) || o.contested.length > MAX_CONTESTED ||
      new Set(o.contested).size !== o.contested.length || o.contested.some((x) => !hasEntity(x)))) return false;
  if (o.coalitions !== undefined) {
    if (!o.coalitions || typeof o.coalitions !== "object" || Array.isArray(o.coalitions)) return false;
    for (const [k, v] of Object.entries(o.coalitions))
      if (!hasFaction(k) || !Array.isArray(v) || v.length > MAX_ALLIES || new Set(v).size !== v.length || v.some((x) => !hasFaction(x) || x === k))
        return false;
  }
  if (o.grievances !== undefined) {
    if (!Array.isArray(o.grievances) || o.grievances.length > MAX_OATH_GRIEVANCES) return false;
    const maxTurn = s?.turn ?? 0;
    for (const g of o.grievances) {
      if (!g || typeof g !== "object" || Array.isArray(g)) return false;
      if (Object.keys(g).some((k) => k !== "fromFaction" && k !== "againstFaction" && k !== "target" && k !== "turn")) return false;
      if (!hasFaction(g.fromFaction) || !(hasFaction(g.againstFaction) || Object.hasOwn(s.actors || {}, g.againstFaction)) ||
          !hasEntity(g.target) || g.fromFaction === g.againstFaction) return false;
      if (!Number.isInteger(g.turn) || g.turn < 0 || g.turn > maxTurn) return false;
    }
  }
  return true;
}
