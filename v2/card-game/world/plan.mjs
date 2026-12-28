import { isElysiumModelToken } from "../elysium-models.mjs";
import { settleLamp } from "../lamp-state.mjs";
import { reconsiderPlan } from "../learning.mjs";
import { knownRoute, routeEdges } from "../roaming-routes.mjs";
import {
  awayAvatar,
  controlledByHuman,
  currentActor,
  humanAvatar,
  humanPresent,
} from "../human-cast.mjs";
import { resentment, valueOf } from "../motives.mjs";
import { questFactId } from "../knowledge.mjs";
import { heardDelivery, wantedPlace } from "./talk-knowledge.mjs";
import { toldWant } from "../talk-quest.mjs";
import { hostile } from "./factions.mjs";
import { helpOffers } from "./help-cards.mjs";
import { firstLoafIntent } from "./first-loaf.mjs";
import { nextStop } from "./shared-walk.mjs";
import { grievancePlay } from "./grievance-response.mjs";
import { walkingWatch, watchDrink, watchExchange } from "./watch.mjs";
import { shieldlessGuardId, unclaimedShields, wearsShield } from "../guard-shields.mjs";
import { factions, membersOf } from "../faction.mjs";
import { chooseHeldItem } from "../held-item.mjs";
import {
  DREAM_FROM,
  heldOf,
  layItemCopies,
  levelReturnHome,
  tradePayment,
  matchesMeal,
  matchesWantedItem,
  missingLayItems,
  newWant,
  quietWant,
  resting,
  travels,
  wantOf,
} from "../want.mjs";
import { keepReason } from "../life.mjs";
import {
  avoidsStandoffs,
  entityActive,
  makerChoice,
  packActorIds,
  packPeople,
} from "../pack-registry.mjs";
import { stagedWants } from "../want-talk.mjs";
import { pipWaitsForLamp, stationLampErrand } from "../pond-lamp-loan.mjs";
import {
  VOYAGE,
  berthOpen,
  transportArrival,
  transportPlace,
} from "../pack-transport.mjs";
import { reservedItem } from "../pack-items.mjs";
import forest from "../forest.json" with { type: "json" };
import { connectedHumans } from "../boardyai.mjs";
import {
  drawnAway,
  escortBlocksMove,
  inRange,
  keepsHome,
  rangeOf,
  scheduledVisit,
  walksHome,
  wanders,
  wayHome,
  worldLife,
} from "../resident-home.mjs";
import {
  attending,
  dwellRule,
  dwelling as dwellingNow,
  held,
} from "./dwell.mjs";
import { things } from "./catalog.mjs";
import { hasSpace as hasItemSpace, itemPlace, rootHolder } from "./items.mjs";
import { exits } from "./geography.mjs";
import { lampBurns } from "./trail-light.mjs";
import {
  homeRoute,
  routeBetween as routeBetweenIn,
  toward as towardIn,
  voyageAction,
} from "./routing.mjs";
import { homeOf } from "./home.mjs";
import { isDoomCard } from "./prophecy.mjs";
import { OFFICES, heldCrown } from "./office-authority.mjs";
import { claimsOffice, crownCarried, crownWant } from "./office.mjs";
import { bringLeg } from "./escort.mjs";
import { expects, learnedSharing, nearbyWantedItem, needed, priorRefusal, quotedPayment, shareDecision, willingToGive } from "./social.mjs";
import { fightersOf, outranks, standoffFor } from "./standoffs.mjs";
import { wildFoe as wildFoeOf } from "./wilderness.mjs";
import {
  legalActions,
  planningReadsFor,
  withPlanningReads,
} from "./legal-actions.mjs";
import { getDesireRanker } from "./desire-ranker.mjs";
import { itemDesireOf, placeDesireOf } from "./ecosystem.mjs";
import { inRansomTruce, isWithdrawn, ransomOf, vengeanceOf } from "./mythic-wrath.mjs";
import { beastLairOf, beastTargetInLair } from "./mythic-labyrinth.mjs";
import {
  getPlanRanker,
  idleRankerFor,
  rankAction,
  rankerFor,
  recordRankerTelemetry,
} from "./ranker.mjs";

const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];
const hasSpace = (s, actor, id) => hasItemSpace(s, actor, id, ids);
const ACQUIRE_VERBS = new Set(["take", "steal", "ask", "threaten"]);
const isProtectedItem = (s, item) =>
  isElysiumModelToken(item) || reservedItem(s, item) || isDoomCard(item);
const factionPeers = (s, a) => {
  let lists = null;
  return (b) => Boolean(a && b) &&
    (lists ??= factions().map((f) => membersOf(s, f)).filter((members) => members.includes(a))).some((members) => members.includes(b));
};

// Arrivals always record a stay (so a browser and the shared engine agree);
// story suites hold world life off, and are not held by one.
export const dwelling = (s, id) =>
  dwellRule.on &&
  worldLife.on &&
  ((dwellingNow(s, id) && !walkingWatch(s, id)) ||
    (attending(s, id) &&
      Object.keys(s.actors).some(
        (h) =>
          controlledByHuman(s, h) &&
          humanPresent(s, h) &&
          s.actors[h].place === s.actors[id].place,
      )));

export const routeBetween = (s, from, target, actor = null) =>
  routeBetweenIn(s, from, target, actor, planningReadsFor(s));
const toward = (s, actor, target, reads = planningReadsFor(s)) =>
  towardIn(s, actor, target, legalActions, reads);

