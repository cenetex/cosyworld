import { currentActor, controlledByHuman, humanPresent, awayAvatar } from "../human-cast.mjs";
import { keepReason } from "../life.mjs";
import { reservedItem } from "../pack-items.mjs";
import { valueOf } from "../motives.mjs";
import { nameOf, theName } from "./catalog.mjs";
import { legalActions } from "./legal-actions.mjs";
import { offer } from "./offers.mjs";
import { expects, needed } from "./social.mjs";

// The resident can propose an exchange, never play the traveler's half of it.
export function requestTraveler(s, a, log, witnesses) {
  const { actor, target, item } = a;
  if (controlledByHuman(s, actor) || awayAvatar(s, actor) || !humanPresent(s, target)) return false;
  const trades = legalActions(s, target).filter(t =>
    t.kind === "trade" && t.target === actor && t.item === item &&
    !keepReason(s, actor, t.receive) && !reservedItem(s, t.receive) && expects(s, t));
  const spare = trades.sort((x, y) => valueOf(s, actor, x.receive) - valueOf(s, actor, y.receive))[0]?.receive;
  log(s, "World", spare ? a.text + " " + nameOf(actor) + " offers " + theName(spare) + " in exchange." : a.text, {
    kind: "action", verb: "request", actorId: actor, targetId: target, itemId: item,
    ...(spare ? { receiveId: spare } : {}), witnesses,
  });
  s.actors[actor].lastTalk = s.turn;
  return true;
}

// The short-lived proposal lives in the normal replay log. Recheck both sides
// against the current hand. Moving away or losing custody cancels the answer.
export function keepPlays(s, actor, actions) {
  if (!humanPresent(s, actor)) return [];
  const plays = [], seen = new Set();
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i];
    if (e.generated || e.kind !== "action" || e.verb !== "request" ||
        e.targetId !== actor || s.turn - e.turn >= 2) continue;
    const { actorId: from, itemId: item, receiveId } = e;
    if (seen.has(from) || controlledByHuman(s, from) || awayAvatar(s, from) ||
        s.actors[actor].place !== e.locationId || s.actors[from]?.place !== e.locationId ||
        s.items[item]?.holder !== actor || !needed(s, from, item)) continue;
    seen.add(from);
    if (s.log.slice(i + 1).some(r => !r.generated && (
      (r.verb === "keep" && r.actorId === actor && r.targetId === from && r.itemId === item) ||
      (["move", "retreat", "sent-home", "threaten"].includes(r.verb) && [actor, from].includes(r.actorId)) ||
      (r.verb === "accompany" && r.accepted && [r.actorId, r.targetId].some(id => id === actor || id === from))
    ))) continue;
    const candidates = actions.filter(a => a.item === item && a.target === from);
    const trade = candidates.find(a => a.kind === "trade" && a.receive === receiveId && expects(s, a));
    if (!trade && !candidates.some(a => a.kind === "give")) continue;
    const keep = offer("keep", actor, item, from, nameOf(actor) + " keeps " + theName(item) + ".", []);
    plays.push({ ...keep, key: keep.key + ":" + e.seq, remaining: 2 - (s.turn - e.turn),
      ...(trade ? { payment: receiveId } : {}), label: "Keep" });
  }
  return plays;
}

export function residentRequests(s, actor = currentActor(s), actions = legalActions(s, actor)) {
  const requests = [];
  for (const keep of actions) {
    if (keep.kind !== "keep" || keep.actor !== actor) continue;
    const { target: from, item, payment, remaining } = keep;
    const match = a => a.actor === actor && a.target === from && a.item === item;
    const give = actions.find(a => a.kind === "give" && match(a)) ?? null;
    const trade = actions.find(a => a.kind === "trade" && match(a) && a.receive === payment) ?? null;
    requests.push({ from, item, remaining, offer: payment ?? null, give, trade, keep });
  }
  return requests;
}
