import stories from "../arc-stories.json" with { type: "json" };
import { isElysiumModelToken } from "../elysium-models.mjs";
import { shieldRecord } from "../guard-shields.mjs";
import { humanAvatar } from "../human-cast.mjs";
import { usedUp } from "../item-use.mjs";
import { reservedItem } from "../pack-items.mjs";
import { entityActive, neverBack, packThings } from "../pack-registry.mjs";
import { transportPlace } from "../pack-transport.mjs";
import { staysByRole } from "../resident-guard.mjs";
import { inRange } from "../resident-home.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { newWant } from "../want.mjs";
import { arcMemories } from "./arc-memory.mjs";
import { nameOf, places, sanctuaries, theName } from "./catalog.mjs";
import { homeOf, restsAt } from "./home.mjs";
import { hasSpace, rootHolder } from "./items.mjs";
import { isDoomCard } from "./prophecy.mjs";
import { routeBetween } from "./routing.mjs";
import { accompanyDecision, willingToGive } from "./social.mjs";

// A receipt identifies whose help counted. A later observation can give
// that help meaning, but cannot itself become a receipt.
function context(receipt, memories) {
  if (receipt.kind !== "avatar") return null;
  const first = memories.find(m => m.turn === receipt.turn && m.place === receipt.place &&
    (m.source === receipt.source || stories[m.id].helps?.includes(receipt.source)));
  if (!first) return null;
  const later = memories.filter(m => m.origin === first.seq);
  const change = later.some(m => m.place === first.place && stories[m.id].verb !== "move");
  const revisited = later.some(m => !stories[m.id].witnessedTalk &&
    ["move", "talk", "give"].includes(stories[m.id].verb));
  return { text: first.text, score: 1 + Number(change) + Number(revisited) };
}

// Only select a specific object Vale carried for an earlier assist, and
// whose custody or availability Vale can check here. A later transfer may
// require a completely different route to recover it.
function canBring(s, actor, item) {
  const thing = packThings[item];
  if (!s.items[item] || usedUp(s, item) || neverBack(s, item) || !entityActive(s, item) ||
      reservedItem(s, item) || thing?.office || thing?.sealed || thing?.locked ||
      isElysiumModelToken(item) || isDoomCard(item) || shieldRecord(item)) return false;
  if (rootHolder(s, item) === actor) return true;
  const here = s.actors[actor].place, owner = s.items[item].holder;
  if (!hasSpace(s, actor, item)) return false;
  return owner === here || (s.actors[owner]?.place === here &&
    !residentAsleep(s, owner) && willingToGive(s, owner, item, actor));
}

function canMeet(s, actor, target, place, reads) {
  const companion = s.actors[target], here = s.actors[actor].place;
  if (!companion || humanAvatar(target) || companion.fate || !entityActive(s, target) ||
      neverBack(s, target) || residentAsleep(s, target)) return false;
  // A known friend can already be there. An invitation from here requires
  // a route for both parties and a willing companion.
  if (companion.place === place) return true;
  if (companion.place !== here || staysByRole(s, target) || !inRange(s, target, place)) return false;
  const route = routeBetween(s, here, place, target, reads);
  const path = routeBetween(s, here, place, actor, reads);
  return Boolean(route && path && route.length === path.length && route.every((p, i) => p === path[i]) &&
    accompanyDecision(s, actor, target, route[1]).accepted);
}

function reasonFor(receipt, destination) {
  const { kind, source, place, want } = receipt;
  if (kind === "avatar") {
    if (want?.step?.verb === "give" && want.step.to === source)
      return `I gave ${nameOf(source)} ${theName(want.target)}.`;
    return destination === place ? `I helped ${nameOf(source)} there.`
      : `That’s where I chose to help ${nameOf(source)}.`;
  }
  if (kind === "item") return destination === place
    ? `I carried ${theName(source)} home once before.`
    : `That’s where my walk with ${theName(source)} began.`;
  if (kind === "place") return "I brought back something that was missing there.";
  return `I found my way back to ${nameOf(place)} once before.`;
}

