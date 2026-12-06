import forest from "../forest.json" with { type: "json" };
import { elysiumModelTalked, isElysiumModelToken, keepsElysiumToken } from "../elysium-models.mjs";
import { controlledByHuman, heldByHuman, humanAvatar, residentAvatar, sharedEnabled } from "../human-cast.mjs";
import { keepReason } from "../life.mjs";
import { giftDecision, resentment, socialTravel, tradeDecision, valueOf } from "../motives.mjs";
import { wantsWeavingSupply } from "../pack-items.mjs";
import { entityActive, packActorIds } from "../pack-registry.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { toldWant } from "../talk-quest.mjs";
import { knownActors as readKnownActors, matchesWantedItem, wantOf, wantedItems } from "../want.mjs";
import { takes } from "./arcana.mjs";
import { things } from "./catalog.mjs";
import { ACCOMPANY_TRUST } from "./company.mjs";
import { hostile } from "./factions.mjs";
import { canSacrifice } from "./for-good.mjs";
import { homeOf } from "./home.mjs";
import { carried as carriedItems, itemPlace, loadOf, rootHolder } from "./items.mjs";
import { routeBetween as routeBetweenDefault } from "./routing.mjs";
import { keptByOffice, officePrice } from "./watch.mjs";
import { claimsOffice } from "./office.mjs";
import { claimsHeirloom } from "./heirloom.mjs";
import { keepsWeavingInput, wantsWeavingTool, weavingDelivery } from "./weaving-work.mjs";

const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];
const burden = (s, actor) => carriedItems(s, actor, ids).length;
const keepsForGood = (id) => forest.people[id]?.keepsForGood === true;
const inStandoff = (s, actor) =>
  s.standoffs.some((c) => Object.hasOwn(c.resolve, actor));

const bundle = (s, item) => (s.items.cloth.holder === item ? [item, "cloth"] : [item]);
export const needed = (s, actor, item) =>
  bundle(s, item).some((id) => matchesWantedItem(wantOf(s, actor), id));
export function nearbyWantedItem(s, actor, want) {
  const stock = wantedItems(want).filter((id) => entityActive(s, id));
  return stock.find((id) => rootHolder(s, id) === actor) ??
    stock.find((id) => itemPlace(s, id) === s.actors[actor].place) ?? stock[0] ?? want.target;
}
// An away traveler's avatar is no one's to ask or trade with.
export const humanHeld = (s, id) =>
  controlledByHuman(s, id) || (residentAvatar(s, id) && heldByHuman(s, id));
export const safeAtHome = (s, id) =>
  sharedEnabled(s) && Boolean(humanAvatar(id)) && s.actors[id].place === homeOf(id, s);
