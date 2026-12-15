import { factions, membersOf } from "../faction.mjs";
import { becameOf } from "../pack-registry.mjs";
import { cappedRank, levelTier, trackLevel } from "../level-tiers.mjs";
import { rootHolder } from "./items.mjs";

const WRATH_KEYS = new Set(["watched", "withdrawn", "vengeance", "ransom"]);
const WITHDRAWN_KEYS = new Set(["slightedBy", "prize", "turn"]);
const VENGEANCE_KEYS = new Set(["target", "fallen", "turn", "kin"]);
const RANSOM_KEYS = new Set(["holder", "fallen", "turn"]);
const okObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const sameFaction = (s, a, b) =>
  Boolean(a && b) && factions().some((f) => { const m = membersOf(s, f); return m.includes(a) && m.includes(b); });
const highTier = (s, id) =>
  Boolean(s.actors?.[id]) && levelTier(trackLevel(s.actors[id].level ?? cappedRank(s.actors[id].xp || 0))).rank >= 2;

export function enableMythicWrath(s, watched = []) {
  const wrath = ((s.mythic ??= {}).wrath ??= { watched: [], withdrawn: {}, vengeance: {}, ransom: {} });
  if (Array.isArray(watched) && watched.length)
    wrath.watched = [...new Set([...(wrath.watched || []), ...watched.filter((id) => Object.hasOwn(s.actors || {}, id))])];
  return wrath;
}

export const isWithdrawn = (s, actorId) => Boolean(s?.mythic?.wrath?.withdrawn?.[actorId]);
export const vengeanceOf = (s, actorId) => s?.mythic?.wrath?.vengeance?.[actorId] ?? null;
export const ransomOf = (s, actorId) => s?.mythic?.wrath?.ransom?.[actorId] ?? null;
export const inRansomTruce = (s, a, b) =>
  Boolean(a && b && (s?.mythic?.wrath?.ransom?.[a]?.holder === b || s?.mythic?.wrath?.ransom?.[b]?.holder === a));

function clearRansomStandoff(s, kinId, holderId) {
  if (!Array.isArray(s.standoffs)) return;
  const kept = [];
  for (const c of s.standoffs) {
    if (!Object.hasOwn(c.resolve || {}, kinId) || !Object.hasOwn(c.resolve || {}, holderId)) { kept.push(c); continue; }
    for (const f of ["resolve", "guarding", "struck", "steppedBack"]) delete c[f]?.[kinId];
    for (const map of [c.covering, c.hitBy])
      for (const [k, v] of Object.entries(map || {})) if (k === kinId || v === kinId) delete map[k];
    if (Object.keys(c.resolve || {}).length >= 2) kept.push(c);
  }
  s.standoffs = kept;
}

export function slightWarrior(s, actorId, slightedBy, prize = null) {
  if (!s?.actors?.[actorId] || s.actors[actorId].fate || !s?.actors?.[slightedBy] || actorId === slightedBy) return false;
  const w = enableMythicWrath(s);
  if (w.vengeance?.[actorId]) return false;
  (w.withdrawn ??= {})[actorId] = {
    slightedBy,
    ...(prize && Object.hasOwn(s.items || {}, prize) ? { prize } : {}),
    turn: s.turn ?? 0,
  };
  return true;
}

export function openRansom(s, kinId, holderId, fallenId) {
  if (!s?.actors?.[kinId] || !s?.actors?.[holderId] || !s?.actors?.[fallenId] || kinId === holderId) return false;
  const w = enableMythicWrath(s);
  delete w.withdrawn?.[kinId];
  clearRansomStandoff(s, kinId, holderId);
  (w.ransom ??= {})[kinId] = { holder: holderId, fallen: fallenId, turn: s.turn ?? 0 };
  s.actors[kinId].want = { kind: "person", target: holderId, since: s.turn ?? 0, refusals: 0 };
  delete s.actors[kinId].content;
  return true;
}

function killerKin(s, killerId, fallenId, avengerId) {
  const ok = (id) => Boolean(id && s.actors[id] && !s.actors[id].fate && ![killerId, fallenId, avengerId].includes(id));
  const side = factions().find((f) => membersOf(s, f).includes(killerId));
  const leader = side?.leader ? becameOf(s, side.leader) : null;
  if (ok(leader)) return leader;
  const trust = (id) => s.actors[id].trust?.[killerId] ?? 0;
  return Object.keys(s.actors).filter((id) => ok(id) && trust(id) >= 2)
    .sort((a, b) => trust(b) - trust(a) || a.localeCompare(b))[0] ?? null;
}

