import { keepsElysiumToken } from "../elysium-models.mjs";
import { questWords } from "./want-words.mjs";
import { assistOffers, levelQuest } from "./level-quest.mjs";
import { helpOffers } from "./help-cards.mjs";
import { markGiftChoices } from "./quest-dependencies.mjs";
import { stepGoal } from "./lock-goals.mjs";
import { controlledByHuman, currentActor, humanPresent, sharedEnabled } from "../human-cast.mjs";
import { keptByOffice } from "./watch.mjs";
import { canLiftGuardShield, ownsGuardShield } from "../guard-shields.mjs";
import { activeWeapon } from "../held-item.mjs";
import { fixedBook, readableBook } from "../claims.mjs";
import { knownActors as readKnownActors, questsOf } from "../want.mjs";
import {
  avoidsStandoffs,
  consumable,
  departureWaits,
  entityActive,
  packActorIds,
  packGiveChoice,
} from "../pack-registry.mjs";
import {
  canGuideCrossing,
  crossingBetween,
  fixtureOffers,
  greeting,
  hasTemperament,
} from "../pack-rules.mjs";
import { canBorrowPondLamp, returnsPondLamp } from "../pond-lamp-loan.mjs";
import {
  canLandWith,
  isCourse,
  transportPlace,
  transportWait,
} from "../pack-transport.mjs";
import forest from "../forest.json" with { type: "json" };
import { residentAsleep } from "../resident-sleep.mjs";
import { staysFor } from "./drawn.mjs";
import { nameOf, ownName, sanctuaries, theName, things } from "./catalog.mjs";
import {
  isPackRoomLocked,
  packBlocksMove,
  packHumanActions,
  packItemActions,
} from "./pack-hooks.mjs";
import { wayfinderPassage } from "./elysium-travel.mjs";
import { carriesTravelLamp, hasSpace as hasItemSpace, itemPlace, rootHolder } from "./items.mjs";
import { reflectionsFrom, senses, sensesFor } from "./senses.mjs";
import { exits, visibleExits } from "./geography.mjs";
import { tarotActions } from "./arcana.mjs";
import { holderOffers } from "./tarot-offers.mjs";
import { boxAccepts, offer } from "./offers.mjs";
import { aetherShade } from "./aether.mjs";
import { POLYNICES, polynicesOfferActions } from "./polynices-ritual.mjs";
import { ajaxGraveOffering } from "./ajax-grave.mjs";
import { canSacrifice } from "./for-good.mjs";
import { corpseAt, isDoomCard, shadeOnly } from "./prophecy.mjs";
import { buryOffers } from "./burial.mjs";
import { cutOffers } from "./fate-cards.mjs";
import { strikeWords } from "./bow.mjs";
import { baseExits } from "./station.mjs";
import { factOf, withReads } from "./reads.mjs";
import {
  canTrade as canTradeIn,
  expects,
  humanHeld,
  mealConflict,
  needed,
  priorRefusal,
  safeAtHome,
  tradePossible as tradePossibleIn,
} from "./social.mjs";
import { isWildernessRoom, rescueGuard, wildernessDoor, wildernessLampWays } from "./wilderness.mjs";
import { inRansomTruce } from "./mythic-wrath.mjs";
import { awaitsRound, opponentOf, standoffFor } from "./standoffs.mjs";
import { guardsInFight } from "./company.mjs";
import { talkOpen, unheardRequest } from "./talk-cards.mjs";

const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];
export const keepsForGood = (id) => forest.people[id]?.keepsForGood === true;

let planReads = null;
export function planningReadsFor(world) {
  if (!planReads) return null;
  let reads = planReads.get(world);
  if (!reads) {
    reads = {};
    planReads.set(world, reads);
  }
  return reads;
}
export function withPlanningReads(fn) {
  const previousReads = planReads;
  planReads = new WeakMap();
  try {
    return withReads(fn);
  } finally {
    planReads = previousReads;
  }
}
let offstage = false;
export const isOffstage = () => offstage;
export function setOffstage(value) {
  offstage = value;
}
export function knownActors(world, place) {
  if (offstage) return actorIds.filter((id) =>
    (place === undefined || world.actors[id].place === place) && entityActive(world, id),
  );
  if (place !== undefined) return readKnownActors(world, place);
  const reads = planningReadsFor(world);
  if (!reads) return readKnownActors(world);
  return (reads.knownActors ??= readKnownActors(world)).slice();
}
export const canReach = (s, actor, item) =>
  (itemPlace(s, item) === s.actors[actor].place &&
    !actorIds.includes(rootHolder(s, item))) ||
  rootHolder(s, item) === actor;
