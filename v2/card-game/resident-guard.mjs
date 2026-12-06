import {
  packPeople,
  entityActive,
  conditionsMet,
  anchored,
} from "./pack-registry.mjs";
import {
  humanAvatar,
  humanAvatarIds,
} from "./human-cast.mjs";
import { life, lifeField, homeOf } from "./resident-home.mjs";
import { arriveAt, gateGuardIds, gateHeld, gatePost, isGate, openGateOnTalk, settleGateOpen } from "./gate-presence.mjs";
export { arriveAt, isGate, openGateOnTalk };
import {
  factionLets,
  factionPost,
  factionPosts,
  factionOfGuard,
  factions,
  wayLifted,
  siteHolder,
} from "./faction.mjs";
export { wayLifted };

// --- Guard ---------------------------------------------------------------

// Built on first use: pack-registry is still loading when this module is.
let guardable = null,
  returns = null,
  residentGuards = null,
  guardians = null,
  built;
export const guardableList = () => [
  ...(life.guardable || []),
  ...factions()
    .flatMap((f) => f.posts)
    .filter(
      (p) =>
        !(life.guardable || []).some((w) => w.from === p.from && w.to === p.to),
    ),
];
function guardData() {
  if (guardable && built === factions()) return;
  built = factions();
  guardable = new Map();
  returns = new Map();
  for (const { from, to } of guardableList()) {
    if (!guardable.has(from)) guardable.set(from, new Set());
    guardable.get(from).add(to);
    if (!returns.has(to)) returns.set(to, new Set());
    returns.get(to).add(from);
  }
  // Residents who guard by default, from data, at their home.
  residentGuards = [...new Set([...gateGuardIds(), ...Object.keys(packPeople)
    .filter(
      (id) =>
        (lifeField(id, "guards") || factionOfGuard(id)) &&
        !humanAvatar(id),
    )])].sort();
  guardians = residentGuards;
}
export const guardableWays = (place) => {
  guardData();
  return [...(guardable.get(place) || [])];
};
export const isGuardable = (from, to) => {
  guardData();
  return Boolean(guardable.get(from)?.has(to));
};
const ownPost = (id) =>
  lifeField(id, "guards") && !humanAvatar(id)
    ? { from: homeOf(id), to: lifeField(id, "guards") }
    : null;
export function guardPost(id, s) {
  if (humanAvatar(id)) return null;
  if (ownPost(id)) return ownPost(id);
  const posts = factionPosts(id);
  if (s && posts.length) return factionPost(s, id);
  return ownPost(id) ?? posts[0] ?? null;
}
const guardPosts = (id) =>
  factionPosts(id).length ? factionPosts(id) : [ownPost(id)].filter(Boolean);
// The ways a guard adds to a place: a guardable way is one way, both
// directions, open but for its guard. The rest is the pack's own routes.
export function guardedExits(_s, place) {
  guardData();
  return [...(guardable.get(place) || []), ...(returns.get(place) || [])];
}
// The guarded way between `from` and `to`, either way round, as the guard's
// own [post, beyond], or null.
const guardedWay = (from, to) =>
  isGuardable(from, to)
    ? [from, to]
    : isGuardable(to, from)
      ? [to, from]
      : null;
// A gate guard lets a traveller at his gate only go back the way they came. Frontiers admit outbound travellers
// and those with standing or the wanted item.
export function guardOf(s, from, to, traveller = null) {
  guardData();
  const way = guardedWay(from, to);
  if (!way) return null;
  const [post, beyond] = way;
  if (isGate(post, beyond)) return from === post ? gateHeld(s, from, to, traveller) : null;
  for (const id of guardians) {
    const a = s.actors[id];
    if (
      id === traveller ||
      a?.guarding !== beyond ||
      a.place !== post ||
      !entityActive(s, id)
    )
      continue;
    {
      const person = packPeople[id];
      if (
        traveller &&
        person?.passWhen &&
        conditionsMet(s, person.packId, person.passWhen, traveller)
      )
        continue;
      if (factionLets(s, id, post, beyond, from, traveller)) continue;
      return id;
    }
  }
  return null;
}
// Locked cards show both directions of every guardable way at the traveller's place.
export const guardedFrom = (place) => guardedExits(null, place);
const rival = (s, id, post) =>
  s.actors[id].guarding !== post.to && Boolean(siteHolder(s, post.to, id));
const inStandoff = (s, id) =>
  (s.standoffs || []).some((c) => Object.hasOwn(c.resolve || {}, id));
// Physical gates follow presence; ordinary frontier posts follow faction orders.
export function settleGuards(s) {
  guardData();
  for (const id of residentGuards) {
    const a = s.actors[id],
      gate = (life.guardable || []).find((p) => p.from === s.actors[id]?.place),
      post = gate || guardPost(id, s);
    if (!a) continue;
    if (
      post &&
      a.place === post.from &&
      entityActive(s, id) &&
      !["shade", "grave"].includes(a.fate?.state) &&
      (gate || (!wayLifted(s, post.from, post.to) &&
        !inStandoff(s, id) && !a.sleeping && !rival(s, id, post)))
    )
      a.guarding = post.to;
    else delete a.guarding;
  }
  for (const id of humanAvatarIds) delete s.actors[id]?.guarding;
  settleGateOpen(s);
  return s;
}

// A guard marker names the place beyond its actual gate or faction post.
export function validGuard(s, places) {
  guardData();
  for (const [id, a] of Object.entries(s.actors)) {
    if (a.cameFrom !== undefined && !Object.hasOwn(places, a.cameFrom)) return false;
    if (a.guarding === undefined) continue;
    const posts = humanAvatar(id) ? [] : guardPosts(id);
    const gate = residentGuards.includes(id) &&
      (life.guardable || []).some((p) => p.from === a.place && p.to === a.guarding);
    if (
      !Object.hasOwn(places, a.guarding) ||
      (!gate && (posts.length
        ? !posts.some((post) => post.to === a.guarding)
        : true))
    )
      return false;
  }
  if (s.gateOpen !== undefined && (!s.gateOpen || typeof s.gateOpen !== "object" || Array.isArray(s.gateOpen) ||
      Object.entries(s.gateOpen).some(([place, openers]) => !gatePost(place) || !Array.isArray(openers) ||
        !openers.length || openers.some((id) => typeof id !== "string" || !Object.hasOwn(s.actors, id)))))
    return false;
  return true;
}

// Who will decline a trip due to their role, for what they are and
// not for how far they wander: an anchored resident, or one who holds a post
// (a resident guard). Roaming `range` plays no part in an invitation.
export const staysByRole = (s, id) =>
  anchored(id, s) || Boolean(guardPost(id));