export function triggerGriefFlip(s, fallenId, killerId, kinId = null) {
  if (!s?.actors?.[fallenId] || !s?.actors?.[killerId] || fallenId === killerId) return [];
  const flipped = [];
  const kin = kinId && s.actors[kinId] && kinId !== killerId ? kinId : null;
  for (const [id, a] of Object.entries(s.actors)) {
    if (id === fallenId || id === killerId || a.fate || (a.trust?.[fallenId] ?? 0) < 2) continue;
    const w = enableMythicWrath(s);
    delete w.withdrawn?.[id];
    const k = kin && kin !== id ? kin : killerKin(s, killerId, fallenId, id);
    (w.vengeance ??= {})[id] = { target: killerId, fallen: fallenId, turn: s.turn ?? 0, ...(k ? { kin: k } : {}) };
    a.want = { kind: "person", target: killerId, since: s.turn ?? 0, refusals: 0, step: { verb: "attack" } };
    delete a.content;
    flipped.push(id);
  }
  return flipped;
}

export function settleMythicWrath(s, action) {
  const w = s?.mythic?.wrath;
  if (!w || !action) return;
  if (
    ["ask", "take", "steal"].includes(action.kind) && action.target && action.item &&
    s.items?.[action.item] && rootHolder(s, action.item) === action.actor &&
    sameFaction(s, action.actor, action.target) &&
    (w.watched?.includes(action.target) || highTier(s, action.target))
  )
    slightWarrior(s, action.target, action.actor, action.item);
  for (const [id, v] of Object.entries(w.vengeance || {})) {
    const t = s.actors?.[v.target];
    if (!t?.fate && t?.beatenAt !== s.turn) continue;
    delete w.vengeance[id];
    const want = s.actors[id]?.want;
    if (want?.kind === "person" && want.target === v.target && want.step?.verb === "attack")
      s.actors[id].want = null;
    if (v.kin) openRansom(s, v.kin, id, v.target);
  }
  if (action.kind === "talk" && action.actor && action.target) {
    for (const [id, r] of Object.entries(w.ransom || {})) {
      if ((action.actor !== id || action.target !== r.holder) && (action.actor !== r.holder || action.target !== id))
        continue;
      delete w.ransom[id];
      const want = s.actors[id]?.want;
      if (want?.kind === "person" && want.target === r.holder && !want.step) s.actors[id].want = null;
    }
  }
}

export function wrathNarrativeFacts(s, entityId, name = (id) => id) {
  const w = s?.mythic?.wrath;
  if (!w) return [];
  const out = [], wd = w.withdrawn?.[entityId], v = w.vengeance?.[entityId], r = w.ransom?.[entityId];
  if (wd) out.push(`Withdrawn from duty after being slighted by ${name(wd.slightedBy)}${wd.prize ? ` over ${name(wd.prize)}` : ""}.`);
  if (v) out.push(`Sworn to vengeance against ${name(v.target)} for the fall of ${name(v.fallen)}.`);
  if (r) out.push(`Approaching ${name(r.holder)} unarmed to ransom and honor ${name(r.fallen)}.`);
  return out;
}

export function validMythicWrath(s) {
  const w = s?.mythic?.wrath;
  if (w === undefined) return true;
  if (!okObj(w) || Object.keys(w).some((k) => !WRATH_KEYS.has(k))) return false;
  const okActor = (id) => typeof id === "string" && Object.hasOwn(s.actors, id);
  const okTurn = (t) => Number.isSafeInteger(t) && t >= 0 && t <= s.turn;
  if (w.watched !== undefined && (!Array.isArray(w.watched) || new Set(w.watched).size !== w.watched.length || w.watched.some((id) => !okActor(id))))
    return false;
  if (w.withdrawn !== undefined && (!okObj(w.withdrawn) || Object.entries(w.withdrawn).some(([id, e]) =>
    !okActor(id) || !okObj(e) || Object.keys(e).some((k) => !WITHDRAWN_KEYS.has(k)) ||
    !okActor(e.slightedBy) || e.slightedBy === id || !okTurn(e.turn) ||
    (e.prize !== undefined && (typeof e.prize !== "string" || !Object.hasOwn(s.items, e.prize))))))
    return false;
  if (w.vengeance !== undefined && (!okObj(w.vengeance) || Object.entries(w.vengeance).some(([id, e]) =>
    !okActor(id) || !okObj(e) || Object.keys(e).some((k) => !VENGEANCE_KEYS.has(k)) ||
    Boolean(w.withdrawn?.[id]) || !okActor(e.target) || e.target === id ||
    !okActor(e.fallen) || e.fallen === id || !okTurn(e.turn) ||
    (e.kin !== undefined && (!okActor(e.kin) || e.kin === id || e.kin === e.target)))))
    return false;
  if (w.ransom !== undefined && (!okObj(w.ransom) || Object.entries(w.ransom).some(([id, e]) =>
    !okActor(id) || !okObj(e) || Object.keys(e).some((k) => !RANSOM_KEYS.has(k)) ||
    !okActor(e.holder) || e.holder === id || !okActor(e.fallen) || !okTurn(e.turn))))
    return false;
  return true;
}
