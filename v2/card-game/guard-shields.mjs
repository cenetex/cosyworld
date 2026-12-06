import { authorityActive, becameOf, dormant, packDefinition, packDefinitions, packOn, packPeople, packPlaces } from "./pack-registry.mjs";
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
function deliveryGrant(f, office) {
  if (!packPeople[f.guard]?.wants?.some(({ want }) =>
    want.target === office.office && want.step?.verb === "give" && want.step.to === f.leader)) return null;
  return packDefinition(f.packId)?.choices.find((choice) => choice.subject === f.leader &&
    choice.effects.some((effect) => effect.kind === "give_item" && effect.item === office.office)) ?? null;
}
const grantedAt = (s, f, grant) => s.packs[f.packId]?.receipts?.[grant?.id];
function delegatedOffice(s, f, office) {
  const item = s.items[office.office], leader = becameOf(s, f.leader);
  if (!item || usedUp(s, office.office) || !s.actors[leader] || s.actors[leader].fate || !authorityActive(s, leader))
    return null;
  const grant = deliveryGrant(f, office);
  if (!grant) return null;
  const holder = rootHolder(s, office.office);
  if (holder === f.guard) return leader;
  const messenger = s.guardLoans?.[office.office];
  if (!messenger || !Number.isSafeInteger(grantedAt(s, f, grant))) return null;
  return holder === messenger || holder === packPeople[f.guard]?.place ? leader : null;
}
function settleOfficeDelivery(s, before, f) {
  const office = rivalries().find((r) => r.guard === f.guard);
  const grant = office && deliveryGrant(f, office);
  if (!grant || !s.items[office.office]) return;
  const id = office.office, holder = rootHolder(s, id), turn = grantedAt(s, f, grant);
  if (Number.isSafeInteger(turn) && s.actors[holder] && holder !== f.leader) {
    const issued = before && turn !== grantedAt(before, f, grant);
    const history = s.items[id].history ?? [], granted = history.lastIndexOf(grant.text?.slice(0, 400));
    const legacy = !s.guardLoans && granted >= 0 && history.slice(granted + 1).every((text) => text.includes(" carried it to "));
    if (issued || legacy) (s.guardLoans ??= {})[id] = holder;
  }
  if (s.guardLoans?.[id] && ![s.guardLoans[id], f.guard, packPeople[f.guard]?.place].includes(holder))
    delete s.guardLoans[id];
}
export function guardAuthority(s, guard) {
  const f = guardShields().find((f) => f.guard === guard);
  if (!f) return null;
  const office = rivalries().find((r) => r.guard === guard);
  if (office) return kingOf(s, office) ?? delegatedOffice(s, f, office);
  const id = becameOf(s, f.leader), actor = s.actors[id];
  return actor && !actor.fate && authorityActive(s, id) ? id : null;
}
const equipped = (s, f) => Boolean(s.items[f.shield]) && !usedUp(s, f.shield) && s.items[f.shield].holder === f.guard;
export const wearsShield = (s, id) => guardShields().some((f) => f.guard === id && equipped(s, f));
const ready = (s, f) => Boolean(s.actors[f.guard]) && !s.actors[f.guard].fate && !dormant(s, f.guard) && Boolean(guardAuthority(s, f.guard)) && equipped(s, f);
export function guardReady(s, id) {
  const records = guardShields();
  if (id === shieldlessGuardId) return records.some((f) => !ready(s, f));
  const f = records.find((f) => f.guard === id);
  return Boolean(f && ready(s, f));
}

function scatterShield(s, before, f, ruler, { actor, exits, closeStandoff, announce }) {
  const previous = guardAuthority(before, f.guard);
  if (!ruler || previous === ruler || !exits || !packOn(before, f.packId) ||
      !rivalries().some((office) => office.guard === f.guard && kingOf(s, office) === ruler)) return;
  const last = s.guardCrowns?.[f.shield];
  if (last?.ruler === ruler && last.turn === s.turn) return;
  const item = s.items[f.shield], oldHolder = item.holder;
  item.holder = f.home; // Check paths with the shieldbearer already out of service.
  const nearby = exits(s, f.home, actor).filter((id) =>
    packPlaces[id]?.packId === f.packId && exits(s, id, actor, f.home).includes(f.home));
  const fresh = nearby.filter((id) => id !== before.actors[f.guard]?.place && id !== s.actors[ruler]?.place);
  const here = s.actors[actor]?.place;
  const fallback = here !== f.home && packPlaces[here]?.packId === f.packId ? [here] : [];
  const candidates = fresh.length ? fresh : nearby.length ? nearby : fallback;
  const to = seeded(s, `guard-crown:${f.shield}:${previous ?? "none"}:${ruler}:${s.turn}`, candidates.sort());
  if (!to) {
    item.holder = oldHolder;
    return;
  }
  item.holder = to;
  for (const fight of s.standoffs || [])
    if (fight.item === f.shield) closeStandoff?.(s, fight);
  (s.guardCrowns ??= {})[f.shield] = { ruler, turn: s.turn };
  item.history = [...(item.history ?? []), `Turn ${s.turn}: Scattered at the coronation.`].slice(-12);
  announce?.(f.shield, ruler, f.home);
}
function seal(s, id, home, closeStandoff) {
  const a = s.actors[id];
  if (!a || !home) return;
  for (const fight of s.standoffs || [])
    if (Object.hasOwn(fight.resolve, id) || fight.challenger === id || fight.defender === id)
      closeStandoff?.(s, fight);
  for (const item of Object.values(s.items))
    if (item.holder === id) item.holder = home;
  if (!a.fate) a.place = home;
  if (a.heldItem !== undefined) a.heldItem = null;
  delete a.guarding;
  delete a.sleeping;
}
export function settleGuardShields(s, before = null, options = {}) {
  const records = guardShields();
  for (const f of records) {
    const item = s.items[f.shield], actor = s.actors[f.guard];
    if (!item || !actor || !packOn(s, f.packId)) continue;
    settleOfficeDelivery(s, before, f);
    const ruler = guardAuthority(s, f.guard);
    if (!ruler && rootHolder(s, f.shield) === f.guard) item.holder = f.home;
    if (before) scatterShield(s, before, f, ruler, options);
    if (ruler && !actor.fate && !dormant(s, f.guard) && !usedUp(s, f.shield) && item.holder === f.home)
      item.holder = f.guard;
    if (!ready(s, f)) seal(s, f.guard, f.home, options.closeStandoff);
  }
  const generic = packPeople[shieldlessGuardId];
  if (generic && packOn(s, generic.packId) && !guardReady(s, shieldlessGuardId))
    seal(s, shieldlessGuardId, generic.sealed?.at, options.closeStandoff);
  return s;
}
export function validGuardShields(s) {
  if (s.guardLoans !== undefined && (!s.guardLoans || typeof s.guardLoans !== "object" || Array.isArray(s.guardLoans) ||
      !Object.entries(s.guardLoans).every(([id, holder]) => s.actors[holder] && guardShields().some((f) => {
        const office = rivalries().find((r) => r.guard === f.guard && r.office === id);
        return office && Number.isSafeInteger(grantedAt(s, f, deliveryGrant(f, office)));
      })))) return false;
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
