import { lastPlayerTalk } from "../conversation.mjs";
import forest from "../forest.json" with { type: "json" };
import { elysiumModelTalked, isElysiumModel, isElysiumModelToken, keepsElysiumToken } from "../elysium-models.mjs";
import { gateGuardIds, gatePost, kingTrusts } from "../gate-presence.mjs";
import { controlledByHuman, heldByHuman, humanAvatar, residentAvatar } from "../human-cast.mjs";
import { canLiftGuardShield, ownsGuardShield } from "../guard-shields.mjs";
import { canBorrowPondLamp } from "../pond-lamp-loan.mjs";
import { learnTold } from "../quest-learn.mjs";
import { askOffer } from "../offer-chance.mjs";
import { isDoomCard } from "./prophecy.mjs";
import { grievanceActive, knowsFact, questFactId } from "../knowledge.mjs";
import { keepReason } from "../life.mjs";
import { activeGrievances, giftDecision, resentment, socialTravel, tradeDecision, valueOf } from "../motives.mjs";
import { reservedItem, wantsWeavingSupply } from "../pack-items.mjs";
import { recitalContext } from "../pack-recital.mjs";
import { anchored, choiceText, entityActive, packActorIds, packDefinitions, packGiveChoice, packTalkChoice } from "../pack-registry.mjs";
import { hasTemperament } from "../pack-rules.mjs";
import { isNight } from "../level-tiers.mjs";
import { DAY_TURNS, needsEscort } from "../resident-home.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { questFor, toldWant } from "../talk-quest.mjs";
import { refusalWhy, revealed } from "../want-talk.mjs";
import { heldOf, knownActors as readKnownActors, matchesMeal, tradePayment, wantOf, wantedItems } from "../want.mjs";
import { takes } from "./arcana.mjs";
import { nameOf, things } from "./catalog.mjs";
import { keepsServing, declinesServing, learnsOffering, walkTogether, wantsSupper } from "./first-loaf.mjs";
import { nextStop } from "./shared-walk.mjs";
import { tableOf } from "./desire.mjs";
import { ACCOMPANY_TRUST, gainTrust, hostileByNature, trustedExample } from "./company.mjs";
import { hostile } from "./factions.mjs";
import { canSacrifice } from "./for-good.mjs";
import { homeOf } from "./home.mjs";
import { carried as carriedItems, itemPlace, loadOf, rootHolder } from "./items.mjs";
import { scyllaDirections, scyllaGuide } from "./lanes.mjs";
import { routeBetween as routeBetweenDefault } from "./routing.mjs";
import { keptByOffice, officePrice } from "./watch.mjs";
import { claimsOffice, crownCarried, heldCrown } from "./office.mjs";
import { claimsHeirloom } from "./heirloom.mjs";
import { relayTalkOpen } from "./talk-knowledge.mjs";

const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];
const burden = (s, actor) => carriedItems(s, actor, ids).length;
const keepsForGood = (id) => forest.people[id]?.keepsForGood === true;
const inStandoff = (s, actor) =>
  s.standoffs.some((c) => Object.hasOwn(c.resolve, actor));

const bundle = (s, item) => (s.items.cloth.holder === item ? [item, "cloth"] : [item]);
export const needed = (s, actor, item) =>
  bundle(s, item).some((id) => matchesMeal(wantOf(s, actor), id));
export function nearbyWantedItem(s, actor, want) {
  const stock = wantedItems(want).filter((id) => entityActive(s, id));
  return stock.find((id) => rootHolder(s, id) === actor) ??
    stock.find((id) => itemPlace(s, id) === s.actors[actor].place) ?? stock[0] ?? want.target;
}
// An away traveler's avatar is no one's to ask or trade with.
export const humanHeld = (s, id) =>
  controlledByHuman(s, id) || (residentAvatar(s, id) && heldByHuman(s, id));
export const safeAtHome = (s, id) =>
  Boolean(humanAvatar(id)) && s.actors[id].place === homeOf(id, s);
