import { recordElysiumEncounter, withElysiumPortraits } from "./elysium-models.mjs";
import { wantWords } from "./world/want-words.mjs";
import { validLampRoomFuel } from "./lamp-room-fuel.mjs";
import { recordFirstLoaf } from "./world/first-loaf.mjs";
import { beginWalk } from "./world/shared-walk.mjs";
import { settleLamp } from "./lamp-state.mjs";
import { refuelCarried, settleCarriedFuel } from "./lamp-refuel.mjs";
import { hearShade, recordConversation, settleCompany } from "./conversation.mjs";
import { recordPublicKnowledge, talkKnowledge } from "./world/talk-knowledge.mjs";
export { applyTalkDisclosure } from "./world/talk-knowledge.mjs";
import { pressureBeforeGive } from "./handover.mjs";
import { upgradeLoaded } from "./loaded-world.mjs";
import { recordLearning, beginLearning } from "./learning.mjs";
import { arriveRecitals } from "./pack-recital.mjs";
import { meetHidden } from "./hidden-avatar.mjs";
import {
  currentActor,
  humanAvatar,
  humanAvatarIds,
  controlledByHuman,
  humanPresent,
  sharedEnabled,
  heldByHuman,
  residentAvatar,
  unplayedAvatar,
  awayAvatar,
} from "./human-cast.mjs";
export {
  currentActor,
  humanAvatar,
  humanAvatarIds,
  controlledByHuman,
  humanPresent,
  roomHumanCount,
} from "./human-cast.mjs";
export { newTable, applyTable, canVisit, itemPlace as sharedItemPlace } from "./shared-rules.mjs";
import { resentment, valueOf, recordReaction, repairAnswer, closeRepaired } from "./motives.mjs";
import { learnWalk } from "./roaming-routes.mjs";
import { rememberEvent } from "./memory.mjs";
import { changeWatchHolder, settleWatchWants } from "./world/watch.mjs";
import { activeWeapon, applyHeldChoice, handSnapshot, settleHeldItems } from "./held-item.mjs";
import { witnessRepair } from "./knowledge.mjs";
import { readBook, residentRead, settleClaims } from "./claims.mjs";
import { takeUpHelp } from "./world/help-cards.mjs";
import {
  completeBoxQuest, dropQuest,
  holdQuest,
  heldOf,
  releaseQuest,
  sameQuest,
  settleHomeLevels,
  wantKey,
  staleWants,
  travels,
  settleWants,
  settleLost,
  meetsItemWant,
  refuseWant,
  reviseStalledWants,
  fillWants,
} from "./want.mjs";
import { pruneTalkQuests, questFor, talkQuest } from "./talk-quest.mjs";
import {
  breakTrust,
  fadeTrust,
  gainTrust,
} from "./world/company.mjs";
import {
  installLife,
  recordLifeAction,
} from "./life.mjs";
import {
  entityActive,
  applyPackChoice,
  applyMeetingChoices,
  applyHoldChoices,
  packWaitChoice,
  applyDeparture,
  packTalkChoice,
  choiceText,
  packPeople,
  packActorIds,
  packDefinitions,
  isPackActor,
  transports,
  neverBack,
  packOf,
} from "./pack-registry.mjs";
import { authoredWant } from "./want-talk.mjs";
import { dailyRumours, dayOf, noteRumours } from "./world/rumours.mjs";
import {
  markCrossed,
  beginRound,
  endRound,
  soundFixture,
  wakeByVoice,
  disturb,
  calm,
  runHash,
} from "./pack-rules.mjs";
import { settleCrossingUnlocks, completionWords } from "./quest-call.mjs";
import { canBorrowPondLamp, owedPondLamp, returnsPondLamp } from "./pond-lamp-loan.mjs";
import {
  moveTransport,
  waitForTransport,
  setCourse,
  sailTransports,
  transportPlace,
} from "./pack-transport.mjs";
import { settleVisitSpeech } from "./visit-speech.mjs";
import { togglePack } from "./pack-toggle.mjs";
import {
  consume,
  settleCrafting,
  settleItemCycle,
  settleSealedItems,
  settleVoyageCargo,
  reservedItem,
} from "./pack-items.mjs";
import forest from "./forest.json" with { type: "json" };
import { BOARDY } from "./boardyai.mjs";
import {
  wanders,
  rangeTest,
  lifeDataProblems,
} from "./resident-home.mjs";
import { residentAsleep } from "./resident-sleep.mjs";
import {
  dwellRule,
  startAttend,
  startDwell as startDwellNow,
} from "./world/dwell.mjs";
const startDwell = (s, id) => dwellRule.on && startDwellNow(s, id);
import {
  guardOf,
  openGateOnTalk,
  settleGuards,
} from "./resident-guard.mjs";
// Authored forest data and mounted packs share the same rule path.
import {
  places,
  sanctuaries,
  people,
  things,
  nameOf,
  ownName,
  theName,
} from "./world/catalog.mjs";
export { places, sanctuaries, people, things, nameOf };
const homeGates = forest.homeGates;
const lifeProblems = lifeDataProblems(places, people);
if (lifeProblems.length)
  throw new Error(`Invalid world life data: ${lifeProblems.join("; ")}`);
