// Who a committed play's words may come from. speech.json names the voices
// of each occasion; the narrator asks them, and from rules 93 the shared
// speech op refuses any other speaker.
import {
  currentActor,
  standoffFor,
  fightersOf,
  REFUSED_VERBS,
} from "./world.mjs";
import { aetherShade } from "./world/aether.mjs";
import { humanAvatarIds } from "./human-cast.mjs";
import { levelOf } from "./want.mjs";
import { levelTier, tiers } from "./level-tiers.mjs";
import { resentment } from "./motives.mjs";
import { ownerWant } from "./quest-call.mjs";
import { placeFactId, questFactId } from "./knowledge.mjs";
import { questFor, toldWant } from "./talk-quest.mjs";
import { revealed } from "./want-talk.mjs";
import { listenerDeal } from "./world/arcana.mjs";
import { hasTemperament } from "./pack-rules.mjs";
import { recitalContext } from "./pack-recital.mjs";
import { packDefinitions } from "./pack-registry.mjs";
import { visitSpeech } from "./visit-speech.mjs";
import { profiles } from "./memory.mjs";
import speech from "./speech.json" with { type: "json" };

export function talkRewardLevel(world, actor, target) {
  if (!actor || !target || actor === target) return null;
  const delta = levelOf(world, target) - levelOf(world, actor);
  return delta >= 2 ? "voice" : delta === 1 ? "text" : null;
}

export function talkWantReveal(world, actor, target, turn = world.turn) {
  const want = ownerWant(world, target);
  if (!want || !actor || !target || actor === target) return null;
  const memory = world.knowledge?.known?.[actor]?.[questFactId(target, want)];
  if (!memory || memory.teller !== target || memory.learnedTurn !== turn)
    return null;
  return talkRewardLevel(world, actor, target);
}

export function talkRewardPreview(world, actor, target) {
  const want = ownerWant(world, target);
  if (!want || !actor || !target || actor === target) return null;
  if (
    toldWant(world, actor, target) ||
    !revealed(world, target, want, actor) ||
    !questFor(world, target, want)
  )
    return null;
  return talkRewardLevel(world, actor, target);
}

export function talkRewardTier(world, actor, target) {
  const reward = talkRewardPreview(world, actor, target);
  if (!reward) return null;
  const targetTier = levelTier(levelOf(world, target));
  const floorRank = reward === "voice" ? 2 : 1;
  return targetTier.rank >= floorRank ? targetTier : tiers[floorRank];
}

// The player's play this turn. A topic's story choice commits at the Talk
// that reserves it and logs just after it (#1581); the Talk is still the
// play, so the fact it reserved leads the scene's disclosures.
export function playedEntry(world) {
  const own = world.log.filter(
    (entry) =>
      entry.turn === world.turn &&
      !entry.generated &&
      entry.kind === "action" &&
      entry.actorId === currentActor(world),
  );
  return own.findLast(
    (entry) =>
      !(
        entry.verb === "choose" &&
        own.some(
          (talk) =>
            talk.seq < entry.seq &&
            talk.verb === "talk" &&
            talk.targetId === entry.targetId,
        )
      ),
  );
}

// speech.json names who speaks on each; every other play is silent and its
// action caption carries the beat.
export const SPEECH_OCCASIONS = [
  "opening",
  "defeat",
  "battle_wait",
  "talk",
  "refused",
  "threatened",
  "wake",
  "companion",
  "first_meeting",
  "want_met",
  "long_rest",
  "first_wait",
  "new_place",
  "reveal",
];

function firstArrival(world, location) {
  const actor = currentActor(world);
  const arrived = (entry) =>
    !entry.generated &&
    entry.locationId === location &&
    entry.fromLocationId &&
    entry.fromLocationId !== location &&
    (entry.actorId === actor ||
      (entry.verb === "accompany" &&
        entry.accepted &&
        entry.targetId === actor));
  return (
    world.log.some((entry) => entry.turn === world.turn && arrived(entry)) &&
    !world.log.some((entry) => entry.turn < world.turn && arrived(entry)) &&
    (world.actors[actor].visited?.at(-1) ?? location) === location
  );
}

function continuesTalk(world, actor, target, location) {
  const previous = world.log.findLast(e => !e.generated && e.kind === "action" &&
    e.turn < world.turn && e.locationId === location && e.verb === "talk" &&
    e.actorId === actor && e.targetId === target);
  if (!previous) return false;
  return world.log.filter(e => e.generated && !e.silent && e.kind === "dialogue" &&
    e.locationId === location && e.turn < world.turn &&
    [actor, target].every(id => e.actorId === id || (e.witnesses ?? e.cast)?.includes(id)))
    .slice(-6)
    .some(e => e.turn === previous.turn && e.seq > previous.seq && e.actorId === target);
}

