import { RADIO_ITEM } from "./radio-item.mjs";
import {
  recordElysiumEncounter,
  withElysiumPortraits,
} from "./elysium-models.mjs";
import { wantWords } from "./world/want-words.mjs";
import { validLampRoomFuel } from "./lamp-room-fuel.mjs";
import { settleLamp } from "./lamp-state.mjs";
import { refuelCarried, settleCarriedFuel } from "./lamp-refuel.mjs";
import {
  recordConversation,
  settleCompany,
} from "./conversation.mjs";
import { authoredKnowledgeTopics, talkKnowledge } from "./world/talk-knowledge.mjs";
export { applyTalkDisclosure } from "./world/talk-knowledge.mjs";
import { pressureBeforeGive } from "./handover.mjs";
import { upgradeLoaded } from "./loaded-world.mjs";
import { recordLearning, beginLearning } from "./learning.mjs";
import {
  authoredRouteEdges,
  restoreStationRoutes,
} from "./roaming-routes.mjs";
import { arriveRecitals } from "./pack-recital.mjs";
import { meetHidden } from "./hidden-avatar.mjs";
import { placeDoors } from "./homecoming.mjs";
import {
  currentActor,
  humanAvatar,
  humanAvatarIds,
  controlledByHuman,
  humanPresent,
  sharedEnabled,
  humanHomeGates,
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
export {
  newTable,
  applyTable,
  canVisit,
  itemPlace as sharedItemPlace,
} from "./shared-rules.mjs";
import {
  resentment,
  valueOf,
  recordReaction,
  repairAnswer,
  closeRepaired,
} from "./motives.mjs";
import { newMemories, rememberEvent, storeDream } from "./memory.mjs";
import { residentDreamEntry } from "./world/arcana-record.mjs";
import { dueOffstageResidents } from "./world/offstage.mjs";
import { changeWatchHolder, keptByOffice, localWatchExchanges, settleWatchWants, watchExchange } from "./world/watch.mjs";
import { activeWeapon, applyHeldChoice, handSnapshot, settleHeldItems } from "./held-item.mjs";
import {
  witnessKnowledge,
  witnessRepair,
} from "./knowledge.mjs";
import { readBook, residentRead, settleClaims } from "./claims.mjs";
import {
  installWants,
  wake,
  dropQuest,
  holdQuest,
  heldOf,
  releaseQuest,
  sameQuest,
  levelReturnHome,
  finishResidentDream,
  settleHomeLevels,
  wantOf,
  wantKey,
  staleWants,
  travels,
  resting,
  settleWants,
  settleLost,
  meetsItemWant,
  refuseWant,
  reviseStalledWants,
  fillWants,
  renewWant,
  settleCrowns,
} from "./want.mjs";
import { pruneTalkQuests, questFor, talkQuest } from "./talk-quest.mjs";
import {
  TRUST_LOSS,
  addTrustLinks,
  fadeTrust,
  gainTrust,
  loseTrust,
  startingTrust,
} from "./world/company.mjs";
import {
  installLife,
  recordLifeAction,
} from "./life.mjs";
import {
  crossings,
  entityActive,
  applyPackChoice,
  applyMeetingChoices,
  applyHoldChoices,
  packGiveChoice,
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
import { dailyRumours, dayOf, noteRumours, talkRumours } from "./world/rumours.mjs";
import {
  newCrossingState,
  newPackRecord,
  newTemperament,
  markCrossed,
  beginRound,
  holderBefore,
  noteAct,
  endRound,
  soundFixture,
  wakeByVoice,
  disturb,
  calm,
  DAYLIGHT_TURNS,
  runHash,
} from "./pack-rules.mjs";
import { settleCrossingUnlocks, completionWords } from "./quest-call.mjs";
import { canBorrowPondLamp, owedPondLamp, returnsPondLamp } from "./pond-lamp-loan.mjs";
import {
  installTransports,
  moveTransport,
  waitForTransport,
  setCourse,
  sailTransports,
  transportPlace,
} from "./pack-transport.mjs";
import { canBackfillPackResidents } from "./legacy-saves.mjs";
import { settleVisitSpeech } from "./visit-speech.mjs";
import { togglePack } from "./pack-toggle.mjs";
import {
  consume,
  settleCrafting,
  installItemCycle,
  settleItemCycle,
  settleSealedItems,
  settleVoyageCargo,
  reservedItem,
} from "./pack-items.mjs";
import { installSpecials } from "./pack-specials.mjs";
import forest from "./forest.json" with { type: "json" };
import { BOARDY } from "./boardyai.mjs";
import {
  rangeOf,
  wanders,
  inRange,
  rangeTest,
  walksHome, onDuty, scheduledVisit,
  lifeDataProblems,
  OFFSTAGE_STEPS,
  worldLife,
} from "./resident-home.mjs";
import { bedtime, residentAsleep } from "./resident-sleep.mjs";
import {
  dwellRule,
  startAttend, held, startStay, settleStay,
  startDwell as startDwellNow,
} from "./world/dwell.mjs";
const startDwell = (s, id) => dwellRule.on && startDwellNow(s, id);
import {
  guardOf,
  arriveAt,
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
import { madStrikes, settleFateCards } from "./world/fate-cards.mjs";
import { createWorld, seedRun } from "./world/create.mjs";
import { settleAcademy } from "./world/academy.mjs";
import {
  elysiumRefusalText,
  elysiumTalkTarget,
  elysiumTokenPortraitTarget,
  scatterElysiumToken as scatterElysiumTokenIn,
  settleStrandedWayfinder,
} from "./world/elysium-travel.mjs";
export { createWorld, seedRun };
// Mount missing packs while preserving the save's history.
export function installPacks(s) {
  const added = [],
    mounted = [];
  installTransports(s);
  s.crossings ??= {};
  s.packs ??= {};
  const fresh = newMemories();
  // A hub item added after this save was written joins it where it starts.
  for (const [id, item] of Object.entries(forest.initialState.items))
    if (!Object.hasOwn(s.items, id)) {
      s.items[id] = structuredClone(item);
      s.memories[id] ??= fresh[id];
    }
  for (const [id, person] of Object.entries(forest.people))
    if (person.place && !s.actors[id]) {
      s.actors[id] = {
        place: person.place,
        crossed: 0,
        lastTalk: -9,
        trust: startingTrust(id, actorIds),
      };
      addTrustLinks(s.actors, id);
      s.peaceUntil[id] = 0;
      s.memories[id] ??= fresh[id];
      if (s.motives) s.motives.grievances[id] ??= [];
    }
  // A crossing these rules no longer have, such as a home's old pond door,
  // leaves the save.
  for (const home of Object.keys(humanHomeGates))
    for (const id of [`pond-${home}`, `${home}-pond`])
      if (!crossings.some((c) => c.id === id)) delete s.crossings[id];
  const ways = new Set(authoredRouteEdges().map((e) => e.join(">")));
  for (const [id, known] of Object.entries(s.routeKnowledge || {})) {
    s.routeKnowledge[id] = known.filter(
      (e) => !e.some((p) => humanHomeGates[p]) || ways.has(e.join(">")),
    );
    restoreStationRoutes(s, id);
  }
  if (!s.doors) placeDoors(s);
  for (const pack of packDefinitions) {
    for (const c of pack.crossings) {
      s.crossings[c.id] ??= newCrossingState(c);
      if (c.unlockWhen) {
        delete s.crossings[c.id].phase;
        delete s.crossings[c.id].until;
      }
    }
    const previous = s.packs[pack.id];
    // A revised pack can add residents to an existing save.
    if (previous && !canBackfillPackResidents(pack, previous)) continue;
    if (!previous) {
      s.packs[pack.id] = newPackRecord(pack);
      mounted.push(pack);
    }
    for (const [id, a] of Object.entries(pack.avatars)) {
      if (previous && s.actors[id]) continue;
      if (s.actors[id]) throw new Error("A pack resident is already present.");
      s.actors[id] = {
        place: a.place,
        crossed: 0,
        lastTalk: -9,
        trust: startingTrust(id, actorIds),
        ...newTemperament(id), ...(a.exile && { exile: null }),
      };
      addTrustLinks(s.actors, id);
      s.peaceUntil[id] = 0;
      s.memories[id] = fresh[id];
      if (s.motives) s.motives.grievances[id] = [];
    }
    if (!previous)
      for (const [id, item] of Object.entries(pack.items || {})) {
        if (s.items[id]) throw new Error("A pack item is already present.");
        s.items[id] = { holder: item.holder, history: [] };
        s.memories[id] = fresh[id];
        added.push(id);
      }
    for (const id of Object.keys(pack.places)) s.memories[id] ??= fresh[id];
  }
  for (const pack of packDefinitions) installSpecials(s, pack);
  for (const pack of mounted)
    for (const [id, a] of Object.entries(pack.avatars))
      for (const [other, n] of Object.entries(a.bonds || {}))
        if (id !== other && Object.hasOwn(s.actors, other)) s.actors[id].trust[other] = n;
  installArcana(s);
  installItemCycle(s, added);
  installLife(s, travels);
  installRouteKnowledge(s);
  installWants(s);
}
// Travellers who learn the roads start from their home region's routes.
export function installRouteKnowledge(s) {
  s.routeKnowledge ??= {};
}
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
import {
  placeText,
  exits,
  sealedWays, sailingHome,
} from "./world/geography.mjs";
export { placeText, exits, sealedWays };
import {
  atticInterior,
  movesTo,
  reachable,
  homeRoute,
} from "./world/routing.mjs";
export { atticInterior, movesTo };
import { boxIdOpen, creditOpened } from "./world/boxes.mjs";
import {
  acceptTarot,
  discardTarot,
  dreamCard,
  installArcana,
  settleArcana,
} from "./world/arcana.mjs";
import { homeOf, restsAt } from "./world/home.mjs";
import {
  boxOffer, acceptCurse,
  placeOffer,
  lockedOffer,
  questOffers,
  residentOffer,
  residentOffers,
} from "./world/offers.mjs";
import { lapseOffer } from "./offer-chance.mjs";
import { settlePlaceCards } from "./quest-deck.mjs";
import { giveUpForGood, goneSince } from "./world/for-good.mjs";
import { buryShade, burialWithheld } from "./world/burial.mjs";
import { guestHarmed, officesFall } from "./world/office.mjs";
import { settleGuardShields } from "./guard-shields.mjs";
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
  setOffstage,
  tradePossible,
} from "./world/legal-actions.mjs";
export { canTrade, canUse, knownActors, legalActions, matchingActions, tradePossible };
import {
  dwelling,
  plan,
  plannedActions,
  prepareResidentLamp,
  routeBetween,
  stepToward,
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
  expects, nearbyWantedItem, needed,
  refusalReason, saidWant, shareDecision,
  tradeWilling, willingToGive,
} from "./world/social.mjs";
export { REFUSAL_REASONS, REFUSED_VERBS, expects, willingToGive };
export const accompanyDecision = (s, actor, companion, destination, routeApproved = false) =>
  accompanyDecisionIn(s, actor, companion, destination, routeApproved, routeBetween);
export { homeOf };
// Avatars that became residents of a shared world (#1846) take a want at once.
export const fillSeatWants = (s) => fillWants(s, wantAPI(s), true);
export function wantAPI(s) {
  return {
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
    (["move", "retreat", "sent-home"].includes(entry.verb) ||
      (entry.verb === "accompany" && entry.accepted))
  )
    s.arrival = {
      seq: entry.seq,
      fromLocationId: entry.fromLocationId,
      locationId: entry.locationId,
    };
  rememberEvent(s, entry);
  witnessKnowledge(
    s,
    entry,
    (id) =>
      entityActive(s, id) && (!controlledByHuman(s, id) || humanPresent(s, id)),
    authoredKnowledgeTopics(),
  );
  if (!isOffstage()) trimLog(s);
}

import { laneTalkFacts, laneFact } from "./world/lanes.mjs";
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
  creditOpened(before, s, actor);
  dropOpenedBoxQuests(s);
  wakeSleepers(s, before, []);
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
  DEFEATS_TO_SEND_HOME, closeStandoff,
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
    announce: (shield, ruler, home) => addLog(s, "World",
      `${theName(shield)} scatters as ${nameOf(ruler)} takes office. Return it to ${nameOf(home)} to restore the guard.`,
      { kind: "narration", actorId: ruler, itemId: shield, locationId: home, witnesses: [actor] }),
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
  const joined = actors.some((id) => controlledByHuman(s, id));
  for (const actor of actors) {
    const own = unplayedAvatar(s, actor) && humanAvatar(actor);
    if (own && own.home.id === from && s.items[own.item.id]?.holder === actor)
      s.items[own.item.id].holder = from;
    if (through) s.actors[actor].crossed += 1;
    arriveAt(s.actors[actor], from, destination);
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

// Each invitation permits its destination and advances the resident's itinerary.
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
// An act against a resident lowers its trust in the human who did it:
// a threat 2 (3 when it demands an item), a strike 1 on whom it landed.
function wrongedBy(s, a, entry) {
  if (!controlledByHuman(s, a.actor)) return;
  const wrong =
    a.kind === "threaten"
      ? [a.target, a.item ? TRUST_LOSS.threatenForItem : TRUST_LOSS.threaten]
      : a.kind === "attack"
        ? [entry.targetId ?? a.target, TRUST_LOSS.attack]
        : null;
  if (wrong && s.actors[wrong[0]] && !controlledByHuman(s, wrong[0]))
    loseTrust(s, wrong[0], a.actor, wrong[1]);
}
function trustGiver(s, recipient, item, giver) {
  if (needed(s, recipient, item)) gainTrust(s, recipient, giver);
}
// Wait clears losses at a sanctuary. Sleep lasts until something changes.
function rest(s, actor, here, sleep = false) {
  if (standoffFor(s, actor)) return;
  if (restsAt(actor, here) && s.defeats?.[actor]) delete s.defeats[actor];
  if (sleep && !s.actors[actor].sleeping)
    s.actors[actor].sleeping = {
      since: s.turn,
      place: here,
      present: bodiesAt(s, here),
    };
}
// Who is physically in the world here: being met is not arriving; appearing is.
const bodiesAt = (s, place) =>
  actorIds
    .filter(
      (id) =>
        s.actors[id].place === place &&
        (controlledByHuman(s, id) ? humanPresent(s, id) : entityActive(s, id)),
    )
    .sort();
const witnessesAt = (s, place) =>
  knownActors(s, place)
    .filter((id) => !controlledByHuman(s, id) || humanPresent(s, id))
    .sort();
// Sleep always ends by the next light change, so no sleep is longer than one
// light period. A long rest needs half of one: two cannot both begin and end
// within one light period, so a sanctuary dreams at most once per period.
export const LONG_SLEEP_TURNS = DAYLIGHT_TURNS / 2;
// A sleeper wakes in the place it now stands. A sleep of LONG_SLEEP_TURNS or
// more in the sanctuary where it fell asleep is a long rest; a shorter one
// there is a short rest that only clears losses.
function wakeUp(s, id, woke, text) {
  const actor = s.actors[id], z = actor.sleeping, here = actor.place;
  delete actor.sleeping;
  const sanctuary = here === z.place && restsAt(id, here),
    long = sanctuary && s.turn - z.since >= LONG_SLEEP_TURNS;
  if (sanctuary && s.defeats?.[id]) delete s.defeats[id];
  renewWant(s, id, wantAPI(s));
  const dream = long ? wake(s, id, wantAPI(s)) : null;
  if (dream === "glimpse") storeDream(s, id, s.turn, { card: actor.glimpse.id, text: null });
  addLog(s, "World", text, {
    kind: "action",
    actorId: id,
    verb: "wait",
    locationId: here,
    witnesses: witnessesAt(s, here),
    woke,
    ...(long ? { rest: "long" } : {}),
    ...(dream ? { dream } : {}),
  });
}
// After the lamp burns, compare with the prior round to wake sleepers whose scene changed.
function wakeSleepers(s, before, voyages) {
  for (const id of actorIds) {
    const z = s.actors[id].sleeping;
    // A resident's sleep keeps its schedule (residentRound).
    if (!z || z.until !== undefined) continue;
    // A traveller arriving or leaving is named before a resident.
    const first = (list) =>
      list.find((x) => controlledByHuman(s, x)) ?? list[0];
    const who = nameOf(id),
      here = s.actors[id].place,
      now = bodiesAt(s, z.place).filter((x) => x !== id),
      came = first(now.filter((x) => !z.present.includes(x))),
      left = first(z.present.filter((x) => x !== id && !now.includes(x))),
      dock = voyages.find((v) => v.kind === "arrive" && v.dock === z.place),
      was = exits(before, z.place, id),
      ways = exits(s, z.place, id);
    const light = s.turn > z.since && s.turn % DAYLIGHT_TURNS === 0,
      dusk = Math.floor(s.turn / DAYLIGHT_TURNS) % 2;
    const [, woke, text] =
      [
        [here !== z.place, "moved", `wakes in ${nameOf(here)}`],
        [came, "arrival", `wakes as ${came && nameOf(came)} arrives`],
        [left, "departure", `wakes as ${left && nameOf(left)} leaves`],
        [
          ways.some((to) => !was.includes(to)),
          "crossing",
          "wakes as a way opens here",
        ],
        [
          was.some((to) => !ways.includes(to)),
          "crossing",
          "wakes as a way here closes",
        ],
        [standoffFor(s, id), "threat", "wakes to a threat"],
        [
          dock,
          "dock",
          `wakes as ${dock && nameOf(transports[dock.id].place)} docks`,
        ],
        [light && dusk, "dusk", "wakes at dusk"],
        [light, "dawn", "wakes at dawn"],
        [s.turn - z.since >= SLEEP_TURNS, "rested", "wakes, rested"],
      ].find(([hit]) => hit) ?? [];
    if (woke) wakeUp(s, id, woke, `${who} ${text}.`);
  }
}
// --- Rules 100: world life (resident-home, -sleep, -guard) ---------------
function logResidentDream(s, seen, event) {
  if (event.kind === "dream" && s.memories?.[event.id]) storeDream(s, event.id, s.turn, { card: event.taken.picked, text: null });
  if (!seen(event.place)) return;
  const { text, detail } = residentDreamEntry(event, nameOf, witnessesAt(s, event.place));
  addLog(s, "World", text, detail);
}
// Talk, threats, a bell in the room, and movement wake a resident until its next bedtime.
function wakeResident(s, id) {
  if (!residentAsleep(s, id)) return false;
  delete s.actors[id].sleeping;
  return true;
}
// Where a resident's want would take it, or null.
function wantPlace(s, id) {
  const home = levelReturnHome(s, id);
  if (home) return home;
  const want = wantOf(s, id);
  if (!want || resting(s, id)) return null;
  if (want.kind === "place") return want.target;
  if (!entityActive(s, want.target)) return null;
  if (want.kind === "person") return s.actors[want.target]?.place ?? null;
  if (want.kind === "item" && rootHolder(s, want.target) !== id)
    return keptByOffice(s, rootHolder(s, want.target), want.target) ? null : itemPlace(s, want.target);
  return null;
}
function seeks(s, id) {
  const goal = wantPlace(s, id);
  return Boolean(goal) && wanders(s, id) && inRange(s, id, goal);
}
const OFFSTAGE_PLAYS = ["talk", "ask", "trade", "give", "take", "drop", "eat"];
function lightPlays(s, round, acted) {
  if (!worldLife.on) {
    delete s.offstageSchedule;
    return [];
  }
  const seen = new Set(humanAvatarIds
    .filter((id) => humanPresent(s, id)).map((id) => s.actors[id].place));
  const eligible = (id) =>
    !acted.includes(id) && !controlledByHuman(s, id) &&
    (isPackActor(id) || unplayedAvatar(s, id)) && entityActive(s, id) &&
    !seen.has(s.actors[id].place) && !residentAsleep(s, id) && !standoffFor(s, id);
  const boundary = s.turn % DAYLIGHT_TURNS === 0;
  const watch = new Set(localWatchExchanges(s));
  const due = new Set(dueOffstageResidents(s, () => actorIds.filter((id) => !watch.has(id) && eligible(id)).sort()));
  const played = [];
  for (const id of [...new Set([...due, ...watch])].sort()) {
    if (!eligible(id)) continue;
    const seq = s.eventSeq ?? s.log.length;
    setOffstage(true);
    try {
      const exchange = !boundary && watch.has(id)
        ? watchExchange(s, id, plannedActions(s, id), expects, standoffFor) : null;
      const action = exchange ?? (boundary || due.has(id) ? plan(s, id).action : null);
      if (!OFFSTAGE_PLAYS.includes(action?.kind)) continue;
      prepareResidentLamp(s, id);
      perform(s, action, round, [id, action.target].filter(Boolean));
      played.push(id);
    } finally {
      setOffstage(false);
      s.log = s.log.filter(
        (e) =>
          e.seq <= seq || seen.has(e.locationId) || seen.has(e.fromLocationId),
      );
      trimLog(s);
    }
  }
  return played;
}
// After the cast has acted: who falls asleep or rises, then the walk home
// and, by day, one step toward a want for each resident where no player is.
// Sorted ids, at most OFFSTAGE_STEPS steps, starting further on each turn.
function residentRound(s, acted) {
  if (!worldLife.on) return;
  const occupied = new Set(
    actorIds
      .filter((id) => controlledByHuman(s, id) && humanPresent(s, id))
      .map((id) => s.actors[id].place),
  );
  const seen = (place) => occupied.has(place);
  const life = actorIds
    .filter(
      (id) =>
        !controlledByHuman(s, id) &&
        (!humanAvatar(id) || residentAvatar(s, id)) &&
        entityActive(s, id),
    )
    .sort();
  for (const id of life) {
    const a = s.actors[id],
      z = a.sleeping;
    if (a.homeward && a.place === homeOf(id, s)) delete a.homeward;
    if (z?.until !== undefined) {
      if (s.turn >= z.until || a.place !== z.place || standoffFor(s, id)) {
        const rested = s.turn >= z.until && a.place === z.place && !standoffFor(s, id);
        const before = a.level;
        wakeResident(s, id);
        const dream = rested ? finishResidentDream(s, id, (e) => logResidentDream(s, seen, e)) : null;
        if (a.level !== before) acted = [...acted, id];
        if (!dream && seen(a.place)) addLog(s, "World", `${nameOf(id)} wakes.`, { kind: "narration", actorId: id, locationId: a.place });
      }
      continue;
    }
    const w = bedtime(s, id);
    if (
      z ||
      !w ||
      a.slept === w.start ||
      standoffFor(s, id) ||
      transportPlace(a.place)
    )
      continue;
    // A resident with a home sleeps there only (rules 133), and a roamer where
    // it stays: away, it walks home at its own pace (dwell holds each step), then sleeps
    // if the window is still open. An avatar with no range sleeps where it
    // stands, as before.
    const home = homeOf(id, s);
    prepareResidentLamp(s, id, home);
    if (rangeOf(s, id) !== null && !wanders(s, id) && home && a.place !== home) {
      if (
        entityActive(s, home) &&
        stepToward(s, id, home).action?.kind === "move"
      )
        a.homeward = true;
      continue;
    }
    a.slept = w.start;
    a.sleeping = { since: s.turn, place: a.place, until: w.end };
    if (seen(a.place))
      addLog(s, "World", `${nameOf(id)} falls asleep.`, {
        kind: "narration",
        actorId: id,
        locationId: a.place,
      });
  }
  const daytime = Math.floor(s.turn / DAYLIGHT_TURNS) % 2 === 0;
  const walkers = life.filter(
    (id) =>
      !acted.includes(id) &&
      !s.actors[id].sleeping &&
      !seen(s.actors[id].place) &&
      !standoffFor(s, id) &&
      s.peaceUntil[id] <= s.turn &&
      (rangeOf(s, id) !== null || s.actors[id].homeward || onDuty(s, id)),
  );
  const start = walkers.length ? s.turn % walkers.length : 0;
  const moved = [];
  let steps = 0;
  for (const id of [...walkers.slice(start), ...walkers.slice(0, start)]) {
    if (steps >= OFFSTAGE_STEPS) break;
    const a = s.actors[id],
      here = a.place,
      home = homeOf(id, s),
      open = Boolean(home) && entityActive(s, home);
    const sailsHome = transportPlace(here) && open && walksHome(s, id) && Boolean(homeRoute(s, here, home, id));
    const ashore = transportPlace(here) && !sailsHome && exits(s, here, id).find((p) => !transportPlace(p));
    if (transportPlace(here) && !ashore && !sailsHome) continue;
    if (!open) delete a.homeward;
    const goal = wantPlace(s, id), settled = dwelling(s, id), roams = wanders(s, id);
    if (roams && open) settleStay(s, id, home, goal);
    const visit = !a.homeward && scheduledVisit(s, id);
    const stop = visit && (levelReturnHome(s, id) || visit);
    let target = ashore || stop;
    if (!target && open && (!settled || bedtime(s, id)) && here !== home && walksHome(s, id))
      target = home;
    if (!target && !settled && !held(s, id) && daytime && seeks(s, id))
      target = goal;
    if (!target || target === here) continue;
    steps += 1;
    prepareResidentLamp(s, id, target);
    const step = (target === home ? sailingHome(() => stepToward(s, id, target, null)) : stepToward(s, id, target)).action;
    const to = step?.kind === "move" ? step.target : null;
    if (!to || (transportPlace(to) && target !== home)) { if (!to && roams) delete a.homeward; continue; }
    travel(s, id, to);
    if (to === home) delete a.homeward;
    if (roams && (to === goal || to === home)) startStay(s, id, to === home);
    moved.push(id);
    if (seen(to) || seen(here))
      addLog(
        s,
        "World",
        seen(to)
          ? `${nameOf(id)} arrives.`
          : `${nameOf(id)} leaves for ${nameOf(to)}.`,
        {
          kind: "narration",
          actorId: id,
          locationId: seen(to) ? to : here,
          fromLocationId: here,
        },
      );
  }
  if (!moved.length) return;
  // Walking in where the player is, a resident is met there and then, as a
  // player's own arrival meets who is there (rules 101, #2248).
  const by = s.actors[currentActor(s)].place;
  if (moved.some((id) => s.actors[id].place === by)) meetCast(s);
  // Arriving meets a want for a place; two who meet off-stage meet a want
  // to talk, as a rules fact without speech.
  const api = wantAPI(s);
  settleWants(s, moved, api);
  for (const id of moved.sort()) {
    const want = wantOf(s, id),
      other = want?.kind === "person" ? want.target : null;
    if (other && s.actors[other]?.place === s.actors[id].place && !s.actors[other].sleeping && entityActive(s, other)) {
      openGateOnTalk(s, id, other);
      settleWants(s, [id, other], api, { kind: "talk", actor: id, target: other });
    }
  }
}
// A battle ends after one full round without a Strike: every combatant has
// played since the last Strike and none of those plays was one. A Strike
// starts the round again; an arrival must play before it can complete.
function perform(s, a, round = null, settle = []) {
  const hands = handSnapshot(s), from = s.actors[a.actor].place;
  const stale = staleWants(s, actorIds, a.actor, wantAPI(s));
  settleCrossingUnlocks(s, sensesFor(s));
  settleStandoffs(s); // anyone who walked in joins before playing
  const conflict = standoffFor(s, a.actor);
  const result = performPlay(s, a, round, settle, hands, stale);
  settlePlaceCards(s, a.actor, wantAPI(s), from);
  settleLost(s, wantAPI(s), a);
  settleInvitedPlaces(s);
  settleWatchWants(s, hands);
  settleHeldItems(s, hands);
  settleCarriedFuel(s, addLog);
  settleClaims(s);
  if (a.kind === "wait")
    settleWants(s, wantActors(s, [a.actor, ...settle]), wantAPI(s), a, stale);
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
  return result;
}
function performPlay(s, a, round = null, settle = [], hands = handSnapshot(s), stale = []) {
  const who = nameOf(a.actor);
  const firstCrossing = actorIds.every((id) => s.actors[id].crossed === 0);
  const here = s.actors[a.actor].place;
  const witnesses = [
    ...actorIds.filter(
      (id) =>
        entityActive(s, id) &&
        s.actors[id].place === here &&
        (!controlledByHuman(s, id) || humanPresent(s, id)),
    ),
    ...ids.filter((id) => entityActive(s, id) && itemPlace(s, id) === here),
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
  if (a.kind === "read") return readBook(s, a, witnesses, addLog);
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
  const holder = holderBefore(s, a);
  const pressure = pressureBeforeGive(s, a);
  const returningLamp = a.kind === "give" && returnsPondLamp(s, a);
  const usefulGift =
    a.kind === "give" && !returningLamp &&
    (valueOf(s, a.target, a.item) >= 5 || needed(s, a.target, a.item));
  let text = a.text;
  let topicChoice = null;
  let requestAccepted = false;
  let chosen = false;
  let refusal = null;
  let affected = null, arrival = null, combat = null, invitation = null, led = [];
  let elysiumModel, portraitModel;
  switch (a.kind) {
    case "radio":
      s.items[RADIO_ITEM].radioOn = a.radioOn;
      break;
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
        joinTrip(s, a.target, here, a.destination);
        led = [a.target];
        const through = travelParty(s, [a.actor, a.target], a.destination);
        text += ` ${nameOf(a.target)} agrees. They travel together.`;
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
        routeBetween,
      });
      text += outcome.text;
      combat = outcome.combat;
      arrival = outcome.arrival;
      break;
    }
    case "move": {
      const guard = guardOf(s, here, a.target);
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
      transfer(s, a.item, here, a.text);
      break;
    case "eat":
      if (a.target) {
        requestAccepted = shareDecision(s, a.actor, a.target);
        if (!requestAccepted) {
          refusal = resentment(s, a.target, a.actor)
            ? "grudge"
            : "wants-something-else";
          text = `${text.replace(/\.$/u, "")}? ${nameOf(a.target)} declines.`;
          break;
        }
      }
      consume(s, a.item);
      break;
    case "give":
    case "trade": {
      const turn = s.turn - 1;
      const gift = a.kind === "give" ? packGiveChoice(s, a, { turn }) : null;
      if (gift) {
        requestAccepted = chosen = true;
        text = choiceText(applyPackChoice(s, gift, { mode: "give", turn }), a.actor);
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
      if (a.kind === "trade") transfer(s, a.receive, a.actor, a.text);
      else if (keepsForGood(a.target)) giveUpForGood(s, a.item);
      else portraitModel = elysiumTokenPortraitTarget(s, a.actor, a.target, a.item, here, pressure);
      break;
    }
    case "bury": buryShade(s, a.target); break;
    case "ring":
      // Any sound made here disturbs the residents resting here.
      for (const line of disturb(s, here)) text += ` ${line}`;
      for (const id of actorIds)
        if (s.actors[id].place === here && wakeResident(s, id))
          text += ` ${nameOf(id)} wakes.`;
      if (a.fixture) {
        soundFixture(s, a.fixture);
        break;
      }

      s.locations.pond.answer =
        s.locations.pond.answer === "hush" ? null : s.locations.pond.answer;
      s.items.bell.ringing = 3;
      remember(s, "bell", a.text);
      break;
    case "talk": {
      const turn = s.turn - 1,
        told = packTalkChoice(s, a, { turn });
      if (told?.topicId) topicChoice = told;
      else if (told?.replyText) text = told.replyText;
      else if (told)
        text = choiceText(
          applyPackChoice(s, told, { mode: "talk", turn }),
          a.actor,
        );
      elysiumModel = elysiumTalkTarget(s, a.actor, a.target);
      const woken = wakeByVoice(s, a.target),
        roused = wakeResident(s, a.target);
      if (woken) text += ` ${woken}`;
      else if (roused) text += ` ${nameOf(a.target)} wakes.`;
      s.actors[a.actor].lastTalk = s.turn;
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
    default:
      throw new Error("Unknown act.");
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
  const sourceSeq = event.seq;
  if (a.kind === "threaten")
    standoffFor(s, a.actor).sourceSeq = s.log.at(-1).seq;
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
  if (repair) closeRepaired(s, repair);
  settleCompany(s, entityActive);
  if (a.kind === "talk") { talkKnowledge(s, a, event, topicChoice, addLog); openGateOnTalk(s, a.actor, a.target); }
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
  recordLearning(s, a, learningStart, s.log.at(-1));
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
  settleWants(
    s,
    wantActors(s, [
      a.actor,
      ...(s.actors[a.target] ? [a.target] : []),
      ...settle,
    ]),
    wantAPI(s),
    ["ask", "give", "trade", "eat"].includes(a.kind)
      ? {
          ...a,
          accepted: !a.target || requestAccepted,
          ...(handover ? { pressured: true } : {}),
          ...(chosen ? { chosen: true } : {}),
        }
      : { ...a, led },
    stale,
  );
  if (a.kind === "talk") talkQuest(s, a.actor, a.target, wantAPI(s));
  if (a.kind === "talk" && s.actors[a.target] && controlledByHuman(s, a.actor))
    talkRumours(s, a.actor, a.target);
  // Resolved plays, and only those, can advance a crossing's signal.
  if (round)
    noteAct(s, a, here, holder, round, sensesFor(s), (line, locationId) =>
      addLog(s, "World", line, { locationId }),
    );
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
  // Answering the request is the invited avatar's action for this round.
  return invitation ? a.target : null;
}

export function play(
  s,
  action,
  expectedRevision = s.revision,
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
    settleStrandedWayfinder(next);
    settleHeldItems(next, handSnapshot(s));
    settleLamp(next);
    settleCrossingUnlocks(next, sensesFor(next));
    settleStationExits(next);
    settleAcademy(s, next);
    settleQuests(next);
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
  if (exact.kind === "accept") {
    if (exact.tarot !== undefined)
      acceptTarot(next, actor, exact.tarot, (text, detail) => addLog(next, "World", text, detail));
    else if (exact.curse) acceptCurse(s, next, actor, exact.box, transfer, (text, detail) => addLog(next, "World", text, detail));
    else {
      const asked = exact.box
        ? boxOffer(next, exact.box, actor)
        : exact.place
          ? placeOffer(next, actor)
          : residentOffer(next, actor, exact.target);
      holdQuest(next, actor, asked.want, asked.id);
      if (!exact.box && !exact.place) lapseOffer(next, actor);
    }
    next.revision += 1;
    settleFateCards(next, s);
    settleGuardService(next, s, actor);
    validateWorld(next);
    return { ok: true, state: next };
  }
  lapseOffer(next, actor);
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
  // Crossings open before the play decide whether a signal refreshes them.
  const round = beginRound(s, sensesFor(next));
  next.turn += 1;
  next.revision += 1;
  if (next.actors[actor].sleeping && !exact.sleep)
    wakeUp(next, actor, "chose", `${nameOf(actor)} wakes.`);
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
          next.actors[id].place === next.actors[actor].place,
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
  // A box this play opened pays one XP, once per avatar per box (rules 133).
  creditOpened(s, next, actor);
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
    perform(next, read ?? plan(next, id).action, round, residents);
  }
  const rings = next.log.filter(
    (entry) =>
      entry.turn === next.turn &&
      entry.verb === "ring" &&
      entry.itemId === "bell" &&
      !entry.generated,
  );
  // A fresh ring lasts three plays. Other bells keep their own time.
  if (!rings.length)
    next.items.bell.ringing = Math.max(0, next.items.bell.ringing - 1);
  const cast = [actor, respondent, ...residents].filter(Boolean);
  residentRound(next, [...cast, ...lightPlays(next, round, cast)]);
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
  settleCarriedFuel(next, addLog);
  settleCrossingUnlocks(next, sensesFor(next));
  // Break unfinished signals and narrate crossings that opened or closed.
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
  wakeSleepers(next, s, voyages);
  if (stops() && unmetAt(next, next.actors[currentActor(next)]?.place)) meetCast(next);
  // Regrowth and kits follow the light and long rests.
  settleItemCycle(next, nameOf, worldLine);
  reviseStalledWants(
    next,
    wantActors(next, residents).filter(
      (id) => !controlledByHuman(next, id),
    ),
    wantAPI(next),
    s,
  );
  fadeTrust(next);
  settleLost(next, wantAPI(next));
  pruneTalkQuests(next, wantAPI(next));
  fillWants(next, wantAPI(next));
  if (
    exact.kind === "talk" &&
    next.actors[exact.target]?.place === next.actors[actor].place
  )
    talkQuest(next, actor, exact.target, wantAPI(next));
  const seenPlaces = new Set(humanAvatarIds.filter((id) => humanPresent(next, id)).map((id) => next.actors[id].place));
  settleHomeLevels(next, exits, wantAPI(next).reachable, (e) => logResidentDream(next, (p) => seenPlaces.has(p), e));
  settleFateCards(next, s);
  officesFall(next);
  burialWithheld(next);
  settleCrowns(next);
  // A round of waits still ends a standoff nobody would carry on.
  settleStandoffs(next);
  settleArcana(next, actor, s.eventSeq ?? s.log.length, (text, detail) => addLog(next, "World", text, detail), s);
  settleSealedItems(next, nameOf, worldLine);
  settleGuards(next);
  settleCompany(next, entityActive);
  settleVisitSpeech(s, next, exact);
  for (const [id, allowance] of Object.entries(
    next.sharedMigration?.inventoryAllowances || {},
  )) {
    const count = Math.min(allowance, carried(next, id).length);
    if (count <= 3) delete next.sharedMigration.inventoryAllowances[id];
    else next.sharedMigration.inventoryAllowances[id] = count;
  }
  settleStrandedWayfinder(next);
  settleHeldItems(next, handSnapshot(s));
  settleLamp(next);
  settleStationExits(next);
  settleAcademy(s, next, exact, (place) =>
    addLog(next, "World", `The Academy opens the door to ${nameOf(place)}.`, {
      actorId: actor,
      locationId: next.actors[actor].place,
      witnesses: [actor],
    }),
  );
  settleQuests(next);
  noteRumours(s, next, wantAPI(next), wantAPI(s));
  if (dayOf(next) !== dayOf(s)) dailyRumours(next, wantAPI(next));
  settleGuardService(next, s, actor);
  validateWorld(next);
  // Solo sleep advances until a wake, a refused play, or the sleep cap.
  let slept = next;
  if (!s.actors[actor].sleeping && !sharedEnabled(next))
    for (let i = 0; i < SLEEP_TURNS && slept.actors[actor].sleeping; i++) {
      const on = play(
        slept,
        legalActions(slept, actor).find((a) => a.sleep),
        slept.revision,
        actor,
      );
      if (!on.ok) break;
      slept = on.state;
    }
  return { ok: true, state: slept };
}
// World objects remain mutable after validation, including their nested state.
// Validate the actual value being persisted, never its earlier object identity.
export function encodeSave(s) {
  validateWorld(s);
  return JSON.stringify(s);
}
export function decodeSave(text) {
  const s = JSON.parse(text);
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
    validateWorld(s);
  } catch (error) {
    // A save that cannot be read starts fresh; it never surfaces a crash.
    if (error instanceof TypeError) return validateWorld(null);
    throw error;
  }
  return validateWorld(s);
}