export const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];
const placeIds = Object.keys(places);
const entityIds = new Set([...actorIds, ...ids, ...placeIds]);
import { cutFate, madStrikes, settleFateCards } from "./world/fate-cards.mjs";
import { createWorld, seedRun } from "./world/create.mjs";
import { acceptAuthoredGift, applyPackHookAction, dropAtPlace, runPackKeptGiveHooks, runPackTalkHooks, settlePackAfterExits, settlePackBeforeGuards, settlePackBeforeHeld } from "./world/pack-hooks.mjs";
import { elysiumRefusalText, elysiumTalkTarget, elysiumTokenPortraitTarget, scatterElysiumToken as scatterElysiumTokenIn } from "./world/elysium-travel.mjs";
export { createWorld, seedRun };
import { installPacks, installRouteKnowledge } from "./world/install.mjs";
export { installPacks, installRouteKnowledge };
import {
  rootHolder,
  itemPlace,
  carried as carriedItems,
  shining,
} from "./world/items.mjs";
export { rootHolder, itemPlace, shining };
export const carried = (s, actor) => carriedItems(s, actor, ids);
import { reflectionOpen, senses, sensesFor } from "./world/senses.mjs";
export { reflectionOpen, senses, sensesFor };
import { arriveByRoad, placeText, exits, sealedWays, visibleExits } from "./world/geography.mjs";
export { placeText, exits, sealedWays };
import { atticInterior, movesTo, reachable } from "./world/routing.mjs";
export { atticInterior, movesTo };
import { boxIdOpen, creditOpened } from "./world/boxes.mjs";
import {
  acceptTarot, arcanaLevel, discardTarot,
  dreamCard,
  acceptHolderTarot, tarotFinalReflection,
  settleArcana,
} from "./world/arcana.mjs";
import { homeOf, restsAt } from "./world/home.mjs";
import {
  boxOffer, acceptCurse, acceptQuestOffer, freshBoxQuest,
  placeOffer, lockedOffer, questOffers, residentOffer, residentOffers,
} from "./world/offers.mjs";
import { lapseOffer } from "./offer-chance.mjs";
import { changeAssist, checkAssist, settleLevelQuest } from "./world/level-quest.mjs";
import { recordMinors } from "./world/minor-chart.mjs";
import { rememberArcs } from "./world/arc-memory.mjs";
import { respectSpace } from "./world/aftermath.mjs";
import { settleGrievance } from "./world/grievance-response.mjs";
import { settleGiftChoice } from "./world/quest-dependencies.mjs";
import { settlePlaceCards } from "./quest-deck.mjs";
import { settleEcosystem } from "./world/ecosystem.mjs";
import { giveUpForGood, goneSince } from "./world/for-good.mjs";
import { buryShade, burialErrand, burialWithheld, hearShades } from "./world/burial.mjs";
import { ensurePolynicesRitual } from "./world/polynices-ritual.mjs";
import { deliverAjaxOffering, settleAjaxBurial } from "./world/ajax-grave.mjs";
import { darkSleepAmbush, scatterOffering, settleGraveObols } from "./world/wilderness.mjs";
import { scatterTheDead } from "./world/death-scatter.mjs";
import { turnOnScapegoat } from "./world/scapegoat.mjs";
import { guestHarmed, officesFall } from "./world/office.mjs";
import { settleGuardShields, shieldlessGuardId } from "./guard-shields.mjs";
import { weaponProfile } from "./world/bow.mjs";
import { settleStops, unmetAt } from "./world/stops.mjs";
export { boxOffer, lockedOffer, placeOffer, questOffers, residentOffer, residentOffers };
export { boxesAt, boxOpen, boxWant, shutBoxesAt } from "./world/boxes.mjs";
import {
  baseExits,
  settleStationExits,
} from "./world/station.mjs";
export { settleStationExits };
import {
  GENERATED_LOG_LIMIT,
  LOG_LIMIT,
  SLEEP_TURNS,
  openingPlace,
  validateWorld,
} from "./world/validate.mjs";
export { GENERATED_LOG_LIMIT, LOG_LIMIT, validateWorld };
import {
  canTrade,
  canUse,
  isOffstage,
  keepsForGood,
  knownActors,
  legalActions,
  matchingActions,
  tradePossible,
} from "./world/legal-actions.mjs";
export { canTrade, canUse, knownActors, legalActions, matchingActions, tradePossible };
import {
  plan,
  prepareResidentLamp,
  routeBetween,
} from "./world/plan.mjs";
export { plan };
function meetPackCast(s, player) {
  for (const [id, a] of Object.entries(packPeople))
    if (entityActive(s, id) && s.actors[id].place === s.actors[player].place)
      s.packs[a.packId].met && (s.packs[a.packId].met[id] ??= s.turn);
}
function meetCast(s) {
  const player = currentActor(s);
  meetPackCast(s, player);
  if (controlledByHuman(s, player))
    applyMeetingChoices(s, player, Object.keys(places));
  // Arrival can awaken a resident through a meeting choice. Record that
  // encounter before the opening ledger sees the newly active resident too.
  meetPackCast(s, player);
  if (!s.opening || (player !== "vale" && !s.opening.crossed)) return;
  // The pond crosses the opening, as does leaving its home another way (a
  // scarf's stair down to the forest cottage); Vale still meets people one
  // by one after either.
  if (
    player === "vale" &&
    (s.actors.vale.place === "pond" || !openingPlace(s.actors.vale.place))
  )
    s.opening.crossed = true;
  if (!s.opening.crossed) return;
  for (const id of actorIds)
    if (
      entityActive(s, id) &&
      s.actors[id].place === s.actors[player].place &&
      s.opening.met[id] === undefined
    )
      s.opening.met[id] = s.turn;
}
export const wantText = (want) => wantWords(want);
import {
  REFUSAL_REASONS, REFUSED_VERBS, accompanyDecision as accompanyDecisionIn,
  acquaintOnTalk, expects, nearbyWantedItem, needed, priorRefusal, refusalReason, saidWant, mealDecision, mendPlayers, shareTrust,
  quoteAsk, tradeWilling, reflectOnGifts, willingToGive,
} from "./world/social.mjs";
export { REFUSAL_REASONS, REFUSED_VERBS, expects, priorRefusal, willingToGive };
export const accompanyDecision = (s, actor, companion, destination, routeApproved = false) =>
  accompanyDecisionIn(s, actor, companion, destination, routeApproved, routeBetween);