export function willingToGive(s, owner, item, recipient = null) {
  return (
    !humanHeld(s, owner) &&
    recipient !== null &&
    !keepsElysiumToken(owner, item) &&
    !keptByOffice(s, owner, item) &&
    !resentment(s, owner, recipient) && !hostile(s, owner, recipient) &&
    !needed(s, owner, item) &&
    !keepsWeavingInput(s, owner, item) &&
    giftDecision(s, owner, item, recipient).accepted
  );
}
// A trade is possible when both items are in hand and both sides have room.
// Whether the other side agrees is decided when the trade is played.
export function tradePossible(s, actor, give, receive, known = readKnownActors) {
  const other = s.items[receive]?.holder;
  if (
    s.items[give]?.holder !== actor ||
    !actorIds.includes(other) ||
    !known(s).includes(other) ||
    other === actor ||
    controlledByHuman(s, other) ||
    keepsElysiumToken(other, receive) ||
    isElysiumModelToken(give) ||
    s.actors[actor].place !== s.actors[other].place
  )
    return false;
  const outgoing = loadOf(s, give),
    incoming = loadOf(s, receive);
  return (
    burden(s, actor) - outgoing + incoming <= 3 &&
    burden(s, other) - incoming + outgoing <= 3
  );
}
// Nobody trades away their own want; anyone takes it in trade.
// A grudge raises the price in tradeDecision; the other side's own want is
// worth any grudge.
export function tradeWilling(s, actor, give, receive) {
  const other = s.items[receive].holder;
  if (keptByOffice(s, other, receive))
    return !hostile(s, other, actor) && officePrice(other, give);
  return (
    !needed(s, other, receive) && !keepsWeavingInput(s, other, receive) &&
    !hostile(s, other, actor) &&
    (needed(s, other, give) || tradeDecision(s, actor, give, receive).accepted)
  );
}
export function canTrade(s, actor, give, receive, known = readKnownActors) {
  return (
    tradePossible(s, actor, give, receive, known) &&
    tradeWilling(s, actor, give, receive)
  );
}
function giftWilling(s, item, recipient) {
  return (
    controlledByHuman(s, recipient) ||
    needed(s, recipient, item) || wantsWeavingSupply(s, recipient, item) || wantsWeavingTool(s, recipient, item) ||
    claimsOffice(s, recipient, item) ||
    claimsHeirloom(s, recipient, item) ||
    valueOf(s, recipient, item) >= 2
  );
}
// Refusals commit a code on the play; the refuser's own line voices it.
export const REFUSAL_REASONS = ["grudge", "needs-it", "wants-something-else"];
export const REFUSED_VERBS = ["give", "trade", "ask", "accompany", "eat"];
// A companion shares a meal or a drink (rules 102) as it consents to other
// social plays: awake, out of any fight, at peace, with no grudge, and
// either trusting the host or wanting this very meal with them.
export function shareDecision(s, actor, companion) {
  if (controlledByHuman(s, companion)) return true;
  return (
    !residentAsleep(s, companion) &&
    !inStandoff(s, actor) &&
    !inStandoff(s, companion) &&
    s.peaceUntil[companion] <= s.turn &&
    !resentment(s, companion, actor) &&
    ((s.actors[companion].trust?.[actor] || 0) > 0 ||
      (wantOf(s, companion)?.step?.verb === "eat" &&
        wantOf(s, companion).step.with === actor))
  );
}
export function refusalReason(s, a) {
  const other = a.kind === "trade" ? s.items[a.receive].holder : a.target;
  if (resentment(s, other, a.actor) || hostile(s, other, a.actor)) return "grudge";
  if (a.kind === "trade" && (needed(s, other, a.receive) || keptByOffice(s, other, a.receive)))
    return "needs-it";
  if (
    a.kind === "ask" &&
    (needed(s, other, a.item) || keepReason(s, other, a.item) || keptByOffice(s, other, a.item))
  )
    return "needs-it";
  return "wants-something-else";
}
export function saidWant(s, a, reason) {
  const want = wantOf(s, a.target);
  return want && reason === "wants-something-else" && toldWant(s, a.actor, a.target) &&
    (want.kind === "item" || (!want.step && want.kind !== "connect"))
    ? { wantId: want.target }
    : {};
}
// What the other side will say to a Give or Trade. The residents' planner
// reads this to avoid some offers it expects to be refused.
export function expects(s, a) {
  if (a.kind === "give" && isElysiumModelToken(a.item) &&
      !controlledByHuman(s, a.target))
    return keepsElysiumToken(a.target, a.item) && elysiumModelTalked(s, a.target);
  if (a.kind === "give" && keepsForGood(a.target)) return canSacrifice(a.item) && takes(s, a.actor);
  if (a.kind === "give")
    return !hostile(s, a.actor, a.target) &&
      (residentAsleep(s, a.target) || giftWilling(s, a.item, a.target) ||
        weavingDelivery(s, a.actor, a.target, a.item));
  if (a.kind === "trade") return tradeWilling(s, a.actor, a.item, a.receive);
  return true;
}
// A joint trip follows the invited avatar's current target hands.
export function accompanyDecision(s, actor, companion, destination, _routeApproved = false, route = routeBetweenDefault) {
  const here = s.actors[companion].place;
  if (inStandoff(s, actor) || inStandoff(s, companion) || hostile(s, actor, companion))
    return { accepted: false, reason: "wants-something-else" };
  if (s.peaceUntil[companion] > s.turn)
    return { accepted: false, reason: "wants-something-else" };
  if (resentment(s, companion, actor))
    return socialTravel(s, actor, companion, destination);
  // A companion goes along when the trip brings its own want closer.
  const want = wantOf(s, companion);
  // A companion stays near its wanted item when the requester carries it.
  const stock = wantedItems(want).filter((id) => entityActive(s, id) || id === want.target);
  if (stock.some((id) => rootHolder(s, id) === actor)) return { accepted: true };
  const item = want?.kind === "item" && nearbyWantedItem(s, companion, want);
  const goal =
    want?.kind === "place"
      ? want.target
      : want?.kind === "person"
        ? s.actors[want.target]?.place
        : item && rootHolder(s, item) !== companion
          ? itemPlace(s, item)
          : item && want.step?.verb === "give"
            ? s.actors[want.step.to]?.place
            : item && ["eat", "bring"].includes(want.step?.verb)
              ? want.step.at
              : null;
  const distance = (from, to) => {
    const path = route(s, from, to);
    return path ? path.length - 1 : Infinity;
  };
  if (goal && (goal === destination || distance(destination, goal) < distance(here, goal)))
    return { accepted: true };
  // Trust two: they will travel with you (the ladder, wants-and-arcs.md).
  if (s.actors[companion].trust[actor] >= ACCOMPANY_TRUST) return { accepted: true };
  return socialTravel(s, actor, companion, destination);
}