// A resident may quietly choose its own prop before deciding its next play.
export function prepareResidentLamp(s, actor, target = null) {
  if (controlledByHuman(s, actor) || s.items.lamp.holder !== actor) return;
  const want = wantOf(s, actor), here = s.actors[actor].place;
  const destination = target || (s.actors[actor].homeward ? homeOf(actor, s) : null) || levelReturnHome(s, actor) || (want?.kind === "place" ? want.target :
    want?.kind === "person" ? wantedPlace(s, actor, want) :
    want?.kind === "item" && want.step?.verb === "bring" ? (rootHolder(s, want.target) === actor ? want.step.at : itemPlace(s, want.target)) : null);
  let choice;
  if (destination && destination !== here && !routeBetween(s, here, destination, actor)) {
    // Gate.light describes the resource, not the required on/off state.
    // Probe actual authored routes; never mutate public planning input.
    for (const heldItem of [null, "lamp"]) {
      const probe = { ...s,
        actors: { ...s.actors, [actor]: { ...s.actors[actor], heldItem } },
        items: { ...s.items, lamp: { ...s.items.lamp } },
      };
      settleLamp(probe);
      if (routeBetween(probe, here, destination, actor)) { choice = heldItem; break; }
    }
  } else if (want?.target === "lamp" && typeof want.lit === "boolean")
    choice = want.lit ? "lamp" : null;
  if (choice === undefined) return;
  chooseHeldItem(s, actor, choice);
  settleLamp(s);
}

