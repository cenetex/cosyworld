import forest from "../forest.json" with { type: "json" };
import { humanAvatarIds } from "../human-cast.mjs";
import { WILDERNESS_MONSTER_IDS } from "./wilderness-monsters.mjs";
import { earnTalk } from "../conversation.mjs";

const coreActors = [...new Set([...humanAvatarIds, ...Object.keys(forest.people)])];
const core = new Set(coreActors);
const needsTrust = (id, other) => id !== other && (core.has(id) || core.has(other));
const travelers = new Set(humanAvatarIds);

// A traveler meets a stranger with trust 1. Trust 0 means harm: a threat, a
// strike, or a creature hostile by nature (for now, the wilderness monsters).
// Residents still start at 0 toward everyone and earn trust from there.
export const hostileByNature = (id) => WILDERNESS_MONSTER_IDS.has(id);
export const firstTrust = (id, other) =>
  travelers.has(id) && !hostileByNature(other) ? 1 : 0;

// Trust above the first meeting: what someone has earned from this one.
export const earnedTrust = (s, id, other) =>
  Math.max(0, (s.actors?.[id]?.trust?.[other] ?? 0) - firstTrust(id, other));

export const trustedExample = (s, actor, model, witnesses) =>
  actor !== model && witnesses.includes(actor) && s.actors[actor]?.trust?.[model] > 0;

export function startingTrust(id, actors) {
  return Object.fromEntries(
    (core.has(id) ? actors : coreActors)
      .filter((other) => id !== other)
      .map((other) => [other, firstTrust(id, other)]),
  );
}
export function addTrustLinks(actors, id) {
  for (const [other, actor] of Object.entries(actors))
    if (needsTrust(id, other)) actor.trust[id] ??= firstTrust(other, id);
}
// Saves from before travelers started at 1 raise them once.
export function raiseTravelerTrust(s) {
  if (s.travelerTrustRaised) return;
  for (const id of travelers) {
    const a = s.actors?.[id];
    if (!a?.trust) continue;
    for (const other of Object.keys(a.trust))
      if (!hostileByNature(other)) a.trust[other] = Math.max(1, a.trust[other]);
    for (const [other, [turn, floor]] of Object.entries(a.contact ?? {}))
      if (!hostileByNature(other)) a.contact[other] = [turn, Math.max(1, floor)];
  }
  s.travelerTrustRaised = true;
}
export function compactTrust(actors) {
  for (const [id, actor] of Object.entries(actors))
    for (const [other, value] of Object.entries(actor?.trust ?? {}))
      if (value === 0 && id !== other && Object.hasOwn(actors, other) && !needsTrust(id, other))
        delete actor.trust[other];
}

export const ACCOMPANY_TRUST = 2;
export function validTrust(actors, id, trust, actorCount) {
  if (!trust || typeof trust !== "object" || Array.isArray(trust)) return false;
  const peers = Object.keys(trust);
  const complete = core.has(id) ? peers.length === actorCount - 1 :
    coreActors.every((other) => Object.hasOwn(trust, other));
  return complete && peers.every((other) =>
    other !== id && Object.hasOwn(actors, other) &&
    Number.isInteger(trust[other]) && trust[other] >= 0 && trust[other] <= 3,
  );
}
// In a fight, a tap on a combatant you trust (GUARD_TRUST or more) guards
// them and a tap on one you don't trust strikes. The rule lives here alone.
export const GUARD_TRUST = 1;
export const guardsInFight = (s, actor, other) =>
  (s.actors?.[actor]?.trust?.[other] ?? 0) >= GUARD_TRUST;

// A threat or a strike drops trust to 0 both ways at once.
export function breakTrust(s, a, b) {
  if (!a || !b || a === b) return;
  for (const [x, y] of [[a, b], [b, a]]) {
    const actor = s.actors?.[x];
    if (!actor?.trust) continue;
    if (Object.hasOwn(actor.trust, y)) actor.trust[y] = 0;
    if (actor.contact?.[y]) {
      delete actor.contact[y];
      if (!Object.keys(actor.contact).length) delete actor.contact;
    }
  }
}

export const TRUST_FADE_TURNS = 96;
export function gainTrust(s, resident, actor) {
  const a = s.actors?.[resident];
  if (!a?.trust || actor === resident || !Object.hasOwn(s.actors, actor)) return;
  const prior = a.trust[actor] ?? 0;
  a.contact = { ...a.contact, [actor]: [s.turn, a.contact?.[actor]?.[1] ?? prior] };
  a.trust[actor] = Math.min(3, prior + 1);
  // Each rise in trust uncovers one more Talk with them (world/talk-cards.mjs).
  earnTalk(s, resident, actor);
}
export function renewTrust(s, resident, other) {
  const contact = resident?.contact?.[other];
  if (contact) resident.contact[other] = [s.turn, contact[1]];
}
export function fadeTrust(s) {
  for (const a of Object.values(s.actors)) {
    if (!a.contact) continue;
    for (const [other, [turn, floor]] of Object.entries(a.contact)) {
      if (s.actors[other]?.place === a.place) renewTrust(s, a, other);
      else if (s.turn - turn >= TRUST_FADE_TURNS) {
        if (a.trust[other] > floor) a.trust[other] -= 1;
        if (a.trust[other] > floor) a.contact[other] = [s.turn, floor];
        else delete a.contact[other];
      }
    }
    if (!Object.keys(a.contact).length) delete a.contact;
  }
}

// Disabled Accompany uses fixed wording and names only cards the traveler
// already knows or sees on the table.
export const staysLabel = (name) => `${name} stays here`;