export { homeOf };
export { questPlan } from "./world/quest-plan.mjs";
// Avatars that became residents of a shared world (#1846) take a want at once.
export const fillSeatWants = (s) => fillWants(s, wantAPI(s), true);
export function wantAPI(s, resolver) {
  return {
    resolver,
    carried: (actor) => carried(s, actor),
    rootHolder: (item) => rootHolder(s, item),
    valueOf: (actor, item) => !controlledByHuman(s, actor) && reservedItem(s, item)
      ? 1 : valueOf(s, actor, item),
    // A resident holding the item directly would give it, or take something
    // the actor carries in trade. A human holder or a nested item may yet.
    obtainable: (actor, item) => {
      const owner = s.items[item].holder;
      return (
        !actorIds.includes(owner) ||
        controlledByHuman(s, owner) ||
        willingToGive(s, owner, item, actor) ||
        carried(s, actor).some(
          (give) => give !== item && tradeWilling(s, actor, give, item),
        )
      );
    },
    reachable: (actor) => reachable(s, actor, rangeTest(s, actor)),
    // The body may lie past a path that opens with the Lamp raised or lowered.
    burialErrand: (actor) => {
      const reach = new Set(reachable(s, actor, rangeTest(s, actor)));
      if (s.items.lamp?.holder === actor)
        for (const heldItem of [null, "lamp"]) {
          const probe = { ...s, actors: { ...s.actors, [actor]: { ...s.actors[actor], heldItem } },
            items: { ...s.items, lamp: { ...s.items.lamp } } };
          settleLamp(probe);
          for (const place of reachable(probe, actor, rangeTest(probe, actor))) reach.add(place);
        }
      return burialErrand(s, actor, [...reach]);
    },
    rangeTest: (actor) => rangeTest(s, actor),
    wanders: (actor) => wanders(s, actor),
    metTurn: (id) => {
      const met = packOf(id) ? s.packs?.[packOf(id).id]?.met : s.opening?.met;
      return met ? met[id] : 0;
    },
    home: (id) => homeOf(id, s),
    active: (id) => entityActive(s, id),
    sanctuaries,
    restsAt,
    worldOf: (id) => packOf(id)?.id ?? "hub",
    gone: (id) => neverBack(s, id),
    kindOf: (id) =>
      Object.hasOwn(s.items, id) ? "item" : Object.hasOwn(s.actors, id) ? "person" : Object.hasOwn(places, id) ? "place" : null,
    thick: authoredWant,
    player: (id) => id === currentActor(s) || heldByHuman(s, id),
    dreamCard: (actor) => dreamCard(s, actor),
    card: (owner, want) => questFor(s, owner, want),
    levelUp: (id) => addLog(s, "World", `${nameOf(id)} reaches level ${arcanaLevel(s, id)}.`, {
      kind: "narration", actorId: id, cast: [id], witnesses: [id], consequence: true, levelUp: true,
    }),
    log: (actor, want, owner) =>
      addLog(
        s,
        "World",
        completionWords(actor, want, owner),
        {
          kind: "narration",
          actorId: actor,
          verb: "want_met",
          ...(entityIds.has(owner) ? { ownerId: owner } : {}),
          wantMet: { kind: want.kind, target: want.target },
          wantKey: wantKey(actor, want),
          ...(want.kind === "item" ? { itemId: want.target } : {}),
          ...(want.kind === "person" ? { targetId: want.target } : {}),
        },
      ),
    lost: (actor, card, by) =>
      addLog(
        s,
        "World",
        by
          ? `${nameOf(actor)} wanted ${nameOf(card)}, and ${nameOf(by)} lost it for good.`
          : `${nameOf(actor)} wanted ${nameOf(card)}, and it is gone for good.`,
        {
          kind: "narration",
          actorId: actor,
          entityId: card,
          cast: [actor],
          witnesses: [actor],
          consequence: true,
        },
      ),
  };
}
// Who can meet a want this turn: the cast that acts and the people it met.
// Pack residents join only when they act or are spoken to, so a resident
// already at its wanted place does not fill the history unseen.
function wantActors(s, extra = []) {
  return [
    ...new Set([
      ...actorIds.filter(
        (id) =>
          travels(id, s) &&
          entityActive(s, id) &&
          (!controlledByHuman(s, id) || humanPresent(s, id)),
      ),
      ...extra,
    ]),
  ].filter((id) => s.actors[id] && entityActive(s, id));
}
export function addLog(s, speaker, text, detail = {}) {
  const actorId =
    detail.actorId ?? actorIds.find((id) => nameOf(id) === speaker) ?? null;
  const locationId =
    detail.locationId || s.actors[actorId || currentActor(s)].place;
  if (s.eventSeq === undefined) {
    s.log.forEach((entry, index) => {
      entry.seq = index + 1;
    });
    s.eventSeq = s.log.length;
  }
  s.eventSeq += 1;
  s.log.push({
    seq: s.eventSeq,
    turn: s.turn,
    speaker,
    text,
    kind:
      detail.kind ||
      (speaker === "You" ? "input" : actorId ? "dialogue" : "narration"),
    actorId,
    locationId,
    cast: knownActors(s, locationId).filter((id) => !controlledByHuman(s, id) || humanPresent(s, id)),
    items: ids
      .filter((id) => itemPlace(s, id) === locationId && entityActive(s, id))
      .map((id) => {
        const { history, ...item } = s.items[id];
        return { id, ...item };
      }),
    light: shining(s) && itemPlace(s, "lamp") === locationId,
    ...detail,
  });
  const entry = s.log.at(-1);
  recordElysiumEncounter(s, entry, installLife);
  if (
    !entry.generated &&
    entry.actorId === currentActor(s) &&
    entry.fromLocationId &&
    entry.fromLocationId !== entry.locationId &&
    (["move", "retreat", "sent-home", "expedition"].includes(entry.verb) ||
      (entry.verb === "accompany" && entry.accepted))
  )
    s.arrival = {
      seq: entry.seq,
      fromLocationId: entry.fromLocationId,
      locationId: entry.locationId,
    };
  rememberEvent(s, entry);
  recordPublicKnowledge(s, entry);
  if (!isOffstage()) trimLog(s);
}

import { laneTalkFacts, laneFact, tellBerthLane } from "./world/lanes.mjs";
export { laneTalkFacts, laneFact };

function trimLog(s) {
  const authoritative = () => s.log.filter((entry) => !entry.generated).length;
  while (authoritative() > LOG_LIMIT) {
    // Keep scene beats when commands fill the history. Retain the latest event.
    const last = s.log.findLastIndex((entry) => !entry.generated);
    const hint = s.log.findIndex(
      (entry, index) =>
        !entry.generated &&
        index < last &&
        ["input", "hint"].includes(entry.kind),
    );
    s.log.splice(
      hint >= 0 ? hint : s.log.findIndex((entry) => !entry.generated),
      1,
    );
  }
  // Generated words older than every remaining event have no scene to join.
  while (
    s.log.filter((entry) => entry.generated).length > GENERATED_LOG_LIMIT ||
    s.log[0]?.generated
  )
    s.log.splice(
      s.log.findIndex((entry) => entry.generated),
      1,
    );
}
function remember(s, item, text) {
  s.items[item].history.push(`Turn ${s.turn}: ${text}`);
  s.items[item].history = s.items[item].history.slice(-12);
}
function transfer(s, item, holder, text, yielded = false) {
  changeWatchHolder(s, item, holder, yielded);
  s.items[item].holder = holder;
  if (item === "lamp" && holder === "moth" && owedPondLamp(s)) s.pondLampLoan.returnedTurn = s.turn;
  remember(s, item, text);
}
function scatterElysiumToken(s, actor) {
  scatterElysiumTokenIn(s, actor, { transfer, addLog });
}
// Hand selection is quiet, but every dependent light/gate fact is atomic.
export function holdChoice(s, actor, choice) {
  const before = structuredClone(s);
  applyHeldChoice(s, actor, choice);
  settleLamp(s);
  refuelCarried(s, addLog);
  settleHeldItems(s);
  settleLamp(s);
  settleCrossingUnlocks(s, sensesFor(s));
  creditOpened(before, s, actor, (id, box) => completeBoxQuest(s, id, box, wantAPI(s), freshBoxQuest(before, box, id)));
  dropOpenedBoxQuests(s);
  wakeSleepers(s, before, [], { addLog, wantAPI });
  settleArcana(s, actor, before.eventSeq ?? before.log.length, (text, detail) =>
    addLog(s, "World", text, detail),
  );
  settleSealedItems(s, nameOf, (text, locationId) =>
    addLog(s, "World", text, { kind: "narration", locationId }),
  );
  settleStationExits(s);
  settleFateCards(s, before);
  settleGuardService(s, before, actor);
  validateWorld(s);
}
import {
  DEFEATS_TO_SEND_HOME, closeStandoff, eatInFight, markRoundPlay,
  fightersOf, opponentOf, outranks, resolveAttack, settleStandoffs as settleStandoffsIn,
  standoffFor, strikeDamage, strikePower,
} from "./world/standoffs.mjs";
export {
  DEFEATS_TO_SEND_HOME, fightersOf, opponentOf, outranks,
  standoffFor, strikeDamage, strikePower,
};
const settleStandoffs = (s) => settleStandoffsIn(s, addLog);
function settleGuardService(s, before, actor) {
  settleGuardShields(s, before, {
    actor, exits, closeStandoff,
    announce: (shield, guard, place) => addLog(s, "World",
      `${nameOf(shieldlessGuardId)} takes up ${theName(shield)} at ${nameOf(place)} and stands as ${nameOf(guard)}.`,
      { kind: "narration", actorId: guard, itemId: shield, locationId: place, witnesses: witnessesAt(s, place) }),
  });
  settleGuards(s);
}
function travelParty(s, actors, destination) {
  const from = s.actors[actors[0]].place;
  const through = !baseExits(s, from).includes(destination);
  if (homeGates[from]?.opening && s.opening)
    s.locations[from].anchored = true;
  markCrossed(s, from, destination);
  for (const actor of actors) applyDeparture(s, actor, destination);
  for (const actor of actors) learnWalk(s, actor, from, destination);
  const joined = actors.some((id) => controlledByHuman(s, id));
  for (const actor of actors) {
    const own = unplayedAvatar(s, actor) && humanAvatar(actor);
    if (own && own.home.id === from && s.items[own.item.id]?.holder === actor)
      s.items[own.item.id].holder = from;
    if (through) s.actors[actor].crossed += 1;
    arriveByRoad(s, actor, from, destination);
    // A resident that arrives stays a while (rules 133).
    if (!controlledByHuman(s, actor) && !transportPlace(destination) &&
      (joined || [wantPlace(s, actor) ?? destination, homeOf(actor, s)].includes(destination)))
      startDwell(s, actor);
    for (const id of carried(s, actor).filter((id) => entityActive(s, id)))
      remember(s, id, `${nameOf(actor)} carried it to ${nameOf(destination)}.`);
  }
  moveTransport(s, from, destination);
  return through;
}
const travel = (s, actor, destination) => travelParty(s, [actor], destination);