// Draw once at unlock. Prefer witnessed developments, then a different
// source from the last level. Earlier deeds win an otherwise equal tie.
export function personalWant(s, actor, receipts) {
  const me = s.actors[actor], here = me.place, reads = {};
  const memories = arcMemories(s, actor);
  const previous = new Set(me.lastArc?.receipts.map(r => r.source));
  const ranked = receipts.filter(r => !r.actor || r.actor === actor).map(r => {
    const memory = context(r, memories);
    return { r, memory, score: (memory?.score ?? 0) * 2 + Number(!previous.has(r.source)) };
  }).sort((a, b) => b.score - a.score || a.r.turn - b.r.turn ||
    (a.r.source < b.r.source ? -1 : Number(a.r.source > b.r.source)));
  const route = place => place && place !== here && Object.hasOwn(places, place) &&
    !transportPlace(place) && entityActive(s, place) && routeBetween(s, here, place, actor, reads);
  for (const { r, memory } of ranked) {
    const { source, turn } = r;
    for (const place of new Set([r.place, r.start])) {
      if (!me.visited.includes(place) || !route(place)) continue;
      const reason = memory?.text || reasonFor(r, place);
      const origin = { source, reason, turn, revision: s.revision };
      // The place itself carries a witnessed story. Revisiting it leaves
      // the traveler free to decide whether to reopen the conversation.
      if (!memory && r.kind === "item" && place === r.place && canBring(s, actor, source))
        return { ...origin, want: { ...newWant("item", source, s.turn),
          story: true, step: { verb: "bring", at: place } } };
      if (!memory && r.kind === "avatar" && canMeet(s, actor, source, place, reads))
        return { ...origin, want: { ...newWant("person", source, s.turn),
          step: { verb: "meet", at: place } } };
      return { ...origin, want: newWant("place", place, s.turn) };
    }
  }
  if (restsAt(actor, here)) return { rest: true, source: here, reason: "You can rest here." };
  const home = homeOf(actor);
  for (const place of new Set([home, ...sanctuaries.filter(x => me.visited.includes(x))])) {
    if (!route(place)) continue;
    return { want: newWant("place", place, s.turn), source: place, turn: s.turn,
      revision: s.revision, reason: place === home ? "It’s time to go home." : "I know a sanctuary there." };
  }
  return null;
}

// Temporary absence, refusal, consumption of renewable stock and blocked
// roads only change the next step. The saved purpose survives.
export function personalInvalid(s, actor, personal) {
  const want = personal?.want;
  if (!want) return false;
  return neverBack(s, want.target) || Boolean(want.step?.at && neverBack(s, want.step.at)) ||
    (want.kind === "person" && s.actors[want.target]?.fate?.state === "grave");
}

const goalKeys = ["want", "source", "turn", "revision", "reason", "eventId"];
const whole = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const placeId = id => typeof id === "string" && Object.hasOwn(places, id);
export function validPersonal(s, actor, personal) {
  if (!personal || typeof personal !== "object" ||
      Object.keys(personal).some(key => !goalKeys.includes(key))) return false;
  const { want, source, turn, revision, reason, eventId } = personal;
  if (typeof source !== "string" || !(placeId(source) || Object.hasOwn(s.actors, source) ||
      Object.hasOwn(s.items, source)) || typeof reason !== "string" || !reason.trim() || reason.length > 300 ||
      (eventId !== undefined && (typeof eventId !== "string" || !eventId || eventId.length > 100)) ||
      !whole(revision, s.revision) || !want || !whole(want.since, s.turn) ||
      !whole(turn, want.since) || want.refusals !== 0 || typeof want.target !== "string") return false;
  const { kind, target, step } = want, keys = Object.keys(want).length;
  if (eventId !== undefined) {
    const origin = s.actors[actor]?.levelQuest?.receipts?.find(r => r.eventId === eventId);
    const destination = step?.at ?? target;
    if (!origin || origin.turn !== turn || origin.source !== source ||
        (destination !== origin.place && destination !== origin.start) ||
        (kind === "item" && (origin.kind !== "item" || destination !== origin.place)) ||
        (kind === "person" && origin.kind !== "avatar")) return false;
  }
  if (kind === "place") return keys === 4 && placeId(target);
  if (!step || !placeId(step.at) || Object.keys(step).length !== 2) return false;
  if (kind === "item") return keys === 6 && want.story === true && target === source &&
    step.verb === "bring" && Object.hasOwn(s.items, target);
  return keys === 5 && kind === "person" && step.verb === "meet" && target === source &&
    target !== actor && Object.hasOwn(s.actors, target);
}

export function personalMet(before, s, actor, personal, action) {
  if (!personal?.want || action?.actor !== actor || action.accepted === false ||
      before.revision < personal.revision || s.revision <= before.revision ||
      s.turn <= personal.want.since) return false;
  const { kind, target, step } = personal.want;
  const place = step?.at ?? target, from = before.actors[actor].place;
  if (s.actors[actor].place !== place) return false;
  // A companion may move away on their own turn after the conversation.
  if (kind === "person" && action.kind === "talk")
    return action.target === target && from === place && before.actors[target]?.place === place;
  const together = action.kind === "accompany" && action.destination === place &&
    s.log.some(e => e.turn === s.turn && e.seq > (before.eventSeq ?? 0) && !e.generated &&
      e.verb === "accompany" && e.actorId === actor && e.targetId === action.target && e.accepted === true);
  if (from === place || (!together && !(action.kind === "move" && action.target === place))) return false;
  if (kind === "person") return together && action.target === target && s.actors[target]?.place === place;
  if (kind === "place") return true;
  return kind === "item" && Boolean(before.items[target] && s.items[target]) &&
    rootHolder(before, target) === actor && rootHolder(s, target) === actor && !usedUp(s, target);
}
