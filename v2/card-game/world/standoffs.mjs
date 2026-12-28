import { earnedTrust } from "./company.mjs";
import forest from "../forest.json" with { type: "json" };
import { controlledByHuman, humanPresent, sharedEnabled } from "../human-cast.mjs";
import { isNight, levelTier } from "../level-tiers.mjs";
import { entityTierOf, grantTieredLevels, raiseItemLevel } from "./ecosystem.mjs";
import { isDoomCard } from "./prophecy.mjs";
import { guardShields, ownsGuardShield, shieldOfGuard, wearsShield } from "../guard-shields.mjs";
import { avoidsStandoffs, entityActive, packActorIds, packPeople } from "../pack-registry.mjs";
import { markCrossed, runHash } from "../pack-rules.mjs";
import { isCourse, moveTransport } from "../pack-transport.mjs";
import { guardPost, wayLifted } from "../resident-guard.mjs";
import { gateGuardIds, gatePost } from "../gate-presence.mjs";
import { factions, membersOf } from "../faction.mjs";
import { hostile } from "./factions.mjs";
import { rangeOf } from "../resident-home.mjs";
import { levelOf } from "../want.mjs";
import { nameOf, theName, things } from "./catalog.mjs";
import { arriveByRoad, exits, visibleExits } from "./geography.mjs";
import { lampNeeded } from "./trail-light.mjs";
import { homeOf } from "./home.mjs";
import { carried as carriedItems, rootHolder } from "./items.mjs";
import { guestHarmed } from "./office.mjs";
import { physicalRoute as routeBetweenDefault } from "./routing.mjs";
import { humanHeld, needed, safeAtHome } from "./social.mjs";
import { finishWatchDefeat } from "./watch.mjs";
import { settleWildernessCombat } from "./wilderness.mjs";
import { inRansomTruce, triggerGriefFlip } from "./mythic-wrath.mjs";

const ids = Object.keys(things);
const actorIds = [...Object.keys(forest.people), ...packActorIds];

// A battle holds its whole room. Its combatants are the keys of `resolve`,
// in the order they joined; rules 84 keeps no sides.
export const fightersOf = (c) => Object.keys(c.resolve);
export const standoffFor = (s, actor) =>
  s.standoffs.find((c) => Object.hasOwn(c.resolve, actor));
export const opponentOf = (c, actor) =>
  c.challenger === actor ? c.defender : c.challenger;
// Strength in a contest goes by level tier: avatars in one tier are equal.
const tierOf = (s, id) => levelTier(levelOf(s, id)).rank;
export const outranks = (s, actor, other) => tierOf(s, actor) > tierOf(s, other);
export const strikePower = (s, actor, target) =>
  2 + Math.sign(tierOf(s, actor) - tierOf(s, target));
// A strike lands a seeded 1 to strikePower, rolled from the run seed and the
// play, so every table and every replay agrees on it.
export function strikeDamage(s, actor, target) {
  const roll = runHash(s, `strike:${s.revision}:${actor}:${target}`);
  return 1 + (roll % strikePower(s, actor, target));
}
export function eatInFight(s, actor) {
  const c = standoffFor(s, actor);
  if (c) c.resolve[actor] = Math.min(4, c.resolve[actor] + 1);
}
// In shared play each player in a fight gets one play a round: a player who
// has played waits until every other player in the fight has played too, so
// a quick tapper can't strike twice before the other answers. A player who
// lets ROUND_WAIT turns pass without playing gives up that round's play.
export const ROUND_WAIT = 4;
const playersIn = (s, c) =>
  fightersOf(c).filter((id) => controlledByHuman(s, id) && humanPresent(s, id));