export function speechOccasions(world, cast) {
  const actor = currentActor(world);
  const played = playedEntry(world);
  const verb = played?.verb;
  if (verb === "claim" || verb === "accept")
    return { occasion: null, speakers: [], scenery: false };
  const awake = (id) => !hasTemperament(id) || world.actors[id]?.awake;
  const near = (id) =>
    Boolean(id) && id !== actor && cast.audience.includes(id) && awake(id);
  const thisTurn = world.log.filter(
    (entry) => entry.turn === world.turn && !entry.generated,
  );
  const playerTalk = verb === "talk" || verb === "ask";
  // The first resident who sought the player out with Talk is answered too.
  const hailed = playerTalk
    ? null
    : thisTurn.find(
        (e) => e.verb === "talk" && e.targetId === actor && near(e.actorId),
      )?.actorId;
  const target = near(played?.targetId) ? played.targetId : hailed || null;
  const talkDisclosure = (world.knowledge?.pending || []).some(
    (p) =>
      p.turn === world.turn &&
      p.eventSeq === played?.seq &&
      ((p.speaker === target && p.listener === actor) ||
        (p.speaker === actor && p.listener === target)),
  );
  const received = played?.exchanged?.find(pair => pair.to === actor && pair.from === target)
    ?.cards.filter(card => card.fresh) || [];
  const placeItem = world.placeCard?.[cast.location];
  const placeReveal = verb === "wait" && !played.sleep && placeItem &&
    world.knowledge?.known?.[actor]?.[placeFactId(cast.location, placeItem)]?.learnedTurn === world.turn;
  const talked =
    verb === "talk" &&
    Boolean(target) &&
    (aetherShade(world, actor) === target ||
      talkWantReveal(world, actor, target) !== null ||
      resentment(world, target, actor) > 0 ||
      received.length > 0 || talkDisclosure ||
      continuesTalk(world, actor, target, cast.location) ||
      humanAvatarIds.includes(target) ||
      Boolean(listenerDeal(world, actor)) ||
      Boolean(recitalContext(world, packDefinitions, target)) ||
      (Boolean(played?.seq) &&
        world.elysiumEncounters?.[target]?.talkedAt === played.seq));
  const waited = cast.resting === actor;
  // A battle open now, or one this play closed: closing sets three turns
  // of peace for each fighter.
  const conflict = standoffFor(world, actor);
  const closedNow = (id) => world.peaceUntil?.[id] === world.turn + 3;
  const fighters = conflict
    ? fightersOf(conflict)
    : closedNow(actor)
      ? Object.keys(world.actors).filter(closedNow)
      : [];
  const helping = verb === "assist" && world.actors[actor].levelQuest?.assist?.source;
  const item = helping || (verb === "take" ? played.itemId : null);
  const focus = !conflict && played?.accepted !== false && item &&
    cast.ids.includes(item) && cast.localItems.includes(item) &&
    [actor, cast.location].includes(world.items[item]?.holder) ? item : null;
  const roles = {
    actor: [actor],
    target: [target],
    host: cast.defeat ? [cast.speakers[0]] : [],
    opponent: fighters.filter(near),
    newcomer: cast.present.filter(
      (id) => near(id) && world.opening?.met[id] === world.turn,
    ),
    met: [actor, target].filter((id) =>
      thisTurn.some((e) => e.verb === "want_met" && e.actorId === id),
    ),
    giver: cast.audience.filter(
      (id) =>
        near(id) &&
        thisTurn.some(
          (e) => e.verb === "want_met" && e.actorId === actor && e.ownerId === id,
        ),
    ),
    place: [cast.location],
    source: [focus, (placeReveal || helping === cast.location) && cast.location],
  };
  const meets = {
    opening: world.turn === (world.began ?? 0),
    defeat: Boolean(cast.defeat),
    talk: talked || Boolean(hailed),
    refused: REFUSED_VERBS.includes(verb) && played.accepted === false,
    threatened: verb === "threaten" && Boolean(target),
    wake: verb === "wake" && Boolean(target),
    battle_wait: waited && fighters.length > 0,
    companion: verb === "accompany" && played.accepted === true,
    first_meeting: roles.newcomer.length > 0,
    want_met: roles.met.length > 0,
    long_rest: waited && cast.rest === "long",
    first_wait:
      !placeReveal && verb === "wait" &&
      !played.sleep &&
      !played.guards &&
      visitSpeech(world, actor).turn === world.turn,
    new_place: firstArrival(world, cast.location),
    reveal: Boolean(focus || placeReveal || helping === cast.location),
  };
  // A defeat has exactly one voice.
  const occasions = meets.defeat
    ? ["defeat"]
    : SPEECH_OCCASIONS.filter((name) => meets[name]);
  const named = occasions.flatMap((name) => speech[name] || []);
  const queue = new Set(named.flatMap((role) => roles[role] || []));
  const scenery = queue.has(cast.location);
  const voices = [...queue].filter(
    (id) => id && cast.ids.includes(id) && profiles[id]?.kind === "avatar",
  );
  return {
    occasion: occasions[0] || null,
    ...(hailed && meets.talk && !meets.defeat && { talkFrom: hailed }),
    // The player's avatar speaks first, so a waiting avatar can reflect.
    speakers: [
      ...voices.filter((id) => id === actor),
      ...voices.filter((id) => id !== actor),
    ].slice(0, focus && scenery ? 2 : 3),
    ...(focus && queue.has(focus) && { focus }),
    ...(placeReveal && scenery && { placeRequest: placeItem }),
    scenery,
  };
}