export function plan(s, actor = currentActor(s), canExecute = null) {
  return withPlanningReads(() => readPlan(s, actor, canExecute));
}
function readPlan(s, actor, canExecute) {
  if (!s.actors[actor] || !entityActive(s, actor)) return { action: null };
  if (!controlledByHuman(s, actor)) {
    const conflict = standoffFor(s, actor);
    const verb = conflict ? "attack" : "threaten";
    const acts = legalActions(s, actor);
    const prey = beastTargetInLair(s, actor, (id) => {
      if (conflict && !fightersOf(conflict).includes(id)) return false;
      const a = acts.find((x) => x.kind === verb && x.target === id);
      return Boolean(a && (!canExecute || canExecute(a)));
    });
    if (prey) return { action: acts.find((x) => x.kind === verb && x.target === prey) };
    if (!conflict && beastLairOf(s, actor) === s.actors[actor].place) {
      const idle = acts.find((x) => x.kind === "wait" && !x.sleep && (!canExecute || canExecute(x)));
      if (idle) return { action: idle };
    }
  }
  const arrival = transportArrival(s, actor);
  const landing =
    arrival &&
    legalActions(s, actor).find(
      (a) => a.kind === "move" && a.target === arrival,
    );
  if (landing) return { action: landing };
  if (!controlledByHuman(s, actor)) {
    const awaitsVale = actor === "moth" && s.opening?.crossed === false && s.actors[actor].place === "pond";
    if ((awaitsVale || isWithdrawn(s, actor)) && !standoffFor(s, actor)) {
      const acts = plannedActions(s, actor).filter((a) => !canExecute || canExecute(a));
      const idle = acts.find((a) => a.kind === "wait" && !a.sleep) || acts[0];
      if (idle) return { action: idle };
    }
    if (vengeanceOf(s, actor) || ransomOf(s, actor)) {
      const acts = plannedActions(s, actor).filter((a) => !canExecute || canExecute(a));
      if (acts.length) return wantPlan(s, actor, acts);
    }
  }
  if (actor === "moth" && !controlledByHuman(s, actor) && !standoffFor(s, actor)) {
    const errand = stationLampErrand(s);
    const step = errand && legalActions(s, actor).find(a => errand(a) && expects(s, a));
    if (step) return { action: step };
  }
  if (actor === shieldlessGuardId) {
    const claim = unclaimedShields(s);
    const acts = claim.length ? legalActions(s, actor) : [];
    const lift = acts.find((a) => a.kind === "take" && claim.some((f) => f.shield === a.item));
    if (lift) return { action: lift };
    if (claim.length && !standoffFor(s, actor)) {
      const here = s.actors[actor]?.place;
      let best = null;
      for (const f of claim) {
        const at = itemPlace(s, f.shield);
        if (!at || at === here || !entityActive(s, at)) continue;
        const path = routeBetween(s, here, at, actor);
        if (path && (!best || path.length < best.len || (path.length === best.len && f.shield < best.shield)))
          best = { to: path[1], len: path.length, shield: f.shield };
      }
      const step = best && acts.find((a) => a.kind === "move" && a.target === best.to);
      if (step) return { action: step };
    }
  }
  // A resident at an unburied body, with the next rite's things there,
  // performs that rite, unless a living player is there to do it. Pack
  // burials keep their own rites.
  if (!controlledByHuman(s, actor) && !standoffFor(s, actor) &&
      !Object.keys(s.actors).some((id) => humanPresent(s, id) && !s.actors[id].fate &&
        s.actors[id].place === s.actors[actor].place)) {
    const rite = legalActions(s, actor).find((a) => a.kind === "bury" && !a.choiceId &&
      (!canExecute || canExecute(a)));
    if (rite) return { action: rite };
  }
  const officeWant = !controlledByHuman(s, actor) && !standoffFor(s, actor) ? wantOf(s, actor) : null;
  if (officeWant?.kind === "item" && OFFICES().includes(officeWant.target)) {
    const acts = plannedActions(s, actor);
    const crownPlay =
      rootHolder(s, officeWant.target) === actor && officeWant.step?.verb === "give"
        ? acts.find((a) => a.kind === "give" && a.item === officeWant.target && a.target === officeWant.step.to && expects(s, a))
        : rootHolder(s, officeWant.target) !== actor && itemPlace(s, officeWant.target) === s.actors[actor].place
          ? acts.find((a) => a.kind === "take" && a.item === officeWant.target)
          : null;
    if (crownPlay) return { action: crownPlay };
  }
  const leg = !controlledByHuman(s, actor) && !standoffFor(s, actor) ? bringLeg(s, actor) : null;
  if (leg) {
    const acts = plannedActions(s, actor);
    const step = leg.courier
      ? acts.find((a) => a.kind === "accompany" && a.target === leg.courier && a.destination === leg.place && expects(s, a))
      : stepToward(s, actor, leg.place).action;
    if (step && (step.kind !== "move" || !escortBlocksMove(s, actor, step.target))) return { action: step };
  }
  const serving = firstLoafIntent(s, actor, shareDecision);
  if (serving) {
    const step = plannedActions(s, actor).find(serving);
    if (step && (!canExecute || canExecute(step))) return { action: step };
  }
  const hook = getPlanRanker();
  const social = typeof hook?.socialPrior === "function";
  const weights = social ? null : rankerFor(s, actor);
  if (weights) {
    const canRoam =
      controlledByHuman(s, actor) ||
      awayAvatar(s, actor) ||
      ((travels(actor, s) || wanders(s, actor)) && !keepsHome(s, actor));
    const actorHome = homeOf(actor, s);
    const roams = !controlledByHuman(s, actor) && !awayAvatar(s, actor) && wanders(s, actor);
    const holdFor = s.actors[actor]?.want, sameFaction = factionPeers(s, actor);
    let acts = plannedActions(s, actor).filter((a) => {
      if (priorRefusal(s, actor, a)) return false;
      if (actor !== currentActor(s) && a.kind === "accept") return false;
      if (
        holdFor?.kind === "item" &&
        holdFor.step?.verb === "give" &&
        ((["drop", "give"].includes(a.kind) && a.item === holdFor.target && a.target !== holdFor.step.to) ||
          (a.kind === "trade" && a.item === holdFor.target))
      )
        return false;
      if (["drop", "trade"].includes(a.kind) && (heldCrown(s, actor, a.item ?? a.give) || crownCarried(s, actor, a.item ?? a.give))) return false;
      if (a.kind === "give" && (heldCrown(s, actor, a.item) || (crownCarried(s, actor, a.item) && a.target !== crownWant(s, actor)?.step?.to))) return false;
      if (a.kind === "ask" && (heldCrown(s, a.target, a.item) || (crownCarried(s, a.target, a.item) && !claimsOffice(s, actor, a.item)))) return false;
      if (a.kind === "trade" && (heldCrown(s, s.items[a.receive]?.holder, a.receive) || (crownCarried(s, s.items[a.receive]?.holder, a.receive) && !claimsOffice(s, actor, a.receive)))) return false;
      if (a.item && (!entityActive(s, a.item) || isProtectedItem(s, a.item))) return false;
      if (a.receive && (!entityActive(s, a.receive) || isProtectedItem(s, a.receive))) return false;
      if (a.kind === "threaten" && (avoidsStandoffs(actor) || sameFaction(a.target) || inRansomTruce(s, actor, a.target) || (wearsShield(s, actor) && s.actors[actor].homeward))) return false;
      if (a.kind === "intercept") {
        const conflict = standoffFor(s, actor);
        if (!conflict || fightersOf(conflict).length <= 2) return false;
        if (!sameFaction(a.target) && (s.actors[actor]?.trust?.[a.target] ?? 0) <= 0)
          return false;
      }
      if (a.kind === "attack" && inRansomTruce(s, actor, a.target)) return false;
      if (a.kind === "attack" && sameFaction(a.target)) {
        const conflict = standoffFor(s, actor);
        if (conflict && fightersOf(conflict).some((id) => id !== actor && !sameFaction(id)))
          return false;
      }
      if (a.kind === "accompany") {
        const dest = a.destination;
        if (!canRoam || escortBlocksMove(s, actor, dest)) return false;
        if (roams && !inRange(s, actor, dest)) return false;
        const target = a.target;
        if (target && !controlledByHuman(s, target) && !awayAvatar(s, target)) {
          const tCanRoam = (travels(target, s) || wanders(s, target)) && !keepsHome(s, target);
          if (!tCanRoam) return false;
          if (wanders(s, target) && !inRange(s, target, dest)) return false;
        }
      }
      if (a.kind === "move") {
        if (escortBlocksMove(s, actor, a.target) || (!canRoam && drawnAway(s, actor))) return false;
        if (a.target !== actorHome) {
          if (!canRoam) return false;
          if (roams && !inRange(s, actor, a.target)) return false;
          if (roams && Number.isFinite(rangeOf(s, actor)) && transportPlace(a.target)) return false;
        }
      }
      return true;
    });
    if (awayAvatar(s, actor) && !standoffFor(s, actor))
      acts = acts.filter((a) => unspent(actor, a));
    return {
      action: acts.length
        ? rankAction(s, actor, acts, weights, recordRankerTelemetry)
        : null,
    };
  }
  if (awayAvatar(s, actor) && !standoffFor(s, actor)) return awayPlan(s, actor);
  const planned = plannedActions(s, actor);
  const actions = planned.filter((a) => a.kind !== "help");
  const selected = wantPlan(s, actor, actions);
  const canHandoff = !controlledByHuman(s, actor) && !awayAvatar(s, actor) && !standoffFor(s, actor) &&
    !(s.peaceUntil[actor] > s.turn);
  const shared = canHandoff && learnedSharing(s, actor, selected.action, actions, canExecute);
  if (shared) return { action: shared };
  const optInHandoff = social && hook.socialHandoff === true && !hook.shadow &&
    (!hook.filter || hook.filter(s, actor)) && ["wait", "move"].includes(selected.action.kind);
  const liveIdleHandoff = !officeWant && selected.action.kind === "wait" && !selected.action.sleep;
  const help = canHandoff && liveIdleHandoff && heardDelivery(s, actor);
  const payment = help && quotedPayment(s, help.step.to, actor);
  if (payment && !isProtectedItem(s, help.target) && !isProtectedItem(s, payment)) {
    const trade = actions.find(a => a.kind === "trade" && a.item === help.target && a.receive === payment &&
      a.target === help.step.to && !heldCrown(s, actor, a.item) && !crownCarried(s, actor, a.item) &&
      !priorRefusal(s, actor, a) && (!canExecute || canExecute(a)));
    if (trade) return { action: trade };
  }
  const handoff = canHandoff && !payment && (optInHandoff || liveIdleHandoff) &&
    optionalHandoff(s, actor, actions, canExecute, !optInHandoff);
  if (handoff) return { action: handoff };
  if (levelReturnHome(s, actor)) return selected;
  if (s.motives?.grievances[actor]?.length && !standoffFor(s, actor)) {
    const reply = grievancePlay(s, actor, selected.action, actions);
    if (reply) return { action: reply };
  }
  const usePrior = social && !controlledByHuman(s, actor) && !awayAvatar(s, actor) &&
    !standoffFor(s, actor) && !(s.peaceUntil[actor] > s.turn) &&
    (!hook.filter || hook.filter(s, actor));
  const travelGoal = ["talk", "wait"].includes(selected.action.kind) && officeWant?.kind === "person" &&
    officeWant.step?.verb === "bring" && !officeWant.step.to && officeWant.step.at;
  const invitation = travelGoal && optionalTrip(s, actor, officeWant, actions);
  const travelAction = usePrior && hook.socialTravel === true && invitation;
  const delivering = usePrior && selected.action.kind === "give" &&
    officeWant?.step?.verb === "give" && matchesWantedItem(officeWant, selected.action.item) &&
    selected.action.target === officeWant.step.to;
  if (delivering && !hook.shadow) return selected;
  const canIdle = !officeWant && selected.action.kind === "wait" && !selected.action.sleep &&
    !controlledByHuman(s, actor) && !awayAvatar(s, actor) && !standoffFor(s, actor) &&
    !(s.peaceUntil[actor] > s.turn) && !dwelling(s, actor) && !resting(s, actor) && !walksHome(s, actor);
  if (canIdle) {
    if (help && !isProtectedItem(s, help.target)) {
      const step = wantPlan(s, actor, actions, help).action;
      if (step && (step.kind === "take" || step.kind === "move" || (!payment && step.kind === "give")) &&
          !priorRefusal(s, actor, step) && (!canExecute || canExecute(step))) return { action: step };
    }
  }
  if (canIdle && getDesireRanker()) {
    const ecoPick = opportunisticDesireAction(s, actor, actions, canExecute);
    if (ecoPick) return { action: ecoPick };
  }
  // Idle talk first (it spreads requests), then Help where it can start now.
  const helpCard = canIdle && planned.find((a) => {
    if (a.kind !== "help" || (canExecute && !canExecute(a))) return false;
    const want = helpOffers(s, actor).find((o) => o.owner === a.target)?.want;
    const step = want && wantPlan(s, actor, actions, want).action;
    return Boolean(step && ["take", "move", "give"].includes(step.kind));
  });
  const idleWeights = canIdle ? idleRankerFor(s, actor) : null;
  if (idleWeights) {
    const idlePick = rankIdleAction(s, actor, actions, idleWeights, canExecute);
    if (idlePick && (idlePick.kind !== "wait" || !helpCard)) return { action: idlePick };
  }
  if (helpCard) return { action: helpCard };
  const spare = (a) => !["trade", "give"].includes(a.kind) ||
    (!needed(s, actor, a.item) && !keepReason(s, actor, a.item) &&
      !heldCrown(s, actor, a.item) && !crownCarried(s, actor, a.item));
  return reconsiderPlan(
    s,
    actor,
    selected,
    actions.filter((a) => a.key === selected.action.key || (spare(a) &&
      (!travelGoal || a.kind !== "accompany" || a.key === invitation?.key))),
    usePrior && !delivering ? {
      ...hook,
      canExecute,
      travelAction,
      eligible: (a) => {
        if (hook.socialTravel === true && a.kind === "accompany" && a.key !== travelAction?.key)
          return false;
        if (priorRefusal(s, actor, a)) return false;
        if (a.item && isProtectedItem(s, a.item)) return false;
        if (a.receive && isProtectedItem(s, a.receive)) return false;
        const acquire = a.kind === "ask" ? a.item : a.receive;
        if (acquire && (heldCrown(s, a.target, acquire) ||
          (crownCarried(s, a.target, acquire) && !claimsOffice(s, actor, acquire)))) return false;
        return a.key !== selected.action.key || spare(a);
      },
    } : null,
    canExecute,
  );
}
function opportunisticDesireAction(s, actor, actions, canExecute) {
  const here = s.actors[actor].place;
  if (Object.keys(s.actors).some((id) => humanPresent(s, id) && s.actors[id].place === here)) return null;
  const ok = (a) => !canExecute || canExecute(a);
  const safeItem = (iid) =>
    s.items[iid]?.holder === actor && entityActive(s, iid) && !isProtectedItem(s, iid) &&
    !needed(s, actor, iid) && !keepReason(s, actor, iid) && !heldCrown(s, actor, iid) &&
    !crownCarried(s, actor, iid) && !things[iid]?.office && !things[iid]?.requires?.length &&
    !(things[iid]?.startLevel >= 6);
  const pDesire = placeDesireOf(s, here);
  if (pDesire?.kind === "item" && !pDesire.classic && safeItem(pDesire.target)) {
    const drop = actions.find((a) => a.kind === "drop" && a.item === pDesire.target && ok(a));
    if (drop) return drop;
  }
  const carried = ids.filter(safeItem);
  if (!carried.length) return null;
  for (const iid of carried) {
    const iDesire = itemDesireOf(s, iid);
    if (iDesire?.kind !== "holder") continue;
    const give = actions.find((a) => a.kind === "give" && a.item === iid && a.target === iDesire.target &&
      !controlledByHuman(s, a.target) && expects(s, a) && !hostile(s, actor, a.target) &&
      !resentment(s, actor, a.target) && !priorRefusal(s, actor, a) && ok(a));
    if (give) return give;
  }
  return null;
}
function rankIdleAction(s, actor, actions, weights, canExecute) {
  const here = s.actors[actor].place;
  const withHuman = Object.keys(s.actors).some((id) => humanPresent(s, id) && s.actors[id].place === here);
  const acts = actions.filter((a) => {
    if (canExecute && !canExecute(a)) return false;
    if (!["wait", "talk"].includes(a.kind)) return false;
    if (a.kind === "wait" && (a.sleep || a.guards)) return false;
    if (priorRefusal(s, actor, a)) return false;
    if (a.kind === "talk" && (withHuman || controlledByHuman(s, a.target) || s.actors[a.target]?.sleeping || s.turn - s.actors[actor].lastTalk < 1)) return false;
    if (a.item && (!entityActive(s, a.item) || isProtectedItem(s, a.item))) return false;
    return true;
  });
  return acts.length > 1 ? rankAction(s, actor, acts, weights, recordRankerTelemetry) : null;
}
function optionalHandoff(s, actor, actions, canExecute, requireWilling = false) {
  const recent = (s.log || []).filter((e) => e.kind === "action" && e.accepted === true && s.turn - e.turn <= 12);
  return actions.find((a) => {
    if (a.kind !== "give" || !a.item || !a.target || (canExecute && !canExecute(a))) return false;
    if (priorRefusal(s, actor, a) || needed(s, actor, a.item) || keepReason(s, actor, a.item) ||
        heldCrown(s, actor, a.item) || crownCarried(s, actor, a.item) || isProtectedItem(s, a.item) ||
        hostile(s, actor, a.target) || resentment(s, actor, a.target) || !toldWant(s, actor, a.target)) return false;
    if (requireWilling && !willingToGive(s, actor, a.item, a.target)) return false;
    const tw = s.actors[a.target]?.want;
    if (tw?.kind !== "item" || !matchesWantedItem(tw, a.item) || !expects(s, a)) return false;
    const teller = s.knowledge?.known?.[actor]?.[questFactId(a.target, tw)]?.teller;
    if (teller && teller !== a.target && heardDelivery(s, actor)?.step.to !== a.target) return false;
    return !recent.some((e) =>
      (e.verb === "give" && e.actorId === a.target && e.targetId === actor && e.itemId === a.item) ||
      (e.verb === "ask" && e.actorId === actor && e.targetId === a.target && e.itemId === a.item) ||
      (e.verb === "trade" && ((e.actorId === actor && e.targetId === a.target && e.receiveId === a.item) ||
        (e.actorId === a.target && e.targetId === actor && e.itemId === a.item))));
  }) || null;
}
function optionalTrip(s, actor, want, actions) {
  const to = want.step.at;
  const partner = want.target;
  if (dwelling(s, actor) || held(s, actor) || resting(s, actor) ||
      walksHome(s, actor) || walksHome(s, partner)) return null;
  if (s.actors[actor].place === to || controlledByHuman(s, partner) || awayAvatar(s, partner) ||
      escortBlocksMove(s, actor, to)) return null;
  for (const id of [actor, partner]) {
    if (keepsHome(s, id) || !(travels(id, s) || wanders(s, id))) return null;
    if (wanders(s, id) && !inRange(s, id, to)) return null;
  }
  return actions.find(a => a.kind === "accompany" && a.target === partner && a.destination === to);
}
const unspent = (actor, a) =>
  !["threaten", "attack", "accept"].includes(a.kind) &&
  !(a.kind === "drop" && (a.quest !== undefined || a.tarot !== undefined)) &&
  !(
    ["give", "trade", "drop", "eat"].includes(a.kind) &&
    a.item === humanAvatar(actor).item?.id
  );
