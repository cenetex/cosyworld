// The Guard (rules 100): a standing Wait that bars a guardable way. The Gate
// Guard guards by default from world-life.json; a player guards with a Wait
// aimed at the way. The far card shows as the locked box, and the button
// names the guard (sealedWays in world.mjs).
import {
  packPeople,
  entityActive,
  packRouteOpen,
  conditionsMet,
  staysPut,
} from "./pack-registry.mjs";
import {
  humanAvatar,
  humanAvatarIds,
  humanPresent,
  controlledByHuman,
} from "./human-cast.mjs";
import { life, lifeField, homeOf } from "./resident-home.mjs";
import {
  factionLets,
  factionPost,
  factionPosts,
  factions,
  orderedWays,
  siteHolder,
} from "./faction.mjs";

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
  residentGuards = Object.keys(packPeople)
    .filter(
      (id) =>
        (lifeField(id, "guards") || factionPosts(id).length) &&
        !humanAvatar(id),
    )
    .sort();
  guardians = [...residentGuards, ...humanAvatarIds];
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
export const guardPost = (id, s) =>
  (s && !humanAvatar(id) ? factionPost(s, id) : null) ??
  ownPost(id) ??
  (humanAvatar(id) ? null : (factionPosts(id)[0] ?? null));
const guardPosts = (id) =>
  factionPosts(id).length ? factionPosts(id) : [ownPost(id)].filter(Boolean);
export const wayLifted = (s, from, to) =>
  orderedWays().has(`${from}>${to}`) && packRouteOpen(s, from, to);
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
// Who bars the way from `from` to `to`, in either direction, for
// `traveller`, or null. The guard stands at his post and bars both entry and
// return. A resident guard bars everyone; a player's guard bars residents
// only, and only while its player is here. Nobody is barred by their own
// guard, so a guard knocked through always walks home.
export function guardOf(s, from, to, traveller = null) {
  guardData();
  const way = guardedWay(from, to);
  if (!way) return null;
  const [post, beyond] = way;
  for (const id of guardians) {
    const a = s.actors[id];
    if (
      id === traveller ||
      a?.guarding !== beyond ||
      a.place !== post ||
      !entityActive(s, id)
    )
      continue;
    if (!humanAvatar(id)) {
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
    if (humanPresent(s, id) && !(traveller && controlledByHuman(s, traveller)))
      return id;
  }
  return null;
}
// Locked cards show both directions of every guardable way at the traveller's place.
export const guardedFrom = (place) => guardedExits(null, place);
const rival = (s, id, post) =>
  s.actors[id].guarding !== post.to && Boolean(siteHolder(s, post.to, id));
const inStandoff = (s, id) =>
  (s.standoffs || []).some((c) => Object.hasOwn(c.resolve || {}, id));
// Residents at their posts guard unless the way is lifted or they are fighting.
// A player's guard lapses when the player leaves or stands elsewhere.
export function settleGuards(s) {
  guardData();
  for (const id of residentGuards) {
    const a = s.actors[id],
      post = guardPost(id, s);
    if (!a) continue;
    if (
      a.place === post.from &&
      entityActive(s, id) &&
      !wayLifted(s, post.from, post.to) &&
      !inStandoff(s, id) &&
      !a.sleeping &&
      !rival(s, id, post)
    )
      a.guarding = post.to;
    else delete a.guarding;
  }
  for (const id of humanAvatarIds) {
    const a = s.actors[id];
    if (
      a?.guarding !== undefined &&
      (!humanPresent(s, id) ||
        !isGuardable(a.place, a.guarding) ||
        inStandoff(s, id))
    )
      delete a.guarding;
  }
  return s;
}

// A guard names the place beyond the way: its own post for a resident, any
// guardable way for a player.
export function validGuard(s, places) {
  guardData();
  for (const [id, a] of Object.entries(s.actors)) {
    if (a.guarding === undefined) continue;
    const posts = humanAvatar(id) ? [] : guardPosts(id);
    if (
      !Object.hasOwn(places, a.guarding) ||
      (posts.length
        ? !posts.some((post) => post.to === a.guarding)
        : !humanAvatar(id))
    )
      return false;
  }
  return true;
}

// Who will decline a trip due to their role, for what they are and
// not for how far they wander: a resident whose pack says it does not travel
// (`travels: false`, until its `stayUntil` holds) or who holds a post (a
// resident guard). Roaming `range` plays no part in an invitation.
export const staysByRole = (s, id) =>
  staysPut(id, s) || Boolean(guardPost(id));
