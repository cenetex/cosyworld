import { authorityActive, becameOf, dormant, entityActive, packDefinition, packDefinitions, packOn, packPeople } from "./pack-registry.mjs";
import { usedUp } from "./item-use.mjs";
import { kingOf, rivalries } from "./world/office-authority.mjs";
import { itemCapacity, rootHolder } from "./world/items.mjs";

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
export const ownsGuardShield = (actor, item) => guardShields().some((f) => f.guard === actor && f.shield === item);
export const shieldOfGuard = (guard) => guardShields().find((f) => f.guard === guard)?.shield ?? null;
export const shieldRecord = (item) => guardShields().find((f) => f.shield === item) ?? null;
export const factionShieldUnlocked = (s, f) =>
  Boolean(s.actors[f.guard] && !s.actors[f.guard].fate && !dormant(s, f.guard) && guardAuthority(s, f.guard));
export function canLiftGuardShield(s, actor, item) {
  const f = shieldRecord(item);
  if (!f) return true;
  return actor === shieldlessGuardId && factionShieldUnlocked(s, f);
}
export function unclaimedShields(s) {
  return guardShields().filter((f) =>
    packOn(s, f.packId) &&
    s.items[f.shield] &&
    !usedUp(s, f.shield) &&
    factionShieldUnlocked(s, f) &&
    !equipped(s, f),
  );
}
const ready = (s, f) => Boolean(s.actors[f.guard]) && !s.actors[f.guard].fate && !dormant(s, f.guard) && Boolean(guardAuthority(s, f.guard)) && equipped(s, f);
export function guardReady(s, id) {
  const records = guardShields();
  if (id === shieldlessGuardId) return records.some((f) => !ready(s, f));
  const f = records.find((f) => f.guard === id);
  return Boolean(f && ready(s, f));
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
  const genericActor = s.actors[shieldlessGuardId];
  for (const f of records) {
    const item = s.items[f.shield], actor = s.actors[f.guard];
    if (!item || !actor || !packOn(s, f.packId)) continue;
    settleOfficeDelivery(s, before, f);
    const ruler = guardAuthority(s, f.guard);
    if (!ruler && rootHolder(s, f.shield) === f.guard) item.holder = f.home;
    if (
      ruler &&
      !actor.fate &&
      !dormant(s, f.guard) &&
      !usedUp(s, f.shield) &&
      rootHolder(s, f.shield) === shieldlessGuardId
    ) {
      const at = genericActor?.place && entityActive(s, genericActor.place) ? genericActor.place : f.home;
      for (const fight of s.standoffs || [])
        if (Object.hasOwn(fight.resolve, shieldlessGuardId) || fight.challenger === shieldlessGuardId || fight.defender === shieldlessGuardId)
          options.closeStandoff?.(s, fight);
      item.holder = f.guard;
      actor.place = at;
      delete actor.cameFrom;
      delete actor.guarding;
      delete actor.sleeping;
      if (actor.place !== packPeople[f.guard]?.home) actor.homeward = true;
      else delete actor.homeward;
      if (genericActor) {
        const watchItem = packPeople[f.guard]?.watchItem;
        const carried = Object.keys(s.items).filter((id) => s.items[id].holder === shieldlessGuardId);
        carried.sort((a, b) => Number(b === watchItem) - Number(a === watchItem) || a.localeCompare(b));
        const cap = itemCapacity(s, f.guard);
        let heldCount = Object.values(s.items).filter((it) => it.holder === f.guard).length;
        for (const cid of carried) {
          delete s.items[cid].watchClaim;
          delete s.items[cid].yieldedBy;
          if (heldCount < cap) {
            s.items[cid].holder = f.guard;
            heldCount += 1;
          } else {
            s.items[cid].holder = at;
          }
        }
        const resetAt = packPeople[shieldlessGuardId]?.sealed?.at;
        if (resetAt) genericActor.place = resetAt;
        if (genericActor.heldItem !== undefined) genericActor.heldItem = null;
        delete genericActor.cameFrom;
        delete genericActor.guarding;
        delete genericActor.sleeping;
        delete genericActor.homeward;
      }
      options.announce?.(f.shield, f.guard, at);
    }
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