function awayPlan(s, actor) {
  const acts = plannedActions(s, actor).filter((a) => unspent(actor, a));
  const here = s.actors[actor].place,
    near = (id) => s.actors[id]?.place;
  const pick = (test) => acts.find((a) => a.kind !== "wait" && test(a)) || null;
  const go = (place) =>
    place && place !== here ? as(newWant("place", place, s.turn)) : null;
  const as = (want) => {
    const view = { ...s, actors: { ...s.actors, [actor]: { ...s.actors[actor], want } } };
    const chosen = wantPlan(view, actor).action;
    return chosen && pick((a) => a.key === chosen.key);
  };
  const holding = (item, then) =>
    rootHolder(s, item) === actor ? then() : as(newWant("item", item, s.turn));
  const escort = (w, dest) => {
    if (near(w.target) !== here) return go(near(w.target));
    const next = go(dest);
    if (next?.kind !== "move") return next;
    return pick(
      (a) => a.kind === "accompany" && a.target === w.target && a.destination === next.target,
    );
  };
  const step = (w) => {
    const { verb, to, at, finish } = w.step || {};
    if (!verb || verb === "eat" || verb === "talk") return as(w);
    const stock = w.kind === "item" ? nearbyWantedItem(s, actor, w) : null;
    if (verb === "give")
      return holding(stock, () =>
        near(to) === here
          ? pick((a) => a.kind === "give" && matchesWantedItem(w, a.item) && a.target === to)
          : go(near(to)),
      );
    if (verb === "bring" && w.kind === "person") return escort(w, at ?? near(to));
    if (verb === "bring") return holding(stock, () => go(at) ?? go(near(to)));
    if (verb === "meet") return at ? escort(w, at) : go(near(w.target));
    if (verb === "find") return go(itemPlace(s, stock));
    const item = verb === "lay" && !finish && missingLayItems(s, w)[0];
    if (!item) return null;
    const copies = layItemCopies(w, item);
    return holding(copies.find((id) => rootHolder(s, id) === actor) ?? item, () =>
      here === w.target ? pick((a) => a.kind === "drop" && copies.includes(a.item)) : go(w.target),
    );
  };
  const quests = heldOf(s.actors[actor]).filter((w) => w.from !== DREAM_FROM).reverse();
  for (const w of quests) {
    const action = step(w);
    if (action) return { action };
  }
  const wait = acts.find((a) => a.kind === "wait" && !a.sleep && !a.guards);
  return { action: (!quests.length && go(homeOf(actor, s))) || wait || acts[0] };
}
export function plannedActions(s, actor) {
  const payment = tradePayment(s, actor);
  const customer = payment && s.items[s.actors[actor].want.target].holder;
  return legalActions(s, actor).filter((a) => controlledByHuman(s, actor) || awayAvatar(s, actor) ||
    !(payment && humanPresent(s, customer) && a.target === customer && (a.kind === "ask" || a.kind === "threaten")) &&
    !(payment && a.item === payment && ["give", "drop", "trade"].includes(a.kind)) &&
    !(actor === "moth" && a.kind === "take" && a.item === "lamp" && pipWaitsForLamp(s)) &&
    !(ACQUIRE_VERBS.has(a.kind) && isProtectedItem(s, a.item)) &&
    !(a.kind === "trade" && isProtectedItem(s, a.receive)));
}
// One legal step toward a place; a roamer never steps where its way home ends.
export function stepToward(s, actor, target, reads = planningReadsFor(s)) {
  const known = s.routeKnowledge?.[actor];
  if (wanders(s, actor)) {
    const step = toward(s, actor, target, reads);
    const departs = packPeople[actor]?.wantsInOrder && stagedWants(s, actor).some((e) =>
      e.open && e.when.length && e.want.kind === "place" && e.want.target === target);
    return { action: departs ? step || null : wayHome(s, actor, step, homeRoute) };
  }
  if (!known) return { action: toward(s, actor, target, reads) || null };
  const here = s.actors[actor].place;
  const open = (from, to, previous) =>
    exits(
      s,
      from,
      actor,
      previous ?? (transportPlace(from) ? VOYAGE : null),
    ).includes(to);
  let path =
    knownRoute(s, actor, here, target, open) ||
    knownRoute(s, actor, here, target);
  if (!path) {
    const edges = routeEdges(s, actor, here);
    const frontiers = [...new Set(edges.map(([, to]) => to))].filter(
      (to) =>
        to !== here &&
        entityActive(s, to) &&
        berthOpen(s, to) !== false &&
        !edges.some(([from]) => from === to),
    );
    if (!entityActive(s, here)) frontiers.push(...exits(s, here, actor));
    path = frontiers
      .map((to) => knownRoute(s, actor, here, to))
      .filter(Boolean)
      .sort(
        (a, b) => a.length - b.length || a.at(-1).localeCompare(b.at(-1)),
      )[0];
    if (!path) return { action: null };
  }
  const actions = legalActions(s, actor);
  const action =
    actions.find((a) => a.kind === "move" && a.target === path[1]) ||
    voyageAction(s, actor, path[1], actions);
  // Waiting at a port for the ship calls it one lane closer.
  return {
    action: action || null,
    ...(!action && transportPlace(path[1]) ? { callShip: true } : {}),
  };
}
// Pursue the want with the fixed verbs: go there, then ask, trade, threaten.
function wantPlan(s, actor, acts = plannedActions(s, actor), want = wantOf(s, actor)) {
  const find = (kind, test = () => true) =>
    acts.find((a) => a.kind === kind && test(a));
  const idle = () => ({ action: find("wait") || acts[0] });
  const here = s.actors[actor].place;
  if (s.peaceUntil[actor] > s.turn && !ransomOf(s, actor)) return idle();
  const conflict = standoffFor(s, actor);
  const wrath = vengeanceOf(s, actor), ransom = ransomOf(s, actor);
  // A resident answers plays, not sides: it strikes whoever struck it since
  // its last play, or holds what it wants, until a human holder plays
  // anything but a Strike. It braces when low, guards a friend under attack,
  // and otherwise waits.
  if (conflict) {
    const answer = (action) => (action ? { action } : idle());
    const others = fightersOf(conflict).filter((id) => id !== actor && !inRansomTruce(s, actor, id));
    const wildFoe = wildFoeOf(s, actor, others);
    const striker = others.find((id) => conflict.hitBy?.[actor] === id || (want?.step?.verb === "attack" && want.target === id) || wrath?.target === id);
    const foe =
      wildFoe ||
      striker ||
      others.find(
        (id) =>
          !(controlledByHuman(s, id) && conflict.steppedBack[id]) &&
          ids.some(
            (item) => rootHolder(s, item) === id && needed(s, actor, item),
          ),
      );
    if (foe && !wildFoe && conflict.resolve[actor] <= 1)
      return striker ? answer(find("guard")) : idle();
    if (foe) return answer(find("attack", (a) => a.target === foe));
    const friend = others.find(
      (id) => conflict.hitBy?.[id] && s.actors[actor].trust?.[id] >= 3,
    );
    return answer(friend && find("intercept", (a) => a.target === friend));
  }
  if (wrath && s.actors[wrath.target] && !s.actors[wrath.target].fate && entityActive(s, wrath.target)) {
    const there = s.actors[wrath.target].place;
    const step = there === here ? find("threaten", (a) => a.target === wrath.target) : stepToward(s, actor, there).action || toward(s, actor, there);
    if (step) return { action: step };
  }
  if (ransom && s.actors[ransom.holder] && !s.actors[ransom.holder].fate && entityActive(s, ransom.holder)) {
    const there = s.actors[ransom.holder].place;
    if (there === here) return s.actors[ransom.holder].sleeping ? idle() : { action: find("talk", (a) => a.target === ransom.holder) || idle().action };
    return { action: stepToward(s, actor, there).action || toward(s, actor, there) || idle().action };
  }
  const exchange = watchExchange(s, actor, acts, expects, standoffFor);
  if (exchange) return { action: exchange };
  const drink = watchDrink(s, actor);
  const watchMeal = drink && acts.find((a) =>
    a.kind === "eat" &&
    matchesWantedItem(drink, a.item) &&
    (drink.step.with ?? null) === (a.target ?? null) &&
    (!drink.step.at || drink.step.at === here),
  );
  if (watchMeal) return { action: watchMeal };
  const met = (want?.kind === "person" && want.step?.verb !== "attack" && s.actors[want.target]?.place === here && !s.actors[want.target].sleeping && s.turn - s.actors[actor].lastTalk >= 1 && find("talk", (a) => a.target === want.target)) ||
    (want?.kind === "item" && want.step?.verb === "give" && rootHolder(s, nearbyWantedItem(s, actor, want)) === actor && s.actors[want.step.to]?.place === here && find("give", (a) => matchesWantedItem(want, a.item) && a.target === want.step.to && expects(s, a))) ||
    (want?.kind === "item" && want.step?.verb === "eat" && want.step.with && want.walk === undefined && (!want.step.at || want.step.at === here) &&
      find("eat", (a) => matchesWantedItem(want, a.item) && a.target === want.step.with && shareDecision(s, actor, a.target, a.item)));
  if (met) return { action: met };
  const visit = scheduledVisit(s, actor);
  const levelHome = levelReturnHome(s, actor);
  if (levelHome) {
    const step =
      here === levelHome || (dwelling(s, actor) && (!visit || attending(s, actor)))
        ? {}
        : stepToward(s, actor, levelHome);
    return { ...step, action: step.action || idle().action };
  }
  // A resident walking home goes home first, and an anchored one drifts home
  // when it has nothing to pursue here. Away from players its wants take it
  // walking by day (residentRound).
  const home = homeOf(actor, s),
    ranged = rangeOf(s, actor) === 0;
  const homeStep = () => {
    const step = home && here !== home ? stepToward(s, actor, home) : null;
    return step?.action ? { action: step.action } : idle();
  };
  // A resident neither drifts home nor pursues a want during arrival dwell (rules 133).
  const settled = dwelling(s, actor);
  const drift = () =>
    ranged && worldLife.on && !settled && !drawnAway(s, actor) ? homeStep() : idle();
  if (walksHome(s, actor)) return settled ? idle() : homeStep();
  const mealWant = watchDrink(s, actor) || want;
  const meal = acts.find((a) =>
    a.kind === "eat" &&
    mealWant?.step?.verb === "eat" && !nextStop(actor, mealWant) &&
    matchesMeal(mealWant, a.item) &&
    (mealWant.step.with ?? null) === (a.target ?? null) &&
    (!mealWant.step.at || mealWant.step.at === here),
  );
  if (meal) return { action: meal };
  if (visit) {
    if (here === visit || attending(s, actor)) return idle();
    const step = stepToward(s, actor, visit);
    if (step.action?.kind === "move" && !transportPlace(step.action.target)) return step;
  }
  if (!want) return drift();
  if (want.walk !== undefined && here === s.actors[want.step.with]?.place) return idle();
  if (want.step?.verb === "call") return homeStep();
  // A meal it can only have somewhere it cannot go is left where it lies.
  if (
    want.step?.verb === "eat" &&
    want.step.at &&
    want.step.at !== here &&
    ((!travels(actor, s) && !wanders(s, actor)) || keepsHome(s, actor))
  )
    return drift();
  if (resting(s, actor)) return idle();
  // A maker leaves what it makes for others to carry.
  if (want.kind === "item" && makerChoice(actor, want.target)) return idle();
  const go = (place) => {
    if (settled || held(s, actor)) return idle();
    if ((!travels(actor, s) && !wanders(s, actor)) || keepsHome(s, actor))
      return drift();
    const step = stepToward(s, actor, place);
    if (step.action?.kind === "move" && escortBlocksMove(s, actor, step.action.target))
      return idle();
    if (wanders(s, actor) && s.actors[actor].exile !== null && step.action?.kind === "move" && transportPlace(step.action.target))
      return drift();
    const open = exits(s, here, actor).length;
    const key =
      !step.action &&
      humanAvatar(actor) &&
      acts.find(
        (a) =>
          a.kind === "take" &&
          exits(
            { ...s, items: { ...s.items, [a.item]: { ...s.items[a.item], holder: actor } } },
            here,
            actor,
          ).length > open,
      );
    if (key) return { action: key };
    return step.action
      ? { action: step.action }
      : { ...idle(), ...(step.callShip ? { callShip: true } : {}) };
  };
  if (want.kind === "place") {
    if (here !== want.target) return go(want.target);
    const laid = packPeople[actor]?.wantsInOrder && want.step?.verb === "lay" && !want.step.finish && find("drop", (a) =>
      missingLayItems(s, want).some((item) => layItemCopies(want, item).includes(a.item)));
    return laid ? { action: laid } : idle();
  }
  // A connector Talks once two connected humans share the room, and
  // otherwise visits one who is elsewhere.
  if (want.kind === "connect") {
    const humans = connectedHumans(s);
    const withMe = humans.filter((id) => s.actors[id].place === here);
    if (withMe.length >= 2) {
      const talk = find("talk", (a) => withMe.includes(a.target));
      return talk && s.turn - s.actors[actor].lastTalk >= 1
        ? { action: talk }
        : idle();
    }
    const away = humans.find((id) => s.actors[id].place !== here);
    return away ? go(s.actors[away].place) : idle();
  }
  const investigate = subject => {
    const place = wantedPlace(s, actor, want, subject);
    if (place && place !== here) return go(place);
    const arrival = s.log.findLast(e => e.actorId === actor && e.verb === "move")?.seq ?? -1;
    const ask = find("talk", a => !a.phase && s.actors[a.target].rumours?.some(r =>
      r.subject === subject && r.hops === 0 && r.at && r.at !== here) &&
      !s.log.some(e => e.seq > arrival && e.verb === "talk" && e.actorId === actor && e.targetId === a.target));
    if (ask) return { action: ask };
    if (place !== here) return idle();
    const next = find("move", a => !transportPlace(a.target) && !s.log.some(e =>
      e.actorId === actor && e.verb === "move" && e.turn >= want.since &&
      (e.locationId === a.target || e.fromLocationId === a.target)));
    return next ? go(next.target) : idle();
  };
  if (want.kind === "person") {
    if (s.actors[want.target]?.place !== here) return investigate(want.target);
    const verb = want.step?.verb === "attack" ? "threaten" : "talk";
    if (verb === "talk" && s.actors[want.target]?.sleeping) return idle();
    const talk = find(verb, (a) => a.target === want.target);
    return talk && s.turn - s.actors[actor].lastTalk >= 1
      ? { action: talk }
      : idle();
  }
  const item = nearbyWantedItem(s, actor, want),
    owner = rootHolder(s, item);
  if (owner === actor) {
    if (want.step?.verb === "give") return s.actors[want.step.to]?.place === here ? idle() : investigate(want.step.to);
    if (["eat", "bring"].includes(want.step?.verb) && want.step.at && want.step.at !== here) return go(want.step.at);
    if (want.lit === undefined) return idle();
    const cover = ids.find((id) => s.items[id].holder === item);
    const fix = cover ? find("take", (a) => a.item === cover) : null;
    if (fix) return { action: fix };
    if (item === "lamp" && want.lit && !s.items.lamp.lit && s.items.lamp.fuelRooms > 0) {
      const dark = acts.find(a => a.kind === "move" && lampBurns(s, a.target));
      if (dark) return go(dark.target);
    }
    return idle();
  }
  if (itemPlace(s, item) !== here) return investigate(item);
  let top = item;
  while (s.items[s.items[top].holder]) top = s.items[top].holder;
  const spares = (kind) =>
    acts
      .filter((a) => a.kind === kind && a.item && !needed(s, actor, a.item) && !heldCrown(s, actor, a.item) && !crownCarried(s, actor, a.item))
      .sort(
        (x, y) =>
          valueOf(s, actor, x.item) - valueOf(s, actor, y.item) ||
          x.item.localeCompare(y.item),
      );
  if (!actorIds.includes(owner)) {
    if (s.items[top].yieldedBy === actor) return idle();
    if (stagedWants(s, actor).some((entry) => entry.want.minTrust)) return idle();
    const take =
      find("take", (a) => a.item === top) ||
      find("take", (a) => a.item === item);
    if (take) return { action: take };
    const drop = spares("drop")[0];
    return drop ? { action: drop } : idle();
  }
  if (quietWant(s, actor, item)) return idle();
  const recent = (verb, test = () => true) =>
    s.log.some(
      (e) =>
        e.kind === "action" &&
        e.verb === verb &&
        e.actorId === actor &&
        e.targetId === owner &&
        s.turn - e.turn <= 4 &&
        test(e),
    );
  if (!hasSpace(s, actor, top)) {
    const drop = spares("drop")[0];
    if (drop) return { action: drop };
  }
  const ask = find("ask", (a) => a.item === top && a.target === owner);
  if (ask && !recent("ask")) return { action: ask };
  const trades = spares("trade").filter((a) => a.receive === top);
  const trade =
    trades.find((a) => expects(s, a)) ||
    trades.find((a) => !recent("trade", (e) => e.itemId === a.item));
  if (trade) return { action: trade };
  const bold =
    travels(actor, s) &&
    !avoidsStandoffs(actor) &&
    !humanAvatar(actor) &&
    want.refusals >= 1 &&
    (resentment(s, actor, owner) > 0 ||
      want.refusals >= 2 ||
      outranks(s, actor, owner));
  const threat = bold && find("threaten", (a) => a.target === owner);
  if (threat) return { action: threat };
  return idle();
}