function joinTrip(s, id, here, dest) {
  (s.invitedPlaces ??= {})[id] = [dest];
}
function settleInvitedPlaces(s) {
  for (const [id, held] of Object.entries(s.invitedPlaces || {})) {
    const place = s.actors[id]?.place;
    if (held.includes(place) && place !== homeOf(id, s))
      s.invitedPlaces[id] = [place];
    else delete s.invitedPlaces[id];
  }
  if (s.invitedPlaces && !Object.keys(s.invitedPlaces).length)
    delete s.invitedPlaces;
}
function dropOpenedBoxQuests(s) {
  for (const [actor, a] of Object.entries(s.actors))
    for (const held of heldOf(a))
      if (held.from?.startsWith("quest:box:") && boxIdOpen(s, held.from.slice(10), actor))
        releaseQuest(a, held);
}
function settleQuests(s) {
  dropOpenedBoxQuests(s);
  for (const actor of Object.keys(s.actors).sort()) {
    if (
      !(actor === currentActor(s) || controlledByHuman(s, actor)) ||
      !entityActive(s, actor)
    )
      continue;
    for (const offer of questOffers(s, actor)) {
      if (offer.kind === "box") continue;
      if (heldOf(s.actors[actor]).some((held) => sameQuest(held, offer.want)))
        continue;
      if (!holdQuest(s, actor, offer.want, offer.id)) break;
    }
  }
}
// A threat or strike breaks trust for the original pair and anyone who took the hit.
function wrongedBy(s, a, entry) {
  if (a.kind !== "threaten" && a.kind !== "attack") return;
  breakTrust(s, a.actor, a.target);
  if (a.kind === "attack" && entry?.targetId && entry.targetId !== a.target)
    breakTrust(s, a.actor, entry.targetId);
}
function trustGiver(s, recipient, item, giver) {
  if (needed(s, recipient, item)) gainTrust(s, recipient, giver);
}
import {
  LONG_SLEEP_TURNS,
  bodiesAt,
  lightPlays,
  residentDreamLogger,
  residentRound,
  rest,
  wakeResident,
  wakeSleepers,
  wakeUp,
  wantPlace,
  witnessesAt,
} from "./world/resident-life.mjs";
import { outcomeObserver } from "./world/outcome-telemetry.mjs";
export { LONG_SLEEP_TURNS };
// A battle ends after one full round without a Strike: every combatant has
// played since the last Strike and none of those plays was one. A Strike
// starts the round again; an arrival must play before it can complete.
function perform(s, a, round = null, settle = []) {
  const hands = handSnapshot(s), from = s.actors[a.actor].place;
  const stale = staleWants(s, actorIds, a.actor, wantAPI(s));
  settleCrossingUnlocks(s, sensesFor(s));
  settleStandoffs(s); // anyone who walked in joins before playing
  const conflict = standoffFor(s, a.actor);
  const observe = outcomeObserver();
  const outcome = observe && {
    turn: s.turn, actor: a.actor, kind: a.kind, target: a.target, item: a.item, receive: a.receive,
    useful: (a.kind === "give" || a.kind === "trade") &&
      (needed(s, a.target, a.item) || (a.kind === "trade" && needed(s, a.actor, a.receive))),
  };
  const result = performPlay(s, a, round, settle, hands, stale, outcome);
  settlePlaceCards(s, a.actor, wantAPI(s, a.actor), from);
  settleEcosystem(s, a, from);
  settleLost(s, wantAPI(s), a);
  settleInvitedPlaces(s);
  settleWatchWants(s, hands);
  settleHeldItems(s, hands);
  settleCarriedFuel(s, addLog);
  settleClaims(s);
  if (a.kind === "wait")
    settleWants(s, wantActors(s, [a.actor, ...settle]), wantAPI(s, a.actor), a, stale);
  const fight = conflict ?? (a.kind === "threaten" ? standoffFor(s, a.actor) : null);
  if (fight && s.standoffs.includes(fight)) markRoundPlay(s, fight, a.actor);
  if (conflict && s.standoffs.includes(conflict)) {
    const calm = conflict.steppedBack;
    if (a.kind === "attack") for (const id in calm) calm[id] = false;
    else if (Object.hasOwn(calm, a.actor)) calm[a.actor] = true;
    if (Object.values(calm).every(Boolean)) {
      closeStandoff(s, conflict);
      addLog(s, "World", "Nobody strikes for a whole round. The battle ends.", {
        kind: "narration",
        actorId: a.actor,
        locationId: conflict.location,
      });
    }
  }
  observe?.(outcome, s);
  return result;
}
function performPlay(s, a, round = null, settle = [], hands = handSnapshot(s), stale = [], outcome = null) {
  const who = nameOf(a.actor);
  const firstCrossing = actorIds.every((id) => s.actors[id].crossed === 0);
  const here = s.actors[a.actor].place;
  const witnesses = [
    ...actorIds.filter(
      (id) =>
        s.actors[id]?.place === here &&
        entityActive(s, id) &&
        (!controlledByHuman(s, id) || humanPresent(s, id)),
    ),
    ...ids.filter((id) => s.items[id] && itemPlace(s, id) === here && entityActive(s, id)),
  ];
  const usedBefore = new Set(s.usedUp);
  const conflict = standoffFor(s, a.actor);
  if (conflict) {
    conflict.guarding[a.actor] = false;
    delete conflict.covering?.[a.actor];
    delete conflict.hitBy?.[a.actor];
    if (a.actor === conflict.defender) conflict.answered = true;
  }
  if (a.kind === "drop" && !a.item) {
    if (a.tarot !== undefined) discardTarot(s, a.actor, a.tarot);
    else dropQuest(s, a.actor, a.quest ?? 0);
    addLog(s, "World", a.text, {
      kind: "action",
      actorId: a.actor,
      verb: a.kind,
      witnesses,
    });
    return;
  }
  if (a.kind === "talk" && a.phase === "hear-shade") return hearShade(s, a, here, witnesses, addLog);
  if (a.kind === "read") return readBook(s, a, witnesses, addLog);
  if (a.kind === "help") return takeUpHelp(s, a, witnesses, addLog);
  if (a.kind === "wait") {
    const asleep = Boolean(s.actors[a.actor].sleeping);
    rest(s, a.actor, here, a.sleep);
    settleCompany(s, entityActive);
    const learningStart = beginLearning(s, a);
    if (a.actor === currentActor(s)) calm(s, here);
    // Observing here, awake, may notice one of the place's signs.
    const sign = !asleep && !a.sleep && packWaitChoice(s, a.actor, { checkReceipt: true });
    const text = sign
      ? choiceText(applyPackChoice(s, sign, { mode: "wait" }), a.actor)
      : a.text;
    // The player's wait is a committed play like any other.
    if (learningStart || sign || a.actor === currentActor(s)) {
      addLog(s, "World", text, {
        kind: "action",
        actorId: a.actor,
        verb: "wait",
        witnesses,
        ...(a.sleep ? { sleep: true } : {}),
      });
      if (learningStart) recordLearning(s, a, learningStart, s.log.at(-1));
    }
    return;
  }
  const learningStart = beginLearning(s, a);
  const pressure = pressureBeforeGive(s, a);
  const returningLamp = a.kind === "give" && returnsPondLamp(s, a);
  const usefulGift =
    a.kind === "give" && !returningLamp &&
    (valueOf(s, a.target, a.item) >= 5 || needed(s, a.target, a.item));
  let text = a.text;
  let topicChoice = null;
  let requestAccepted = false, chosen = false;
  let sharedWith = [];
  let refusal = null;
  let affected = null, arrival = null, combat = null, invitation = null, led = [];
  let elysiumModel, portraitModel;
  switch (a.kind) {
    case "course":
      setCourse(s, here, a.target);
      break;
    case "accompany": {
      const respondentConflict = standoffFor(s, a.target);
      if (respondentConflict) {
        respondentConflict.guarding[a.target] = false;
        if (respondentConflict.defender === a.target)
          respondentConflict.answered = true;
      }
      invitation = accompanyDecision(s, a.actor, a.target, a.destination, true);
      s.actors[a.actor].lastTalk = s.turn;
      if (invitation.accepted) {
        beginWalk(s, a.actor, a.target, a.destination);
        joinTrip(s, a.target, here, a.destination);
        led = [a.target];
        const step = a.phase && applyPackHookAction(s, a, { consumeItem: consume, transfer, travelParty });
        const through = !step && travelParty(s, [a.actor, a.target], a.destination);
        text += ` ${nameOf(a.target)} agrees. ${step?.text ?? "They travel together."}`;
        if (through && firstCrossing)
          text += " Something on the far shore turns its head.";
      } else {
        text += ` ${nameOf(a.target)} declines the trip.`;
        refusal = invitation.reason;
      }
      break;
    }
    case "threaten":
      guestHarmed(s, a.actor, a.target, here);
      if (wakeResident(s, a.target)) text += ` ${nameOf(a.target)} wakes.`;
      if (here === "pond") s.locations.pond.answer = null;
      s.standoffs.push({
        challenger: a.actor,
        defender: a.target,
        location: here,
        item: a.item,
        opened: s.turn,
        answered: false,
        resolve: { [a.actor]: 4, [a.target]: 4 },
        guarding: { [a.actor]: false, [a.target]: false },
        struck: { [a.actor]: false, [a.target]: false },
        steppedBack: { [a.actor]: false, [a.target]: false },
        covering: {},
        hitBy: {},
      });
      break;
    case "guard":
      conflict.guarding[a.actor] = true;
      break;
    case "intercept":
      (conflict.covering ??= {})[a.actor] = a.target;
      break;
    case "attack": {
      const weapon = activeWeapon(s, a.actor);
      const outcome = resolveAttack(s, a, conflict, here, witnesses, {
        weapon,
        profile: weaponProfile(weapon),
        transfer,
        remember,
      });
      text += outcome.text;
      combat = outcome.combat;
      arrival = outcome.arrival;
      break;
    }
    case "move": {
      const guard =
        a.target === s.actors[a.actor]?.cameFrom
          ? null
          : guardOf(s, here, a.target);
      if (guard && guard !== a.actor) {
        text += ` ${nameOf(guard)} lets ${who} through.`;
        affected = guard;
      }
      if (travel(s, a.actor, a.target) && firstCrossing)
        text += " Something on the far shore turns its head.";
      break;
    }
    case "take":
      transfer(s, a.item, a.actor, a.text);
      break;
    case "drop":
      if (a.ritual === "ajax") deliverAjaxOffering(s, a, scatterOffering, consume);
      else text = dropAtPlace(s, a, transfer, scatterOffering);
      break;
    case "eat":
      ({ text, requestAccepted, refusal, sharedWith } = mealDecision(s, a, witnesses, text));
      if (refusal) break;
      consume(s, a.item);
      shareTrust(s, a.actor, a.target, sharedWith);
      eatInFight(s, a.actor);
      break;
    case "give":
    case "trade": {
      const gift = acceptAuthoredGift(s, a, transfer, scatterOffering);
      if (gift) {
        requestAccepted = chosen = true;
        text = gift;
        break;
      }
      requestAccepted = expects(s, a);
      if (!requestAccepted) {
        refusal = refusalReason(s, a);
        if (a.kind === "trade") refuseWant(s, a.actor, a.receive, wantAPI(s));
        text =
          a.kind === "give"
            ? `${who} offers ${theName(a.item)} to ${nameOf(a.target)}.`
            : `${who} offers ${theName(a.item)} for ${ownName(a.target, a.receive)}.`;
        text += elysiumRefusalText(a.target, a.item) ?? ` ${nameOf(a.target)} declines.`;
        break;
      }
      if (a.kind === "give" && !pressure && !returningLamp)
        trustGiver(s, a.target, a.item, a.actor);
      transfer(s, a.item, a.target, a.text);
      if (a.kind === "give") mendPlayers(s, a.actor, [a.target]);
      if (a.kind === "trade") transfer(s, a.receive, a.actor, a.text);
      else if (keepsForGood(a.target)) { if (giveUpForGood(s, a.item)) runPackKeptGiveHooks(s, a.actor, a.target, a.item); }
      else portraitModel = elysiumTokenPortraitTarget(s, a.actor, a.target, a.item, here, pressure);
      break;
    }
    case "bury": buryShade(s, a); break;
    case "cut": cutFate(s, a.actor, a.fateCard); break;
    case "ring":
      for (const line of disturb(s, here)) text += ` ${line}`;
      for (const id of actorIds)
        if (s.actors[id].place === here && wakeResident(s, id))
          text += ` ${nameOf(id)} wakes.`;
      soundFixture(s, a.fixture);
      break;
    case "talk": {
      const turn = s.turn - 1, told = packTalkChoice(s, a, { turn });
      if (told?.topicId) topicChoice = told;
      else if (told?.replyText) text = told.replyText;
      else if (told) text = choiceText(applyPackChoice(s, told, { mode: "talk", turn }), a.actor);
      // An authored line at a berth takes the place of the lane its speaker
      // would tell, so a traveller who knows no lane from there hears one too.
      if (told && !told.topicId && controlledByHuman(s, a.actor) && !controlledByHuman(s, a.target)) {
        const lane = tellBerthLane(s, a.target, a.actor, homeOf(a.target, s));
        if (lane) text += ` ${lane.text}`;
      }
      elysiumModel = elysiumTalkTarget(s, a.actor, a.target);
      const woken = wakeByVoice(s, a.target), roused = wakeResident(s, a.target);
      if (woken) text += ` ${woken}`;
      else if (roused) text += ` ${nameOf(a.target)} wakes.`;
      hearShades(s, a.actor, a.target);
      runPackTalkHooks(s, a.actor, a.target);
      acquaintOnTalk(s, a.actor, a.target); s.actors[a.actor].lastTalk = s.turn;
      break;
    }
    case "ask": {
      const borrowing = canBorrowPondLamp(s, a.actor, a.item, a.target);
      const willing = borrowing || willingToGive(s, a.target, a.item, a.actor);
      requestAccepted = willing;
      if (willing) {
        if (borrowing) s.pondLampLoan = { borrower: a.actor, borrowedTurn: s.turn };
        else trustGiver(s, a.actor, a.item, a.target);
        text = borrowing ? `Pip lends the Lamp to ${who}.` : `${nameOf(a.target)} hands ${theName(a.item)} to ${who}.`;
        transfer(s, a.item, a.actor, text);
      } else {
        text += ` ${nameOf(a.target)} keeps it for now.`;
        refusal = refusalReason(s, a);
        refuseWant(s, a.actor, a.item, wantAPI(s));
      }
      s.actors[a.actor].lastTalk = s.turn;
      break;
    }
    default: {
      const outcome = applyPackHookAction(s, a, { consumeItem: consume, transfer });
      if (!outcome) throw new Error("Unknown act.");
      if (outcome.text !== undefined) text = outcome.text;
      break;
    }
  }
  settleHeldItems(s, hands);
  settleLamp(s);
  const narrateCall = settleCrossingUnlocks(s, sensesFor(s), { defer: true });
  const recitals =
    here !== s.actors[a.actor].place
      ? arriveRecitals(s, packDefinitions, a.actor)
      : [];
  const handover =
    requestAccepted && pressure && s.items[a.item]?.holder === a.target
      ? pressure
      : null;
  if (handover)
    text = `${who} hands ${theName(a.item)} to ${nameOf(a.target)} under pressure.`;
  meetCast(s);
  recordLifeAction(
    s,
    a,
    invitation?.accepted ?? requestAccepted,
    usefulGift && requestAccepted,
    handover,
  );
  addLog(s, "World", text, {
    kind: "action",
    actorId: a.actor,
    verb: a.kind,
    fromLocationId: here,
    witnesses,
    itemId: a.item,
    ...(affected ? { entityId: affected } : {}),
    targetId: a.target,
    ...(a.receive ? { receiveId: a.receive } : {}),
    ...(sharedWith.length ? { sharedWithIds: sharedWith } : {}),
    ...(["ask", "give", "trade"].includes(a.kind) ||
    (a.kind === "eat" && a.target)
      ? { accepted: requestAccepted }
      : {}),
    ...(refusal ? { reason: refusal, ...saidWant(s, a, refusal) } : {}),
    ...(invitation
      ? { destinationId: a.destination, accepted: invitation.accepted }
      : {}),
    ...(a.kind === "attack" ? { locationId: here, ...combat } : {}),
    ...(handover ? { handover } : {}),
    ...(elysiumModel ? { elysiumModel } : {}),
    ...(portraitModel ? { portraitModel } : {}),
    ...(goneSince(s, usedBefore).length
      ? { gone: goneSince(s, usedBefore) }
      : {}),
  });
  const event = s.log.at(-1);
  if (outcome) {
    outcome.accepted = event.accepted;
    outcome.useful &&= event.accepted === true;
  }
  const sourceSeq = event.seq;
  if (a.kind === "threaten") standoffFor(s, a.actor).sourceSeq = sourceSeq;
  if (a.kind === "ask" && !requestAccepted) quoteAsk(s, a);
  recordConversation(s, s.log.at(-1));
  const answer = repairAnswer(
    s,
    a,
    requestAccepted,
    witnesses,
    a.kind === "give" &&
      requestAccepted &&
      meetsItemWant(s, a.target, a.item, { ...a, accepted: true }),
    handover,
  );
  recordReaction(s, a, witnesses, requestAccepted, s.log.at(-1));
  wrongedBy(s, a, s.log.at(-1));
  const repair =
    answer &&
    witnessRepair(
      s,
      s.log.at(-1),
      answer,
      `${who} makes amends to ${nameOf(a.target)}.`,
      witnesses,
    );
  if (repair) { event.repaired = true; closeRepaired(s, repair); }
  settleCompany(s, entityActive);
  if (a.kind === "talk") {
    talkKnowledge(s, a, event, topicChoice);
    openGateOnTalk(s, a.actor, a.target, event);
    settleGrievance(s, a, event, addLog);
  }
  const met = meetHidden(s, a, controlledByHuman(s, a.actor));
  if (met)
    addLog(s, "World", `${nameOf(a.target)} remembers ${who}.`, {
      kind: "narration",
      unlock: met.unlock,
      actorId: a.actor,
      entityId: a.target,
      locationId: here,
      witnesses: [a.actor, a.target],
    });
  recordLearning(s, a, learningStart, event);
  narrateCall();
  for (const visit of recitals)
    addLog(
      s,
      "World",
      `${nameOf(visit.actorId)} waits here with a song of ${who}'s journey.`,
      {
        ...visit,
        kind: "narration",
        verb: "move",
        witnesses: [a.actor, visit.actorId],
      },
    );
  if (arrival) {
    const { text: arrivalText, ...details } = arrival;
    addLog(s, "World", arrivalText, details);
  }
  settleStandoffs(s);
  settleHeldItems(s);
  settleLamp(s);
  const decision = requestAccepted && !pressure && a.decision?.authored === chosen ? a.decision : null;
  const settled = settleWants(
    s,
    wantActors(s, [a.actor, ...(s.actors[a.target] ? [a.target] : []), ...sharedWith, ...settle]),
    wantAPI(s, handover || invitation?.accepted === false ? null : a.actor),
    ["ask", "give", "trade", "eat"].includes(a.kind)
      ? {
          ...a, decision, accepted: !a.target || requestAccepted,
          ...(handover ? { pressured: true } : {}),
          ...(chosen ? { chosen: true } : {}),
          ...(sharedWith.length ? { sharedWith } : {}),
        }
      : { ...a, led },
    stale, hands,
  );
  recordPublicKnowledge(s, event, settled, hands);
  if (a.kind === "talk") talkQuest(s, a.actor, a.target, wantAPI(s), event);
  refuelCarried(s, addLog);
  if (requestAccepted || a.kind === "drop") settleCrafting(s, a, nameOf, (text, locationId, outcome) =>
    addLog(s, "World", text, {
      kind: "narration",
      verb: "craft",
      locationId,
      sourceSeq,
      witnesses: witnessesAt(s, locationId),
      ...outcome,
    }),
  );
  // A traveler who comes to hold an item made for them uses it up (#1873).
  for (const held of applyHoldChoices(s))
    addLog(s, "World", held.text, {
      kind: "narration",
      actorId: held.actor,
      itemId: held.item,
      witnesses: [held.actor],
    });
  for (const traveler of [a.actor, ...led, arrival?.actorId])
    if (traveler && s.actors[traveler].place !== here) scatterElysiumToken(s, traveler);
  recordFirstLoaf(s, event);
  return decision ? settleGiftChoice(s, a, settled, wantAPI(s), addLog) : invitation ? a.target : null;
}
let sleepTicking = false;
export function play(
  s, action, expectedRevision = s.revision,
  actor = currentActor(s), portraitReceipts = [],
) {
  if (expectedRevision !== s.revision)
    return {
      ok: false,
      state: s,
      error: "The world changed. Choose a current play.",
    };
  if (action?.kind === "pack") {
    const next = structuredClone(s);
    settleStationExits(next);
    const done = togglePack(next, action, actor, {
      closeStandoff,
      want: wantAPI(next),
      hash: (key) => runHash(next, key),
    });
    if (done.error) return { ok: false, state: s, error: done.error };
    next.revision += 1;
    addLog(next, "World", done.text, {
      kind: "action",
      actorId: actor,
      verb: "pack",
      witnesses: [actor],
    });
    settleGuards(next);
    settleCompany(next, entityActive);
    settleVisitSpeech(s, next, { ...action, actor });
    settlePackBeforeHeld(next);
    settleHeldItems(next, handSnapshot(s));
    settleLamp(next);
    settleCrossingUnlocks(next, sensesFor(next));
    settleStationExits(next);
    settlePackAfterExits(s, next);
    settleQuests(next);
    settleLevelQuest(s, next, actor, wantAPI(next), action);
    settleFateCards(next, s);
    settleGuardService(next, s, actor);
    validateWorld(next);
    return { ok: true, state: next };
  }
  const exact = legalActions(s, actor).find((a) => a.key === action?.key);
  if (!exact)
    return {
      ok: false,
      state: s,
      error: "That play has changed. Check the cards and choose again.",
    };
  const next = withElysiumPortraits(structuredClone(s), portraitReceipts);
  if (["assist", "unassist", "accept"].includes(exact.kind)) {
    if (exact.kind !== "accept") changeAssist(next, actor, exact, addLog);
    else if (exact.holder) {
      if (!acceptHolderTarot(next, actor, exact.holder)) return { ok: false, state: s, error: "That play has changed. Check the cards and choose again." };
      addLog(next, "World", exact.text, { kind: "action", verb: "accept", actorId: actor, targetId: exact.holder, witnesses: [actor] });
    } else if (exact.tarot !== undefined) {
      acceptTarot(next, actor, exact.tarot, (text, detail) => addLog(next, "World", text, detail));
      if (arcanaLevel(next, actor) !== arcanaLevel(s, actor)) delete next.actors[actor].levelQuest;
    } else if (exact.curse) acceptCurse(s, next, actor, exact.box, (text, detail) => addLog(next, "World", text, detail));
    else acceptQuestOffer(next, actor, exact, addLog);
    next.revision += 1;
    settleFateCards(next, s);
    settleGuardService(next, s, actor);
    validateWorld(next);
    return { ok: true, state: next };
  }
  lapseOffer(next, actor);
  checkAssist(next, actor);
  settleStationExits(next);
  if (actor !== "vale" || s.playerActorId) next.playerActorId = actor;
  if (!exact.guards) delete next.actors[actor].guarding;
  const dozing = next.actors[actor].sleeping;
  if (dozing?.until !== undefined)
    next.actors[actor].sleeping = {
      since: dozing.since,
      place: dozing.place,
      present: bodiesAt(next, dozing.place),
    };
  // Crossings open before the play, to tell which ones the play changed.
  const round = beginRound(s, sensesFor(next));
  next.turn += 1;
  next.revision += 1;
  if (next.actors[actor].sleeping && !exact.sleep)
    wakeUp(next, actor, "chose", `${nameOf(actor)} wakes.`, { addLog, wantAPI });
  const reflectionSource = next.actors[actor].place;
  const wasOpen = reflectionOpen(next, reflectionSource);
  const active = knownActors(next);
  const residents = [
    ...new Set([
      ...active.filter((id) => Object.hasOwn(forest.people, id) &&
        !humanAvatar(id) && travels(id, next)),
      ...active.filter((id) => id === BOARDY && !controlledByHuman(next, id)),
      ...active.filter(
        (id) =>
          residentAvatar(next, id) &&
          (next.actors[id].place === next.actors[actor].place ||
            unplayedAvatar(next, id) ||
            awayAvatar(next, id)),
      ),
      ...active.filter(
        (id) =>
          isPackActor(id) &&
          entityActive(next, id) &&
          (next.actors[id].place === next.actors[actor].place || standoffFor(next, id)),
      ),
    ]),
  ];
  scatterElysiumToken(next, actor);
  const respondent = perform(next, exact, round, residents);
  madStrikes(next, actor, exact, (id) => legalActions(next, id), (a) => perform(next, a, round, residents));
  if (
    dwellRule.on &&
    controlledByHuman(next, actor) &&
    ["talk", "ask", "give", "trade", "accompany"].includes(exact.kind) &&
    exact.target &&
    exact.target !== actor &&
    !controlledByHuman(next, exact.target) &&
    next.actors[exact.target]?.place === next.actors[actor].place &&
    (exact.kind !== "accompany" ||
      !next.log.findLast((e) => e.verb === "accompany")?.accepted)
  )
    startAttend(next, exact.target);
  settleGuardService(next, s, actor);
  creditOpened(s, next, actor, (id, box) => completeBoxQuest(next, id, box, wantAPI(next), freshBoxQuest(s, box, id)));
  const arrivedToAct = (id) => {
    const w = next.actors[id]?.want;
    return exact.kind === "accompany" && w && ((w.kind === "person" && w.step?.verb === "talk" && next.actors[w.target]?.place === next.actors[id].place) || (w.kind === "item" && w.step?.verb === "give" && rootHolder(next, nearbyWantedItem(next, id, w)) === id && next.actors[w.step.to]?.place === next.actors[id].place));
  };
  for (const id of residents) {
    if ((id === respondent && !arrivedToAct(id)) || !active.includes(id) || controlledByHuman(next, id) || !entityActive(next, id)) continue;
    // A sleeper makes no play unless a fight wakes it (rules 100).
    if (residentAsleep(next, id) && !standoffFor(next, id)) continue;
    wakeResident(next, id);
    prepareResidentLamp(next, id);
    const read = residentRead(next, id, controlledByHuman, () => legalActions(next, id));
    const move = read ?? plan(next, id).action;
    if (move) perform(next, move, round, residents);
  }
  const cast = [actor, respondent, ...residents].filter(Boolean);
  residentRound(
    next,
    [...cast, ...lightPlays(next, round, cast, { perform, trimLog })],
    { addLog, meetCast, travel, wantAPI },
  );
  const stops = () => settleStops(next, {
    arrive: (id, to) =>
      addLog(next, "World", `${nameOf(id)} arrives.`, {
        kind: "narration",
        actorId: id,
        locationId: to,
      }),
  });
  stops();
  if (unmetAt(next, next.actors[currentActor(next)]?.place)) meetCast(next);
  const worldLine = (text, locationId) =>
    addLog(next, "World", text, { kind: "narration", locationId });
  if (exact.kind === "wait" && !exact.sleep)
    waitForTransport(next, next.actors[actor].place, actor, worldLine);
  const voyages = sailTransports(next);
  for (const voyage of voyages) {
    if (voyage.kind === "arrive") outcomeObserver()?.({ kind: "voyage", turn: next.turn, ship: voyage.id }, next);
    const ship = transports[voyage.id].place;
    addLog(
      next,
      "World",
      voyage.kind === "arrive"
        ? `${nameOf(ship)} docks at ${nameOf(voyage.dock)}.`
        : `${nameOf(ship)} casts off for ${nameOf(voyage.to)}.`,
      { locationId: ship },
    );
  }
  settleVoyageCargo(next, voyages, nameOf, worldLine);
  settleHeldItems(next, handSnapshot(s));
  settleCarriedFuel(next, addLog, s);
  settleGraveObols(next, addLog, s);
  settleCrossingUnlocks(next, sensesFor(next));
  // Narrate crossings that opened or closed.
  endRound(next, round, sensesFor(next), (line, locationId) =>
    addLog(next, "World", line, { locationId }),
  );
  const isOpen = reflectionOpen(next, reflectionSource);
  if (wasOpen !== isOpen)
    addLog(
      next,
      "World",
      isOpen
        ? reflectionSource === "pond"
          ? "The pond's reflection opens a path to the attic."
          : "The attic mirror opens a path to the pond. A dark shore waits through the glass."
        : reflectionSource === "pond"
          ? "The pond's reflected path to the attic closes. The shore path to the station remains open."
          : "The attic mirror's path to the pond closes.",
      { locationId: reflectionSource },
    );
  for (const { room, text } of darkSleepAmbush(next)) addLog(next, "World", text, { locationId: room });
  for (const { room, text } of turnOnScapegoat(next)) addLog(next, "World", text, { locationId: room });
  wakeSleepers(next, s, voyages, { addLog, wantAPI });
  if (stops() && unmetAt(next, next.actors[currentActor(next)]?.place)) meetCast(next);
  // Regrowth and kits follow the light and long rests.
  settleItemCycle(next, nameOf, worldLine);
  const autonomous = wantActors(next, residents).filter(id => !controlledByHuman(next, id));
  reviseStalledWants(next, autonomous, wantAPI(next), s);
  fadeTrust(next);
  settleLost(next, wantAPI(next));
  pruneTalkQuests(next, wantAPI(next));
  fillWants(next, wantAPI(next));
  if (exact.kind === "talk" &&
      next.actors[exact.target]?.place === next.actors[actor].place)
    talkQuest(next, actor, exact.target, wantAPI(next), next.log.findLast(e => e.turn === next.turn && e.verb === "talk" && e.actorId === actor && e.targetId === exact.target));
  settleHomeLevels(next, visibleExits, wantAPI(next).reachable, residentDreamLogger(next, addLog));
  settleFateCards(next, s);
  officesFall(next, worldLine, nameOf, theName);
  burialWithheld(next);
  settlePackBeforeGuards(next);
  // A round of waits still ends a standoff nobody would carry on.
  settleStandoffs(next);
  settleArcana(next, actor, s.eventSeq ?? s.log.length, (text, detail) => addLog(next, "World", text, detail), s);
  settleSealedItems(next, nameOf, worldLine);
  settleGuards(next);
  settleCompany(next, entityActive);
  settleVisitSpeech(s, next, exact);
  for (const [id, allowance] of Object.entries(next.sharedMigration?.inventoryAllowances || {})) {
    const count = Math.min(allowance, carried(next, id).length);
    if (count <= 3) delete next.sharedMigration.inventoryAllowances[id];
    else next.sharedMigration.inventoryAllowances[id] = count;
  }
  settlePackBeforeHeld(next);
  settleHeldItems(next, handSnapshot(s));
  settleLamp(next);
  settleStationExits(next);
  settlePackAfterExits(s, next, {
    exact,
    onAcademyOpen: (place) => addLog(next, "World", `The Academy opens the door to ${nameOf(place)}.`, {
      actorId: actor, locationId: next.actors[actor].place, witnesses: [actor],
    }),
  });
  settleQuests(next);
  respectSpace(s, next, exact, addLog);
  rememberArcs(s, next, actor, exact);
  settleLevelQuest(s, next, actor, wantAPI(next), exact);
  recordMinors(s, next, actor, exact);
  noteRumours(s, next, wantAPI(next), wantAPI(s));
  if (dayOf(next) !== dayOf(s)) {
    reflectOnGifts(next);
    dailyRumours(next, wantAPI(next));
  }
  settleGuardService(next, s, actor);
  ensurePolynicesRitual(next, s);
  scatterTheDead(next, s);
  settleAjaxBurial(next, s);
  if (!sleepTicking) validateWorld(next);
  // Solo sleep advances until a wake, a refused play, or the sleep cap.
  let slept = next;
  if (!s.actors[actor].sleeping && !sharedEnabled(next))
    for (let i = 0; i < SLEEP_TURNS && slept.actors[actor].sleeping &&
      !tarotFinalReflection(slept, actor) && !slept.actors[actor].arcana?.spread?.some((slot) => slot.choice && slot.dream); i++) {
      sleepTicking = true;
      let on;
      try { on = play(slept, legalActions(slept, actor).find((a) => a.sleep), slept.revision, actor); } finally { sleepTicking = false; }
      if (!on.ok) break;
      slept = on.state;
    }
  if (slept !== next) validateWorld(slept);
  return { ok: true, state: slept };
}
// World objects remain mutable after validation, including their nested state.
// Validate the actual value being persisted, never its earlier object identity.
export function encodeSave(s) {
  validateWorld(s);
  return JSON.stringify(s);
}
export function decodeSave(text) {
  const s = typeof text === "string" ? JSON.parse(text) : text;
  try {
    // Existing room metadata is evidence, not a migration hint. Reject it before
    // settlement can replace an unknown location or repair a forged projection.
    const lamp = s?.items?.lamp;
    const hasRoomFuel = lamp && ["fuelRooms", "fuelPlace", "fuelVisit"].some(
      (key) => Object.hasOwn(lamp, key),
    );
    // Legacy saves may omit the derived flag; an explicit flag must be boolean.
    if (lamp && typeof lamp.lit !== "boolean" &&
        (hasRoomFuel || Object.hasOwn(lamp, "lit")))
      throw new Error("Invalid saved lamp room fuel.");
    if (hasRoomFuel &&
        (!validLampRoomFuel(lamp) || !Object.hasOwn(places, lamp.fuelPlace) ||
         lamp.fuel !== lamp.fuelRooms * 4))
      throw new Error("Invalid saved lamp room fuel.");
    upgradeLoaded(s, installPacks);
    settleGuardService(s, null, currentActor(s));
    return validateWorld(s);
  } catch (error) {
    // A save that cannot be read starts fresh; it never surfaces a crash.
    if (error instanceof TypeError) return validateWorld(null);
    throw error;
  }
}
import "./world/live-neural.mjs";
