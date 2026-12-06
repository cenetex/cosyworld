import { becameOf, dormant, entityActive, packDefinitions, packPeople, packPlaces } from "./pack-registry.mjs";
import { usedUp } from "./item-use.mjs";
import { kingOf, rivalries } from "./world/office-authority.mjs";
import { rootHolder } from "./world/items.mjs";
import { seeded } from "./world/fates.mjs";

export const shieldlessGuardId = "greek-shieldless-guard";
export const guardShieldData = { override: null };
let source, table;
export function guardShields() {
  const from = guardShieldData.override ?? packDefinitions;
  if (source !== from) table = guardShieldData.override ?? packDefinitions.flatMap((pack) =>
    Object.entries(pack.factions ?? {}).filter(([, f]) => f.shield).map(([id, f]) => ({
      id, guard: f.guard, shield: f.shield, home: f.shieldHome, leader: f.leader,
      packId: pack.id, role: f.shield.replace(/^greek-/, "").replace(/-shield$/, ""),
    })));
  source = from;
  return table;
}
export function guardAuthority(s, guard) {
  const f = guardShields().find((f) => f.guard === guard);
  if (!f) return null;
  const office = rivalries().find((r) => r.guard === guard);
  if (office) return kingOf(s, office);
  const id = becameOf(s, f.leader), actor = s.actors[id];
  return actor && !actor.fate && !dormant(s, id) && entityActive(s, id) ? id : null;
}
const equipped = (s, f) => Boolean(s.items[f.shield]) && !usedUp(s, f.shield) && s.items[f.shield].holder === f.guard;
const ready = (s, f) => Boolean(s.actors[f.guard]) && !s.actors[f.guard].fate && !dormant(s, f.guard) && Boolean(guardAuthority(s, f.guard)) && equipped(s, f);
export function guardReady(s, id) {
  const records = guardShields();
  if (id === shieldlessGuardId) return records.some((f) => !ready(s, f));
  const f = records.find((f) => f.guard === id);
  return Boolean(f && ready(s, f));
}

function reachableFrom(home) {
  const edges = [...Object.entries(packPlaces).flatMap(([from, p]) =>
    (p.exits ?? []).map((to) => [from, to])), ...packDefinitions.flatMap((p) =>
    (p.routes ?? []).map((r) => [r.from, r.to]))];
  const seen = new Set([home]), queue = [home];
  for (let i = 0; i < queue.length; i++) for (const [from, to] of edges)
    if (from === queue[i] && !seen.has(to)) { seen.add(to); queue.push(to); }
  return seen;
}
function scatterShield(s, before, f, ruler) {
  const previous = guardAuthority(before, f.guard);
  if (!ruler || previous === ruler) return;
  const last = s.guardCrowns?.[f.shield];
  if (last?.ruler === ruler && last.turn === s.turn) return;
  const from = before.actors[f.guard]?.place;
  const reachable = reachableFrom(f.home);
  const places = Object.keys(packPlaces).filter((id) => packPlaces[id].packId === f.packId &&
    id !== f.home && id !== from && id !== before.actors[ruler]?.place &&
    entityActive(s, id) && reachable.has(id)).sort();
  const to = seeded(s, `guard-crown:${f.shield}:${previous ?? "none"}:${ruler}:${s.turn}`, places);
  if (!to) return;
  s.items[f.shield].holder = to;
  (s.guardCrowns ??= {})[f.shield] = { ruler, turn: s.turn };
  const name = packPeople[ruler]?.name ?? "the ruler";
  const item = s.items[f.shield];
  item.history = [...(item.history ?? []), `Turn ${s.turn}: Scattered when ${name} was crowned.`].slice(-12);
}
function seal(s, id, home) {
  const a = s.actors[id];
  if (!a) return;
  if (!a.fate) a.place = home;
  delete a.guarding;
  delete a.sleeping;
}
export function settleGuardShields(s, before = null) {
  const records = guardShields();
  for (const f of records) {
    const item = s.items[f.shield], actor = s.actors[f.guard];
    if (!item || !actor) continue;
    const ruler = guardAuthority(s, f.guard);
    if (!ruler && rootHolder(s, f.shield) === f.guard) item.holder = f.home;
    if (before) scatterShield(s, before, f, ruler);
    if (ruler && !actor.fate && !dormant(s, f.guard) && !usedUp(s, f.shield) && item.holder === f.home)
      item.holder = f.guard;
    if (!ready(s, f)) seal(s, f.guard, f.home);
  }
  if (records.length && !guardReady(s, shieldlessGuardId))
    seal(s, shieldlessGuardId, packPeople[shieldlessGuardId]?.sealed?.at);
  return s;
}
export function validGuardShields(s) {
  if (s.guardCrowns === undefined) return true;
  if (!s.guardCrowns || typeof s.guardCrowns !== "object" || Array.isArray(s.guardCrowns)) return false;
  const shields = new Set(guardShields().map((f) => f.shield));
  return Object.entries(s.guardCrowns).every(([id, c]) => shields.has(id) && c &&
    Object.keys(c).sort().join() === "ruler,turn" && Boolean(s.actors[c.ruler]) &&
    Number.isSafeInteger(c.turn) && c.turn >= 0 && c.turn <= s.turn);
}
export function shieldEmbeddedProp(source, item) {
  const file = source?.replace(/^\.\//u, "");
  const f = guardShields().find((f) => f.shield === item);
  if (!file || !f || file.includes("shieldless")) return false;
  const actorStem = f.role === "royal" ? "greek-guard" : f.guard;
  return file.startsWith(`assets/greek-drama/guard-${f.role}`) ||
    file.startsWith(`assets/combat/${actorStem}-`) ||
    file.startsWith(`assets/combat/greek-guard-${f.role}-spear`) ||
    file.startsWith(`assets/sleep/residents/${f.guard}-sleeping`);
}