export const canUse = canReach;
const hasSpace = (s, actor, id) => hasItemSpace(s, actor, id, ids);
export const tradePossible = (s, actor, give, receive) => tradePossibleIn(s, actor, give, receive, knownActors);
export const canTrade = (s, actor, give, receive) => canTradeIn(s, actor, give, receive, knownActors);

const departureOpen = (s, actor, here, to) =>
  !departureWaits(s, actor, to) && !packBlocksMove(s, here, to, actor);
const canWalkAlone = (crossing, actor) => !crossing?.guides || crossing.guides.includes(actor);

// A lamp lock is a visible destination that this traveler could enter by raising a lamp.
export function lampLockedWays(s, actor = currentActor(s), destination = null) {
  const here = s.actors[actor]?.place;
  if (!here || carriesTravelLamp(s, actor) || !entityActive(s, actor) ||
      s.standoffs.some(fight => fight.location === here) || !shadeOnly(s, actor, { kind: "move" })) return [];
  const visible = visibleExits(s, here, actor, true);
  const paths = destination ? visible.filter(to => to === destination) : visible;
  const open = paths.length ? exits(s, here, actor, null, true) : [];
  const blocked = paths.filter(to => !open.includes(to) && departureOpen(s, actor, here, to) &&
    canWalkAlone(crossingBetween(here, to, s), actor));
  if (!destination || isWildernessRoom(here) || wildernessDoor(here, destination)) {
    for (const to of wildernessLampWays(s, actor, offer))
      if ((!destination || to === destination) && !blocked.includes(to)) blocked.push(to);
  }
  return blocked;
}

function threatOffer(actor, target, item, cards = []) {
  return offer("threaten", actor, item, target,
    `${nameOf(actor)} threatens ${nameOf(target)}${item ? ` over ${theName(item)}` : ""}.`, cards);
}

export const legalActions = (s, actor = currentActor(s)) =>
  withReads(() => factOf(s, "actions", `${actor}|${Boolean(planReads)}|${offstage}`, () => readLegalActions(s, actor))).slice();