const roundOver = (s, c) => s.turn - (c.roundTurn ?? c.opened) >= ROUND_WAIT;
export function awaitsRound(s, c, id) {
  if (!c || !sharedEnabled(s) || !c.moved?.[id] || roundOver(s, c)) return false;
  return playersIn(s, c).some((other) => other !== id && !c.moved[other]);
}
export function markRoundPlay(s, c, id) {
  if (!sharedEnabled(s) || !controlledByHuman(s, id) || !Object.hasOwn(c.resolve, id)) return;
  const players = playersIn(s, c);
  if (roundOver(s, c)) c.moved = {};
  (c.moved ??= {})[id] = true;
  if (players.every((other) => c.moved[other])) {
    c.moved = {};
    c.roundTurn = s.turn;
  }
}
export function closeStandoff(s, c) {
  s.standoffs = s.standoffs.filter((entry) => entry !== c);
  for (const id of fightersOf(c)) s.peaceUntil[id] = s.turn + 3;
}
// Everyone present joins, except humans in shared play (#1511) and avatars
// whose pack keeps them out of fights. Each joins with four resolve and must
// play before a round without a Strike can complete.
function joinBattle(s, c, id) {
  c.resolve[id] = 4;
  for (const field of ["guarding", "struck", "steppedBack"]) c[field][id] = false;
  s.peaceUntil[id] = Math.min(s.peaceUntil[id], s.turn);
}
function leaveBattle(s, c, id) {
  for (const field of ["resolve", "guarding", "struck", "steppedBack"]) delete c[field][id];
  for (const map of [c.covering, c.hitBy])
    for (const [key, value] of Object.entries(map || {}))
      if (key === id || value === id) delete map[key];
  s.peaceUntil[id] = s.turn + 3;
}
export function leaveStandoff(s, c, id) {
  leaveBattle(s, c, id);
  const over = fightersOf(c).length < 2;
  if (over) closeStandoff(s, c);
  return over;
}
const isBeaten = (s, id) =>
  s.peaceUntil[id] > s.turn && s.actors[id].beatenAt + 3 > s.turn;
const sharedBystanderJoins = (s, c, id) =>
  humanPresent(s, id) && (!sharedEnabled(s) || [c.challenger, c.defender].includes(id));
const fightsHere = (s, c, id) =>
  [c.challenger, c.defender].includes(id) || (!c.duel && !avoidsStandoffs(id) && !safeAtHome(s, id));
// Consecutive defeats per avatar. A win or a rest at a sanctuary clears it;
// the third defeat sends the loser home with empty hands.
export const DEFEATS_TO_SEND_HOME = 3;
// A loss at zero resolve. The first two drop the disputed item and fall back
// along an open path. The third drops everything the loser carries where they
// fell and puts them at home. Being sent home is not a crossing.
const factionOfActor = (s, id) =>
  factions().find((f) => membersOf(s, f).includes(id)) ?? null;