const guardedCrown = (s, owner, item, requester) =>
  crownCarried(s, owner, item) && !controlledByHuman(s, requester) && !claimsOffice(s, requester, item);
// Pip hands the Lamp back to any player who asks for it, so laying it at the
// pond to call the ship never leaves a traveller in the dark for good.
const lendsLamp = (s, owner, item, recipient) =>
  owner === "moth" && item === "lamp" && recipient !== null && controlledByHuman(s, recipient);
export function willingToGive(s, owner, item, recipient = null) {
  if (lendsLamp(s, owner, item, recipient)) return true;
  return (
    !humanHeld(s, owner) && !keepsServing(s, owner, item, recipient) &&
    recipient !== null &&
    !keepsElysiumToken(owner, item) &&
    !keptByOffice(s, owner, item) &&
    !heldCrown(s, owner, item) &&
    !guardedCrown(s, owner, item, recipient) &&
    !resentment(s, owner, recipient) && !hostile(s, owner, recipient) &&
    !needed(s, owner, item) &&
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
  if (heldCrown(s, other, receive) || guardedCrown(s, other, receive, actor)) return false;
  if (keptByOffice(s, other, receive))
    return !hostile(s, other, actor) && officePrice(other, give);
  return (
    !needed(s, other, receive) && !hostile(s, other, actor) &&
    (needed(s, other, give) || tradeDecision(s, actor, give, receive).accepted)
  );
}
export function canTrade(s, actor, give, receive, known = readKnownActors) {
  return (
    tradePossible(s, actor, give, receive, known) &&
    tradeWilling(s, actor, give, receive)
  );
}
const protectedGood = (s, id) => !entityActive(s, id) || isDoomCard(id) ||
  isElysiumModelToken(id) || reservedItem(s, id) || things[id]?.office;

export function askPrice(s, owner, viewer, item) {
  const want = s.actors[owner]?.want;
  if (want?.kind !== "item" || want.step || want.tag || !revealed(s, owner, want, viewer) ||
      s.items[item]?.holder !== owner || humanHeld(s, owner) || owner === viewer ||
      rootHolder(s, want.target) === owner || willingToGive(s, owner, item, viewer)) return null;
  const payment = tradePayment(s, owner);
  if ((payment && item !== payment) || protectedGood(s, item) || protectedGood(s, want.target) ||
      keepsElysiumToken(owner, item) || keepsServing(s, owner, item, viewer) || keepReason(s, owner, item) ||
      ownsGuardShield(owner, item) || ownsGuardShield(viewer, want.target) ||
      !canLiftGuardShield(s, viewer, item) || !tradeWilling(s, viewer, want.target, item)) return null;
  return want.target;
}

export function itemPrice(s, actor, item, legal, visible) {
  const owner = s.items[item]?.holder;
  if (!s.actors[owner] || actor === owner || humanHeld(s, owner) ||
      !visible(owner) || !visible(item) || protectedGood(s, item) ||
      keepReason(s, owner, item) || keepsServing(s, owner, item, actor) ||
      canBorrowPondLamp(s, actor, item, owner) || willingToGive(s, owner, item, actor)) return null;
  const price = askPrice(s, owner, actor, item);
  const offers = legal.filter(a => a.kind === "trade" && a.actor === actor &&
    a.target === owner && a.receive === item && visible(a.item) &&
    !protectedGood(s, a.item) && !keepReason(s, actor, a.item) &&
    tradeWilling(s, actor, a.item, item));
  const action = offers.find(a => a.item === price) ?? offers.sort((a, b) =>
    valueOf(s, actor, a.item) - valueOf(s, actor, b.item) || a.item.localeCompare(b.item))[0];
  if (action) return { face: "up", action };
  if (!legal.some(a => a.kind === "ask" && a.actor === actor && a.target === owner && a.item === item)) return null;
  const payment = price || ids.find(id => s.items[id]?.holder === s.actors[actor].place &&
    visible(id) && !protectedGood(s, id) && tradeWilling(s, actor, id, item));
  return payment ? { face: visible(payment) ? "locked" : "down", payment } : null;
}

const priceMemory = (s, owner, viewer, want) =>
  s.knowledge?.known?.[viewer]?.[questFactId(owner, want)];

export function quoteAsk(s, { actor, target, item }) {
  if (!controlledByHuman(s, actor) || !askPrice(s, target, actor, item)) return;
  const want = s.actors[target].want;
  learnTold(s, target, actor, want);
  const memory = priceMemory(s, target, actor, want);
  if (!memory) return;
  askOffer(s, actor, target);
  if (!tradePayment(s, target)) memory.quote = { item, since: want.since };
}

export function quotedPayment(s, owner, viewer) {
  const authored = tradePayment(s, owner);
  if (authored) return authored;
  const want = s.actors[owner]?.want;
  if (want?.kind !== "item") return null;
  const quote = priceMemory(s, owner, viewer, want)?.quote;
  return quote && quote.since === want.since && askPrice(s, owner, viewer, quote.item)
    ? quote.item : null;
}

export function copyQuote(s, owner, from, to) {
  const want = s.actors[owner]?.want;
  if (want?.kind !== "item") return;
  const quote = priceMemory(s, owner, from, want)?.quote;
  const memory = priceMemory(s, owner, to, want);
  if (memory && quote && quote.since === want.since && askPrice(s, owner, to, quote.item))
    memory.quote = { ...quote };
}

function giftWilling(s, item, recipient) {
  return (
    controlledByHuman(s, recipient) ||
    needed(s, recipient, item) || wantsWeavingSupply(s, recipient, item) ||
    claimsOffice(s, recipient, item) ||
    claimsHeirloom(s, recipient, item) ||
    valueOf(s, recipient, item) >= 2
  );
}
// Refusals commit a code on the play; the refuser's own line voices it.
export const REFUSAL_REASONS = ["grudge", "needs-it", "low-trust", "wants-something-else"];
export const REFUSED_VERBS = ["give", "trade", "ask", "accompany", "eat"];
const atOdds = (s, a, b) => hostile(s, a, b) || resentment(s, a, b) || resentment(s, b, a);
function readyToEat(s, actor, companion, item) {
  const want = wantOf(s, companion);
  if (controlledByHuman(s, companion)) return true;
  return (
    !residentAsleep(s, companion) && !declinesServing(s, actor, companion, item) &&
    !inStandoff(s, actor) &&
    !inStandoff(s, companion) &&
    s.peaceUntil[companion] <= s.turn &&
    ((s.actors[companion].trust?.[actor] || 0) > 0 || wantsSupper(s, actor, companion, item) ||
      tableOf(s, companion, item).length ||
      (want?.step?.verb === "eat" && want.step.with === actor &&
        (want.walk === undefined || (!nextStop(companion, want) &&
          want.step.at === s.actors[companion].place && matchesMeal(want, item)))))
  );
}
export function shareDecision(s, actor, companion, item) {
  return !atOdds(s, actor, companion) && readyToEat(s, actor, companion, item);
}
function mealGuests(s, actor, item) {
  const here = s.actors[actor].place;
  return actorIds.filter(id => id !== actor && s.actors[id]?.place === here && entityActive(s, id) &&
    !controlledByHuman(s, id) && s.actors[id].fate?.state !== "shade" && readyToEat(s, actor, id, item));
}
export const SUPPER_WAIT = "Settle the quarrel or eat elsewhere.";
export function mealConflict(s, actor, item) {
  if (!controlledByHuman(s, actor)) return null;
  const diners = [actor, ...mealGuests(s, actor, item)];
  for (let i = 1; i < diners.length; i++)
    for (let j = 0; j < i; j++)
      if (atOdds(s, diners[i], diners[j])) return [diners[i], diners[j]];
  return null;
}
export function mealDecision(s, a, witnesses, text) {
  // A meal offered from one player to another is always shared, so two
  // players who fell out can make up.
  const players = a.target && controlledByHuman(s, a.actor) && controlledByHuman(s, a.target);
  const requestAccepted = Boolean(a.target && (players || shareDecision(s, a.actor, a.target, a.item)));
  const refusal = a.target && !requestAccepted ? refusalReason(s, a) : null;
  if (refusal) text = `${text.replace(/\.$/u, "")}? ${nameOf(a.target)} declines.`;
  const sharedWith = !a.target && controlledByHuman(s, a.actor)
    ? mealGuests(s, a.actor, a.item).filter(id => witnesses.includes(id))
    : requestAccepted ? tableOf(s, a.target, a.item).filter(id => id !== a.actor && id !== a.target && witnesses.includes(id)) : [];
  const names = sharedWith.map(nameOf);
  if (names.length) {
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    text += ` ${list} ${names.length > 1 ? "share" : "shares"} it.`;
  }
  return { requestAccepted, refusal, sharedWith, text };
}
export function acquaintOnTalk(s, actor, target) {
  if (!actor || !target || actor === target) return;
  if (humanAvatar(actor) || humanAvatar(target)) return;
  const recipient = s.actors?.[target];
  if (!recipient?.trust || (recipient.trust[actor] ?? 0) > 0) return;
  if (recipient.fate?.state === "shade" || atOdds(s, target, actor)) return;
  if (activeGrievances(s, actor).length) return;
  if (hostileByNature(actor) || hostileByNature(target)) return;
  const want = wantOf(s, actor);
  if (want?.kind === "item" && rootHolder(s, want.target) === target &&
      (want.refusals > 0 || things[want.target]?.office || things[want.target]?.requires?.length))
    return;
  if ((s.log || []).some((e) => e.kind === "action" && e.actorId === actor &&
      e.targetId === target && e.accepted === false && s.turn - e.turn <= 4)) return;
  gainTrust(s, target, actor);
}
export function reflectOnGifts(s) {
  const latest = new Map();
  for (const records of Object.values(s.placeMemory || {}))
    for (const e of records) {
      if (e.verb !== "give" || !e.example || e.turn < s.turn - DAY_TURNS || e.turn >= s.turn) continue;
      const [giver, recipient] = e.example;
      for (const id of e.witnesses) {
        if (id === giver || id === recipient || !s.actors[id] || heldByHuman(s, id)) continue;
        if ((latest.get(id)?.seq ?? 0) < e.seq) latest.set(id, e);
      }
    }
  for (const [id, e] of latest) {
    const [giver] = e.example;
    if (s.motives?.grievances[id]?.some(g => g.other === giver && grievanceActive(s, g))) continue;
    gainTrust(s, id, giver);
  }
}
export function learnedSharing(s, actor, meal, actions, canExecute) {
  if (meal.kind !== "eat" || meal.target || heldByHuman(s, actor)) return;
  const model = Object.values(s.placeMemory || {}).some(records => records.some(e =>
    e.verb === "eat" && e.example && e.turn < s.turn &&
    trustedExample(s, actor, e.example[0], e.witnesses) && !atOdds(s, actor, e.example[0])));
  if (!model) return;
  return actions.find(a => a.kind === "eat" && a.item === meal.item && a.target &&
    !heldByHuman(s, a.target) && shareDecision(s, actor, a.target, a.item) &&
    !priorRefusal(s, actor, a) && (!canExecute || canExecute(a)));
}
// Two players who fell out make up with a gift or a shared meal: each
// trusts the other at least enough to guard rather than strike them again.
export function mendPlayers(s, one, others) {
  if (!controlledByHuman(s, one)) return;
  for (const other of others)
    if (other !== one && controlledByHuman(s, other))
      for (const [a, b] of [[one, other], [other, one]])
        if (s.actors[a]?.trust && (s.actors[a].trust[b] ?? 0) < 1) s.actors[a].trust[b] = 1;
}
export function shareTrust(s, host, invited, sharedWith) {
  mendPlayers(s, host, invited ? [invited] : sharedWith);
  if (invited && controlledByHuman(s, invited)) return;
  const diners = invited ? [host, invited] : [host, ...sharedWith];
  for (const a of diners)
    for (const b of diners)
      if (a !== b) gainTrust(s, a, b);
}
export function refusalReason(s, a) {
  const other = a.kind === "trade" ? s.items[a.receive].holder : a.target;
  if (resentment(s, other, a.actor) || hostile(s, other, a.actor) || (a.kind === "eat" && resentment(s, a.actor, other))) return "grudge";
  if (a.kind === "trade" && (needed(s, other, a.receive) || keptByOffice(s, other, a.receive) || heldCrown(s, other, a.receive) || guardedCrown(s, other, a.receive, a.actor)))
    return "needs-it";
  if (
    a.kind === "ask" &&
    (needed(s, other, a.item) || keepReason(s, other, a.item) || keptByOffice(s, other, a.item) || heldCrown(s, other, a.item) || guardedCrown(s, other, a.item, a.actor))
  )
    return "needs-it";
  if ((a.kind === "ask" || a.kind === "eat") && (s.actors[other]?.trust?.[a.actor] || 0) <= 0)
    return "low-trust";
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
    return !hostile(s, a.actor, a.target) && (residentAsleep(s, a.target) || giftWilling(s, a.item, a.target) || learnsOffering(s, a.actor, a.item, a.target));
  if (a.kind === "trade") return tradeWilling(s, a.actor, a.item, a.receive);
  return true;
}
// A joint trip follows the invited avatar's current target hands.
export function accompanyDecision(s, actor, companion, destination, _routeApproved = false, route = routeBetweenDefault) {
  const here = s.actors[companion].place;
  if (inStandoff(s, actor) || inStandoff(s, companion) || hostile(s, actor, companion))
    return { accepted: false, reason: "wants-something-else" };
  if (resentment(s, companion, actor))
    return socialTravel(s, actor, companion, destination);
  const want = wantOf(s, companion);
  const requestedPlace = want?.kind === "place" && !want.step && want.target === destination;
  if (s.peaceUntil[companion] > s.turn && !requestedPlace)
    return { accepted: false, reason: "wants-something-else" };
  if (walkTogether(s, actor, companion, destination)) return { accepted: true };
  if (
    needsEscort(companion) &&
    (s.actors[companion].talked?.includes(actor) ||
      s.actors[actor]?.talked?.includes(companion) ||
      (s.actors[companion].trust?.[actor] ?? 0) > 0)
  )
    return { accepted: true };
  // A companion goes along when the trip brings its own want closer.
  // A companion stays near its wanted item when the requester carries it.
  const stock = wantedItems(want).filter((id) => entityActive(s, id) || id === want.target);
  if (stock.some((id) => rootHolder(s, id) === actor)) return { accepted: true };
  const item = want?.kind === "item" && nearbyWantedItem(s, companion, want);
  const goal = nextStop(companion, want) ?? (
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
              : null);
  const traveler = s.items.lamp?.holder === companion ? companion : actor;
  const distance = (from, to) => {
    const path = route(s, from, to, isNight(s) ? traveler : null);
    return path ? path.length - 1 : Infinity;
  };
  if (goal && (goal === destination || distance(destination, goal) < distance(here, goal)))
    return { accepted: true };
  // Trust two: they will travel with you (the ladder, wants-and-arcs.md).
  const trust = s.actors[companion].trust[actor] ?? 0;
  if (trust >= ACCOMPANY_TRUST || (anchored(companion, s) && trust > 0)) return { accepted: true };
  return socialTravel(s, actor, companion, destination);
}

function matchesRefusedAction(entry, actor, action) {
  if (
    entry.generated ||
    entry.kind !== "action" ||
    entry.accepted !== false ||
    entry.actorId !== actor ||
    entry.verb !== action.kind ||
    entry.targetId !== action.target
  )
    return false;
  if (action.kind === "trade")
    return entry.itemId === action.item && entry.receiveId === action.receive;
  if (action.kind === "accompany")
    return entry.destinationId === action.destination;
  return entry.itemId === action.item;
}

function actionAcceptedNow(world, actor, action) {
  const play = { ...action, actor };
  if (action.kind === "ask")
    return willingToGive(world, action.target, action.item, actor);
  if (action.kind === "give")
    return (
      Boolean(packGiveChoice(world, play, { turn: world.turn })) ||
      expects(world, play)
    );
  if (action.kind === "trade") return expects(world, play);
  if (action.kind === "accompany")
    return accompanyDecision(world, actor, action.target, action.destination)
      .accepted;
  if (action.kind === "eat") return shareDecision(world, actor, action.target, action.item);
  return false;
}

function currentRefusal(world, actor, action) {
  const play = { ...action, actor };
  if (action.kind === "accompany") {
    const decision = accompanyDecision(
      world,
      actor,
      action.target,
      action.destination,
    );
    const reason = decision.reason || "wants-something-else";
    return { reason, ...saidWant(world, play, reason) };
  }
  const reason = refusalReason(world, play);
  return { reason, ...saidWant(world, play, reason) };
}

export function heardLine(world, actor, target, told) {
  const choice = packDefinitions.find((p) => p.id === told.packId)?.choices?.find((c) => c.id === told.choiceId);
  if (!choice || choice.effects?.length || told.topicId) return false;
  const line = choiceText(choice, actor);
  return (world.log || []).some((e) => !e.generated && e.verb === "talk" &&
    e.actorId === actor && e.targetId === target && e.text?.startsWith(line));
}

function freshPackTalk(world, actor, target, entry, stackOnly) {
  const told = packTalkChoice(world, { actor, target }, { turn: world.turn });
  if (!told || (stackOnly && told.recap)) return false;
  if (told.replyText)
    return !(world.log || []).some(
      (e) =>
        !e.generated &&
        e.verb === "talk" &&
        e.actorId === actor &&
        e.targetId === target &&
        e.text === told.replyText,
    );
  if (told.topicId)
    return (
      !knowsFact(world, actor, told.topicId) &&
      !(world.knowledge?.pending || []).some(
        (p) =>
          p.factId === told.topicId &&
          p.speaker === target &&
          p.listener === actor &&
          (!entry || p.eventSeq === entry.seq),
      )
    );
  const pack = packDefinitions.find((p) => p.id === told.packId);
  const choice = pack?.choices?.find((c) => c.id === told.choiceId);
  return Boolean(choice?.effects?.length);
}

function talkOpen(world, actor, target, here, entry, stackOnly = false) {
  if (
    (!stackOnly && humanAvatar(target)) ||
    target === "listener" ||
    (!stackOnly && residentAsleep(world, target)) ||
    (hasTemperament(target) && !world.actors[target]?.awake) ||
    (world.actors[target]?.fate?.state === "shade" && !world.actors[target].fate.heard) ||
    (isElysiumModel(target) && !elysiumModelTalked(world, target)) ||
    (gatePost(here) &&
      gateGuardIds().includes(target) &&
      !(world.gateOpen?.[here] || []).includes(actor) &&
      kingTrusts(world, target, actor)) ||
    freshPackTalk(world, actor, target, entry, stackOnly) ||
    relayTalkOpen(world, actor, target, stackOnly) ||
    Boolean(entry &&
      recitalContext(world, packDefinitions, target)?.stanzas?.some(
        (s) => s.turn > entry.turn,
      ),
    ) ||
    Boolean(scyllaGuide(target) && scyllaDirections(world, target, actor))
  )
    return true;
  const want =
    world.actors[target]?.want ?? world.actors[target]?.completedQuest?.want;
  if (
    want &&
    !toldWant(world, actor, target) &&
    revealed(world, target, want, actor) &&
    questFor(world, target, want)
  )
    return true;
  if (
    want?.kind === "person" &&
    want.target === actor &&
    (!want.step || want.step.verb === "talk")
  )
    return true;
  if (
    heldOf(world.actors[actor]).some(
      (w) =>
        w.kind === "person" &&
        w.target === target &&
        (!w.step || w.step.verb === "talk"),
    )
  )
    return true;
  return packDefinitions.some(
    (pack) =>
      pack.id === "greek-drama" &&
      (pack.topics || []).some(
        (t) =>
          t.speaker === target &&
          t.choiceId?.startsWith("greek-ajax-") &&
          Object.hasOwn(world.packs?.[pack.id]?.receipts || {}, t.choiceId) &&
          !knowsFact(world, actor, t.id),
      ),
  );
}

function priorTalk(world, actor, target) {
  const here = world.actors[actor]?.place;
  if (!here || world.actors[target]?.place !== here) return "";
  const entry = lastTalk(world, actor, target);
  if (!entry || entry.locationId !== here) return "";
  if (Math.floor(world.turn / DAY_TURNS) > Math.floor(entry.turn / DAY_TURNS))
    return "";
  if (talkNews(world, actor, target, entry)) return "";
  const who = nameOf(target).replace(/^The /u, "the ");
  return `${nameOf(actor)} has already spoken to ${who}.`;
}

const lastTalk = (world, actor, target) => (world.log || []).findLast(
  (e) =>
    !e.generated &&
    e.kind === "action" &&
    e.verb === "talk" &&
    e.actorId === actor &&
    e.targetId === target,
);

// News since actor last talked with target; a place or day alone isn't news.
export function somethingToSay(world, actor, target, stackOnly = false) {
  const entry = lastTalk(world, actor, target) ?? lastPlayerTalk(world, actor, target);
  if (!entry && !controlledByHuman(world, actor)) return true;
  const here = world.actors[actor]?.place;
  if (talkOpen(world, actor, target, here, entry, stackOnly)) return true;
  return Boolean(!stackOnly && entry && (world.log || []).some((e) =>
    !e.generated && e.seq > entry.seq && e.actorId === target && e.fromLocationId &&
    e.fromLocationId !== e.locationId && e.locationId === here && here !== entry.locationId));
}

function talkNews(world, actor, target, entry) {
  const here = world.actors[actor]?.place;
  if (talkOpen(world, actor, target, here, entry)) return true;
  const want =
    world.actors[target]?.want ?? world.actors[target]?.completedQuest?.want;
  if (want?.since > entry.turn) return true;
  const freshFact = [actor, target].some((who) =>
    Object.values(world.knowledge?.known?.[who] || {}).some(
      (m) => m.learnedTurn > entry.turn,
    ),
  );
  if (freshFact) return true;
  return (world.log || []).some(
    (e) =>
      !e.generated &&
      e.seq > entry.seq &&
      ((e.fromLocationId &&
        e.fromLocationId !== e.locationId &&
        (e.actorId === actor || e.actorId === target)) ||
        (e.verb === "want_met" &&
          [e.actorId, e.ownerId].some((id) => id === actor || id === target)) ||
        (e.accepted !== false &&
          [
            "give",
            "trade",
            "accept",
            "assist",
            "help",
            "ask",
            "accompany",
            "eat",
            "choose",
            "attack",
            "threaten",
            "bury",
            "craft",
          ].includes(e.verb) &&
          ([e.actorId, e.targetId].includes(target) ||
            (e.verb === "craft" && e.locationId === here)))),
  );
}

export function priorRefusal(world, actor, action) {
  if (!world || !actor || !action || !action.target) return "";
  if (action.kind === "talk") return priorTalk(world, actor, action.target);
  if (!REFUSED_VERBS.includes(action.kind)) return "";
  const entry = (world.log || []).findLast((e) =>
    matchesRefusedAction(e, actor, action),
  );
  if (!entry) return "";
  if (entry.locationId !== world.actors[actor]?.place) return "";
  if (actionAcceptedNow(world, actor, action)) return "";
  const changed = (world.log || []).some(
    (e) =>
      !e.generated &&
      e.seq > entry.seq &&
      ((e.verb === "want_met" &&
        (e.actorId === action.target || e.ownerId === action.target)) ||
        ((e.verb === "give" || e.verb === "trade") &&
          e.accepted === true &&
          [e.actorId, e.targetId].includes(actor) &&
          [e.actorId, e.targetId].includes(action.target))),
  );
  if (changed) return "";
  const now = currentRefusal(world, actor, action);
  return refusalWhy({ actorId: actor, targetId: action.target, ...now }, nameOf);
}