function readLegalActions(s, actor) {
  if (
    !s.actors[actor] ||
    !entityActive(s, actor)
  )
    return [];
  const here = s.actors[actor].place;
  const conflict = standoffFor(s, actor);
  const known = knownActors(s, here);
  const company = [
    ...new Set([
      ...known,
      ...(conflict ? Object.keys(conflict.resolve) : []),
    ]),
  ].filter((id) => id !== actor);
  const payments = ids.filter((id) => s.items[id].holder === actor && !isDoomCard(id));
  // Sleep lasts until something changes. Any different play wakes the sleeper.
  const asleep = Boolean(s.actors[actor].sleeping),
    sleep = {
      ...offer("wait", actor, null, null, `${nameOf(actor)} sleeps.`, []),
      key: `sleep:${actor}::`,
      label: "Sleep",
      sleep: true,
    };
  const out = [
    ...(asleep ? [sleep] : []),
    transportWait(s, offer("wait", actor, null, null, `${nameOf(actor)} waits one turn.`, [])),
  ];
  const lastPlay = (actor === currentActor(s) || controlledByHuman(s, actor))
    ? s.log.findLast((e) => e.kind === "action" && e.actorId === actor && !e.generated)
    : null;
  const lockedByFight = s.standoffs.some((c) => c.location === here) && !freeBystander(s, actor);
  if (conflict)
    out.push(offer("guard", actor, null, null, `${nameOf(actor)} stands guard.`, [actor]));
  // A player's Wait after a Wait may become Sleep, never aboard or mid-fight.
  else if (
    !asleep &&
    !transportPlace(here) &&
    lastPlay?.verb === "wait"
  )
    out.push(sleep);
  const solo = lockedByFight ? [] : exits(s, here, actor, null, true);
  const bearer = s.items.lamp.holder;
  const canInviteBearer = !lockedByFight && company.includes(bearer) && carriesTravelLamp(s, bearer);
  const paths = canInviteBearer ? visibleExits(s, here, actor, true) : solo;
  for (const to of paths) {
    if (!departureOpen(s, actor, here, to)) continue;
    // A course card aboard a docked ship sets the voyage for everyone aboard.
    if (isCourse(s, here, to, actor)) {
      const course = offer(
        "course",
        actor,
        null,
        to,
        `${nameOf(actor)} sets the ship's course for ${nameOf(to)}.`,
        [to],
      );
      course.label = "Set course";
      out.push(course);
      continue;
    }
    const through = !baseExits(s, here).includes(to);
    const crossing = crossingBetween(here, to, s);
    const way = !through
      ? ""
      : crossing?.travel
        ? ` ${crossing.travel}`
        : reflectionsFrom(s, here).includes(to)
          ? " through the reflection"
          : "";
    const human = controlledByHuman(s, actor);
    for (const other of company.filter(
      (id) =>
        (solo.includes(to) || id === bearer) && !wayfinderPassage(here, to) &&
        (!crossing?.guides || canGuideCrossing(s, crossing, actor, id)) &&
        (crossing?.travelers !== "player" || human) &&
        (!transportPlace(here) ||
          !crossing?.transport ||
          canLandWith(s, crossing.transport, actor, id)) &&
        !controlledByHuman(s, id) &&
        !staysFor(s, id, actor) &&
        !departureWaits(s, id, to),
    )) {
      const request = offer(
        "accompany",
        actor,
        null,
        other,
        `${nameOf(actor)} asks ${nameOf(other)} to accompany them to ${nameOf(to)}.`,
        [other, to],
      );
      request.destination = to;
      request.key += `:${to}`;
      out.push(request);
    }
    if (!solo.includes(to) || !canWalkAlone(crossing, actor)) continue;
    out.push(
      offer(
        "move",
        actor,
        null,
        to,
        crossing?.transport
          ? `${nameOf(actor)} ${transportPlace(to) ? "boards" : "disembarks at"} ${nameOf(to)}.`
          : `${nameOf(actor)} goes to ${nameOf(to)}${way}.`,
        [to],
      ),
    );
    for (const id of payments) {
      out.push(
        offer(
          "move",
          actor,
          id,
          to,
          crossing?.transport
            ? `${nameOf(actor)} carries ${theName(id)} ${transportPlace(to) ? "aboard" : "ashore at"} ${nameOf(to)}.`
            : `${nameOf(actor)} carries ${theName(id)} to ${nameOf(to)}${way}.`,
          [id, to],
        ),
      );
    }
  }
  for (const other of company) {
    const sleeper = s.actors[other];
    if (!lockedByFight && humanPresent(s, actor) && !standoffFor(s, other) &&
        (sleeper.sleeping || sleeper.awake === false) && !sleeper.fate &&
        (!controlledByHuman(s, other) || humanPresent(s, other))) {
      const target = nameOf(other).replace(/^The /u, "the ");
      const cost = sleeper.trust[actor] > 0 ? "−1 trust." : `${nameOf(other)} holds a grudge.`;
      out.push({ ...offer("wake", actor, null, other,
        `${nameOf(actor)} wakes ${target}. ${cost}`, [other]), label: "Wake" });
    }
    const talks = !lockedByFight && talkOpen(s, actor, other);
    // A resident with a temperament is greeted (or woken) rather than asked
    // what it wants, and one that avoids standoffs cannot be threatened.
    if (talks && hasTemperament(other)) {
      const greet = greeting(s, other, actor, senses);
      out.push(offer("talk", actor, null, other, greet.text, [other]));
    }
    // In battle one tap on another combatant guards them if the actor trusts
    // them and strikes them if not (guardsInFight in company.mjs). The two
    // who faced off always strike each other.
    if (conflict && Object.hasOwn(conflict.resolve, other)) {
      const facing =
        (conflict.challenger === actor && conflict.defender === other) ||
        (conflict.defender === actor && conflict.challenger === other);
      if (!facing && guardsInFight(s, actor, other))
        out.push(
          offer(
            "intercept",
            actor,
            null,
            other,
            `${nameOf(actor)} guards ${nameOf(other)}.`,
            [other],
          ),
        );
      else if (!sanctuaries.includes(here) || (facing && conflict.duel)) {
        const { text, label } = strikeWords(activeWeapon(s, actor), nameOf(actor), nameOf(other));
        const attack = offer("attack", actor, null, other, text, [other]);
        if (label) attack.label = label;
        out.push(attack);
      }
    } else if (
      !lockedByFight &&
      !inRansomTruce(s, actor, other) &&
      !safeAtHome(s, other) &&
      !avoidsStandoffs(other) &&
      !conflict &&
      !standoffFor(s, other) &&
      s.peaceUntil[actor] <= s.turn &&
      s.peaceUntil[other] <= s.turn
    ) {
      const stake =
        ids.find(
          (id) => s.items[id].holder === other && needed(s, actor, id),
        ) ||
        ids.find((id) => s.items[id].holder === other && !isDoomCard(id)) ||
        null;
      out.push(threatOffer(actor, other, stake));
    }
    if (talks && !hasTemperament(other))
      out.push(
        offer(
          "talk",
          actor,
          null,
          other,
          `${nameOf(actor)} has a conversation with ${nameOf(other)}.`,
          [other],
        ),
      );
  }
  const visibleHolders = new Set(known);
  const fightOpponent = conflict ? opponentOf(conflict, actor) : null;
  for (const id of ids) {
    const item = s.items[id];
    const root = rootHolder(s, id);
    if (
      (s.actors[root]?.place ?? root) !== here ||
      !entityActive(s, id) ||
      (Object.hasOwn(s.actors, root) && !visibleHolders.has(root))
    )
      continue;
    if (
      !lockedByFight &&
      !fixedBook(id) &&
      !isDoomCard(id) &&
      !rescueGuard(s, actor, id) &&
      canLiftGuardShield(s, actor, id) &&
      canReach(s, actor, id) &&
      item.holder !== actor &&
      hasSpace(s, actor, id)
    ) {
      out.push(
        offer(
          "take",
          actor,
          id,
          null,
          `${nameOf(actor)} ${things[item.holder] ? "uncovers and takes" : "takes"} ${theName(id)}.`,
          [id],
        ),
      );
    }
    out.push(...packItemActions(s, actor, id, item, { offer, canReach }));
    if (!lockedByFight && readableBook(s, id, actor))
      out.push({ ...offer("read", actor, id, null, `${nameOf(actor)} reads ${theName(id)}.`, [id]), label: "Read" });
    if (item.holder === actor) {
      // Food and drink are eaten or drunk by whoever holds them, alone or
      // with someone here (rules 102).
      const hungry = conflict?.resolve[actor] < 4;
      const meal = (!lockedByFight || hungry) && consumable(id);
      if (meal && !mealConflict(s, actor, id)) {
        const verb = meal === "drink" ? "drinks" : "eats";
        out.push(
          offer(
            "eat",
            actor,
            id,
            null,
            `${nameOf(actor)} ${verb} ${theName(id)}.`,
            [id],
          ),
        );
        for (const other of lockedByFight ? [] : company)
          out.push(
            offer(
              "eat",
              actor,
              id,
              other,
              `${nameOf(actor)} ${verb} ${theName(id)} with ${nameOf(other)}.`,
              [id, other],
            ),
          );
      }
      if (!lockedByFight && !ownsGuardShield(actor, id) && !isDoomCard(id))
        out.push(
          ajaxGraveOffering(s, actor, id, offer) ?? offer(
            "drop",
            actor,
            id,
            here,
            `${nameOf(actor)} puts ${theName(id)} in ${nameOf(here)}.`,
            [id],
          ),
        );
      const giveTargets = ownsGuardShield(actor, id) || isDoomCard(id)
        ? []
        : lockedByFight
        ? conflict?.item === id && fightOpponent && company.includes(fightOpponent)
          ? [fightOpponent]
          : []
        : [
            ...new Set([
              ...company,
              ...actorIds.filter((other) => other !== actor && corpseAt(s, other, here) && entityActive(s, other)),
            ]),
          ];
      for (const other of giveTargets) {
        const rite = !company.includes(other) || !hasSpace(s, other, id)
          ? Boolean(packGiveChoice(s, { actor, item: id, target: other }))
          : false;
        if (!company.includes(other) && !rite) continue;
        if (!hasSpace(s, other, id) && !rite) continue;
        if (keepsForGood(other) && !canSacrifice(id)) continue;
        const returning = returnsPondLamp(s, { actor, item: id, target: other });
        const words = returning ? "returns" : "gives";
        out.push(offer("give", actor, id, other,
          `${nameOf(actor)} ${words} ${theName(id)} to ${nameOf(other)}.`, [id, other]));
      }
    } else if (
      !lockedByFight &&
      actorIds.includes(item.holder) &&
      item.holder !== actor &&
      !keepsElysiumToken(item.holder, id) &&
      !keptByOffice(s, item.holder, id) &&
      !ownsGuardShield(item.holder, id) &&
      !isDoomCard(id) &&
      canLiftGuardShield(s, actor, id) &&
      hasSpace(s, actor, id)
    ) {
      const owner = item.holder;
      const borrowing = canBorrowPondLamp(s, actor, id, owner);
      const text = borrowing ? `${nameOf(actor)} asks to borrow the Lamp from Pip.`
        : `${nameOf(actor)} asks ${nameOf(owner)} for ${theName(id)}.`;
      out.push(offer("ask", actor, id, owner, text, [id, owner]));
    }
  }
  if (!lockedByFight) {
    const tradePartners = new Set(
      payments.length ? company.filter((other) => !humanHeld(s, other)) : [],
    );
    const tradeGoods = ids.filter(
      (id) =>
        tradePartners.has(s.items[id].holder) &&
        entityActive(s, id) &&
        !ownsGuardShield(s.items[id].holder, id) &&
        !isDoomCard(id) &&
        canLiftGuardShield(s, actor, id),
    );
    for (const give of payments) {
      if (ownsGuardShield(actor, give) || isDoomCard(give)) continue;
      for (const receive of tradeGoods) {
        if (!tradePossible(s, actor, give, receive)) continue;
        const other = s.items[receive].holder;
        const action = offer(
          "trade",
          actor,
          give,
          other,
          `${nameOf(actor)} trades ${theName(give)} for ${ownName(other, receive)}.`,
          [give, receive],
        );
        action.receive = receive;
        action.key += ":" + receive;
        out.push(action);
      }
    }
  }
  out.push(...fixtureOffers(s, actor, sensesFor(s)));
  if (!lockedByFight) out.push(...boxAccepts(s, actor, offer));
  if (!lockedByFight) for (const { owner } of helpOffers(s, actor))
    out.push({ ...offer("help", actor, null, owner, `${nameOf(actor)} offers to help ${nameOf(owner)}.`, []), label: `Help ${nameOf(owner)}` });
  if (actor === currentActor(s) || controlledByHuman(s, actor)) {
    const level = levelQuest(s, actor);
    if (level?.assist) {
      out.push({
        ...offer("unassist", actor, null, null,
          `${nameOf(actor)} sets aside the quest to help ${nameOf(level.assist.source)}.`, []),
        label: "Set aside",
      });
    } else if (!lockedByFight) {
      for (const { source } of assistOffers(s, actor)) {
        out.push({
          ...offer("assist", actor, null, source,
            `${nameOf(actor)} offers to help ${nameOf(source)}.`, []),
          label: `Help ${nameOf(source)}`,
        });
      }
    }
    if (!lockedByFight) for (const { holder, card } of holderOffers(s, actor)) {
      const help = offer("accept", actor, null, holder, `${nameOf(actor)} offers to help ${nameOf(holder)}.`, []);
      out.push({ ...help, key: `${help.key}:${card}`, holder, label: `Help ${nameOf(holder)}` });
    }
    questsOf(s, actor).forEach((w, quest) => {
      const goal = questWords(stepGoal(s, w, actor));
      const drop = offer(
        "drop",
        actor,
        null,
        null,
        `${nameOf(actor)} abandons their quest to ${goal}.`,
        [],
      );
      out.push({ ...drop, quest, key: `${drop.key}:${quest}` });
    });
    out.push(
      ...tarotActions(s, actor, offer),
      ...packHumanActions(s, actor, {
        offer,
        canReach,
        company: company.filter((id) => !controlledByHuman(s, id)),
        stays: (id) => staysFor(s, id, actor),
      }),
    );
  }
  out.push(...buryOffers(s, actor, offer, nameOf));
  const rite = !lockedByFight && (actor === currentActor(s) || controlledByHuman(s, actor)) && s.polynicesRitual
    ? polynicesOfferActions(s, actor, aetherShade(s, actor), offer) : [];
  if (rite.some((a) => a.kind === "accept"))
    out.splice(0, out.length, ...out.filter((a) => a.kind !== "talk" || a.target !== POLYNICES));
  out.push(...rite);
  out.push(...cutOffers(s, actor, offer, nameOf));
  // A sleeping resident is asked, traded with and invited only once awake;
  // a Give it keeps for waking (rules 100).
  const open = roomLocked(s, here, actor, out).filter(
    (a) =>
      (!["ask", "trade", "accompany"].includes(a.kind) ||
      !residentAsleep(s, a.target)) && (a.ritual === "polynices" || shadeOnly(s, actor, a)),
  );
  // The refusal and its follow-up expire together, even after another turn.
  if (controlledByHuman(s, actor) && !lockedByFight) {
    for (const ask of open.filter(a => a.kind === "ask")) {
      if (!priorRefusal(s, actor, ask)) continue;
      const index = open.findIndex(a => a.kind === "threaten" && a.target === ask.target);
      if (index < 0) continue;
      const follow = threatOffer(actor, ask.target, ask.item, ask.cards);
      if (here === "station") follow.duel = true;
      if (open[index].cards.length) open.push(follow);
      else open[index] = follow;
      ask.cards = [];
    }
  }
  if (!lockedByFight && controlledByHuman(s, actor)) markGiftChoices(s, open);
  // Every Give and Trade is offered. While planning, residents only consider
  // the offers they expect the other side to accept.
  return planReads ? open.filter((a) => expects(s, a)) : open;
}
// A battle locks movement, conversation and ordinary item and story plays.
// Wait, combat plays and the defender's demanded handover are still allowed.
const ROOM_LOCKED = new Set([
  "accept",
  "eat",
  "talk",
  "threaten",
  "move",
  "accompany",
  "course",
  "gate",
  "take",
  "drop",
  "give",
  "trade",
  "ask",
  "read",
  "cut",
]);
// Another player's fight doesn't hold a shared-play bystander in the room.
const freeBystander = (s, actor) =>
  sharedEnabled(s) && controlledByHuman(s, actor) && !standoffFor(s, actor);