export function defeatInStandoff(s, c, winner, loser, here, { transfer, remember, routeBetween = routeBetweenDefault }) {
  const wild = settleWildernessCombat(s, winner, loser, c, transfer);
  if (wild) {
    leaveBattle(s, c, loser);
    const over = fightersOf(c).length < 2;
    if (over) closeStandoff(s, c);
    const ends = over ? " The battle ends." : "";
    if (wild.kind === "monster-defeated") {
      grantTieredLevels(s, winner, entityTierOf(s, loser));
      return { text: `${wild.text}${ends}`, outcome: "yield", lossCount: 0, droppedItemIds: wild.dropped ? [wild.dropped] : [], to: null };
    }
    return {
      text: `${wild.text}${ends}`,
      outcome: "sent-home",
      lossCount: 1,
      droppedItemIds: wild.dropped ? [wild.dropped] : [],
      to: wild.from,
      arrivalText: `${nameOf(loser)} is knocked back to ${nameOf(wild.from)} by ${nameOf(winner)}.`,
    };
  }
  const defeats = (s.defeats ??= {});
  delete defeats[winner];
  if (winner !== loser && s.actors[winner] && s.actors[loser]) {
    const wf = factionOfActor(s, winner);
    const lf = factionOfActor(s, loser);
    const allies = Boolean(wf && lf && wf.id === lf.id);
    const warEnemy = hostile(s, winner, loser);
    const contraband = Boolean(
      wf?.forbids && s.items[wf.forbids] && rootHolder(s, wf.forbids) === loser,
    );
    const guards = gateGuardIds();
    const gateClash = Boolean(
      gatePost(here) && (guards.includes(winner) || guards.includes(loser)),
    );
    const contested = Boolean(c.item && needed(s, winner, c.item));
    const friend = !warEnemy && !contraband && earnedTrust(s, winner, loser) > 0;
    const realStakes = !allies && !friend && (warEnemy || contraband || gateClash || contested);
    if (realStakes) {
      const targetTier = Math.max(
        entityTierOf(s, loser),
        contested && c.item ? entityTierOf(s, c.item) : 0,
        gateClash ? entityTierOf(s, here) : 0,
      );
      grantTieredLevels(s, winner, targetTier);
      if (wearsShield(s, winner)) {
        const sh = shieldOfGuard(winner);
        if (sh) raiseItemLevel(s, sh, 1, winner);
      }
      if (wf && (warEnemy || contraband || gateClash)) {
        for (const ally of fightersOf(c)) {
          if (ally !== winner && ally !== loser && factionOfActor(s, ally)?.id === wf.id)
            grantTieredLevels(s, ally, targetTier);
        }
      }
    }
  }
  const activeItem = new Set(
    ids.filter((id) => rootHolder(s, id) === loser && entityActive(s, id)),
  );
  s.actors[loser].beatenAt = s.turn;
  if (s.mythic?.wrath) triggerGriefFlip(s, loser, winner);
  const watchItem = packPeople[loser]?.watchItem;
  finishWatchDefeat(s, loser);
  const fallenShield = wearsShield(s, loser)
    ? guardShields().find((g) => g.guard === loser)
    : null;
  if (fallenShield) {
    const dropped = [];
    if (watchItem && s.items[watchItem]?.holder === loser) {
      transfer(s, watchItem, here, `${nameOf(loser)} yields ${theName(watchItem)}.`, true);
      dropped.push(watchItem);
    }
    transfer(
      s,
      fallenShield.shield,
      fallenShield.home,
      `${nameOf(loser)} falls and ${theName(fallenShield.shield)} returns to ${nameOf(fallenShield.home)}.`,
      true,
    );
    delete defeats[loser];
    delete s.actors[loser].guarding;
    delete s.actors[loser].sleeping;
    leaveBattle(s, c, loser);
    const over = fightersOf(c).length < 2 || dropped.includes(c.item) || c.item === fallenShield.shield;
    if (over) closeStandoff(s, c);
    const ends = over ? " The battle ends." : "";
    const dropText = dropped.length ? ` ${nameOf(loser)} drops ${dropped.map(theName).join(", ")}.` : "";
    return {
      text: `${dropText} ${nameOf(loser)} falls and ${theName(fallenShield.shield)} returns to ${nameOf(fallenShield.home)}.${ends}`,
      outcome: "yield",
      lossCount: 1,
      droppedItemIds: [...dropped, fallenShield.shield],
      to: null,
    };
  }
  const lossCount = (defeats[loser] || 0) + 1;
  const home = homeOf(loser, s);
  // A guard beaten at its post is knocked through the way it guards, even
  // a third time: its home is the post (rules 100).
  const gate = gatePost(here) && gateGuardIds().includes(loser) ? gatePost(here) : null;
  const onward = gate && visibleExits(s, here, loser).filter((next) => next !== s.actors[winner].cameFrom && !isCourse(s, here, next, loser));
  const post = gate ? { from: here, to: onward.includes(gate.to) ? gate.to : onward[0] } : guardPost(loser, s);
  const knocked = Boolean(post?.to) &&
    post.from === here && (gate || !wayLifted(s, post.from, post.to)) && entityActive(s, post.to);
  const sentHome =
    !knocked && lossCount >= DEFEATS_TO_SEND_HOME && Boolean(home) && entityActive(s, home) &&
    (humanHeld(s, loser) || Boolean(routeBetween(s, here, home, loser)));
  const dropped = sentHome
    ? ids.filter((id) => s.items[id].holder === loser && activeItem.has(id))
    : [c.item && activeItem.has(c.item) && rootHolder(s, c.item) === loser
        ? c.item
        : ids.find((id) => s.items[id].holder === loser && activeItem.has(id) && !ownsGuardShield(loser, id) && !isDoomCard(id) && needed(s, winner, id))].filter(Boolean);
  if (watchItem && s.items[watchItem]?.holder === loser && !dropped.includes(watchItem))
    dropped.push(watchItem);
  let text = "";
  for (const id of dropped)
    transfer(s, id, here, `${nameOf(loser)} yields ${theName(id)}.`, true);
  if (dropped.length) text += ` ${nameOf(loser)} drops ${dropped.map(theName).join(", ")}.`;
  if (lossCount >= DEFEATS_TO_SEND_HOME) delete defeats[loser];
  else defeats[loser] = lossCount;
  const outcome = sentHome ? "sent-home" : "yield";
  const sealedHere = Boolean(packPeople[loser]?.sealed?.at === here && !s.packs?.[packPeople[loser].packId]?.met?.[loser]);
  const retreatExits = isNight(s) && lampNeeded(s, here) ? exits : visibleExits;
  const to = sealedHere ? null : knocked ? post.to : sentHome ? home
    : retreatExits(s, here, loser).find((next) => !isCourse(s, here, next, loser));
  // The loser leaves the battle; it ends with one combatant left or the
  // disputed item let go.
  leaveBattle(s, c, loser);
  const over = fightersOf(c).length < 2 || dropped.includes(c.item);
  if (over) closeStandoff(s, c);
  const ends = over ? " The battle ends." : "";
  if (!to || to === here) {
    text += sentHome
      ? ` ${nameOf(loser)} is already home.${ends}`
      : ` ${nameOf(loser)} yields here.${ends}`;
    return { text, outcome, lossCount, droppedItemIds: dropped, to: null };
  }
  // A retreat walks an open path; being sent home crosses nothing.
  if (!sentHome) {
    markCrossed(s, here, to);
    arriveByRoad(s, loser, here, to);
  } else {
    s.actors[loser].place = to;
    delete s.actors[loser].cameFrom;
    delete s.actors[loser].returnTrail;
  }
  moveTransport(s, here, to);
  // A resident pushed from home walks back to it (rules 100).
  if (!humanHeld(s, loser) && rangeOf(s, loser) !== null && to !== homeOf(loser, s))
    s.actors[loser].homeward = true;
  for (const id of carriedItems(s, loser, ids))
    if (activeItem.has(id))
      remember(s, id, `${nameOf(loser)} retreated to ${nameOf(to)} with it.`);
  text += sentHome
    ? ` ${nameOf(loser)} is beaten a third time and sent home to ${nameOf(to)}.${ends}`
    : knocked
      ? ` ${nameOf(loser)} is knocked through to ${nameOf(to)}.${ends}`
      : ` ${nameOf(loser)} retreats to ${nameOf(to)}.${ends}`;
  return {
    text, outcome, lossCount, droppedItemIds: dropped, to,
    arrivalText: sentHome
      ? `${nameOf(loser)} arrives home at ${nameOf(to)} with empty hands after a third defeat by ${nameOf(winner)}.`
      : `${nameOf(loser)} arrives at ${nameOf(to)} after yielding to ${nameOf(winner)}.`,
  };
}
export function resolveAttack(
  s,
  a,
  conflict,
  here,
  witnesses,
  { weapon, profile, transfer, remember, routeBetween = routeBetweenDefault },
) {
  // A combatant guarding the target takes the hit, with its own brace.
  const guard = !profile?.bypassesCover && fightersOf(conflict).find(
    (id) => id !== a.actor && conflict.covering?.[id] === a.target,
  );
  const hit = guard || a.target;
  guestHarmed(s, a.actor, hit, here);
  const guarded = conflict.guarding[hit] && !profile?.bypassesGuard;
  const damage = Math.max(
    1,
    strikeDamage(s, a.actor, hit) + (profile?.damageBonus ?? 0) - Number(guarded),
  );
  const resolveBefore = conflict.resolve[hit];
  conflict.guarding[hit] = false;
  conflict.struck[a.actor] = true;
  (conflict.hitBy ??= {})[hit] = a.actor;
  conflict.resolve[hit] = Math.max(0, resolveBefore - damage);
  let text = `${guard ? ` ${nameOf(guard)} steps in front of ${nameOf(a.target)}.` : ""} ${guarded ? "The brace softens the blow. " : ""}${nameOf(hit)} loses ${damage} resolve.`;
  const combat = {
    ...(guard ? { targetId: guard, coveredId: a.target } : {}),
    damage,
    ...(weapon ? { weapon } : {}),
    guarded,
    resolveBefore,
    resolveAfter: conflict.resolve[hit],
    outcome: guarded ? "guarded" : "hit",
    lossCount: s.defeats?.[hit] || 0,
  };
  let arrival = null;
  if (conflict.resolve[hit] === 0) {
    const defeat =
      profile?.onDefeat?.(s, conflict, a.actor, hit, nameOf) ||
      defeatInStandoff(s, conflict, a.actor, hit, here, { transfer, remember, routeBetween });
    text += defeat.text;
    Object.assign(combat, {
      outcome: defeat.outcome,
      lossCount: defeat.lossCount,
      droppedItemIds: defeat.droppedItemIds,
    });
    if (defeat.to)
      arrival = {
        text: defeat.arrivalText,
        kind: "narration",
        verb: defeat.outcome === "sent-home" ? "sent-home" : "retreat",
        actorId: hit,
        targetId: a.actor,
        locationId: defeat.to,
        fromLocationId: here,
        droppedItemIds: defeat.droppedItemIds,
        lossCount: defeat.lossCount,
        witnesses,
      };
  }
  return { text, combat, arrival };
}
export function settleStandoffs(s, addLog) {
  for (const c of [...s.standoffs]) {
    for (const id of fightersOf(c))
      if (s.actors[id].place !== c.location) leaveBattle(s, c, id);
    // Arrivals join the battle: there are no bystanders, except other
    // players in shared play, who stay out of a fight they didn't start.
    for (const id of actorIds)
      if (
        entityActive(s, id) && !Object.hasOwn(c.resolve, id) &&
        s.actors[id].place === c.location && !standoffFor(s, id) && !isBeaten(s, id) &&
        !fightersOf(c).some((other) => inRansomTruce(s, id, other)) &&
        fightsHere(s, c, id) && (!controlledByHuman(s, id) || sharedBystanderJoins(s, c, id))
      )
        joinBattle(s, c, id);
    const separated = fightersOf(c).length < 2;
    const released = c.item && rootHolder(s, c.item) !== c.defender;
    // A resident challenger that has set the disputed item aside before
    // any blow would only stand there; it lets the item go.
    const forgone =
      c.item && !controlledByHuman(s, c.challenger) &&
      !Object.values(c.struck).some(Boolean) && !needed(s, c.challenger, c.item);
    if (separated || released || forgone) {
      closeStandoff(s, c);
      addLog(s, "World",
        separated ? `The fighters part. The battle ends.`
          : released ? `The ${nameOf(c.item)} changes hands. The battle ends.`
            : `${nameOf(c.challenger)} lets ${theName(c.item)} go. The battle ends.`,
        { kind: "narration", actorId: c.challenger, targetId: c.defender, itemId: c.item, locationId: c.location });
    }
  }
}