function roomLocked(s, here, actor, actions) {
  if (!s.standoffs.some((c) => c.location === here) || freeBystander(s, actor)) return actions;
  const conflict = standoffFor(s, actor);
  // A player who has had this round's play waits for the other players.
  if (awaitsRound(s, conflict, actor)) return actions.filter((a) => a.kind === "wait" && !a.sleep);
  return actions.filter(
    (a) =>
      !(ROOM_LOCKED.has(a.kind) || isPackRoomLocked(a.kind)) ||
      (a.kind === "drop" && !a.item) ||
      (a.kind === "eat" && !a.target && conflict) ||
      (a.kind === "give" &&
        conflict?.item === a.item &&
        a.target === opponentOf(conflict, actor)),
  );
}
// Prefer an exact match before dropping the actor from the selection.
export function resolveLegalAction(s, action, actor = currentActor(s)) {
  const exact = legalActions(s, actor).find(a => a.key === action?.key);
  if (exact?.kind !== "talk" || !exact.target || action.requestOwner !== exact.target ||
      !unheardRequest(s, actor, exact.target)) return exact;
  return { ...exact, requestOwner: exact.target };
}

export function matchingActions(s, selected, actor = currentActor(s)) {
  const all = [...new Set(selected)];
  const set = all.filter((id) => id !== actor);
  const match = (cards) => (a) =>
    Array.isArray(a.cards) &&
    a.cards.length === cards.length &&
    cards.every((id) => a.cards.includes(id));
  const actions = legalActions(s, actor);
  const exact = all.length > set.length ? actions.filter(match(all)) : [];
  return exact.length || !set.length ? exact : actions.filter(match(set));
}
