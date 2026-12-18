import { handSnapshot, settleHeldItems } from "../held-item.mjs";
import { settleLamp } from "../lamp-state.mjs";
import { reservedItem } from "../pack-items.mjs";
import { crossings, packGiveChoice } from "../pack-registry.mjs";
import { canBorrowPondLamp, owedPondLamp } from "../pond-lamp-loan.mjs";
import { toldWant } from "../talk-quest.mjs";
import { heldOf, holdsAsWanted, layItemCopies, matchesWantedItem, missingLayItems, wantedItems } from "../want.mjs";
import { nameOf, theName, things } from "./catalog.mjs";
import { explorationStep, hasResidentTrust } from "./assist-offers.mjs";
import { rootHolder } from "./items.mjs";
import { levelQuest } from "./level-quest.mjs";
import { stepGoal } from "./lock-goals.mjs";
import { routeBetween, toward } from "./routing.mjs";
import { mealConflict, SUPPER_WAIT, accompanyDecision, expects, priorRefusal, quotedPayment, willingToGive } from "./social.mjs";

const advice = (hint, action = null) => ({ hint, action });
const roadClosed = () => advice("The way is closed. Try another route or wait.");

function lastSeen(s, actor, id) {
  return s.log.findLast(e => e.locationId && e.witnesses?.includes(actor) &&
    (e.witnesses.includes(id) || e.items?.some(item => item.id === id)))?.locationId;
}

export function questPlan(s, actor, actions) {
  const level = levelQuest(s, actor);
  if (!level || level.pendingTarot || !level.required) return null;
  const me = s.actors[actor], here = me.place;
  const legal = actions.filter(a => a.actor === actor);
  const pick = (kind, test = () => true) => legal.find(a => a.kind === kind && test(a));
  const destination = (to, hint) => {
    if (!to || to === here) return null;
    const next = toward(s, actor, to, () => legal);
    if (!next) return roadClosed();
    if (next.kind === "wait") return advice("Wait for the ship to dock.", next);
    const verb = next.kind === "course" ? "Set course for" : "Go to";
    return advice(hint ?? `${verb} ${nameOf(next.target)}.`, next);
  };
  const find = id => {
    const seen = lastSeen(s, actor, id);
    return (seen && me.visited.includes(seen) && destination(seen, "Retrace your steps to the last sighting.")) ||
      advice("Look for another sighting or ask around.");
  };
  const speak = target => {
    const talk = pick("talk", a => (!target || a.target === target) && !priorRefusal(s, actor, a));
    return talk && advice(`Talk to ${nameOf(talk.target)}.`, talk);
  };
  if (level.blocked) return roadClosed();
  if (level.locked && !level.assist) {
    const assist = pick("assist");
    if (assist) return advice(assist.label, assist);
    const gift = pick("give", a => toldWant(s, actor, a.target) &&
      matchesWantedItem(s.actors[a.target].want, a.item) && !a.decision &&
      !reservedItem(s, a.item) && !things[a.item]?.office &&
      !heldOf(me).some(w => matchesWantedItem(w, a.item)) &&
      !priorRefusal(s, actor, a) && expects(s, a));
    if (gift) return advice(`Give ${theName(gift.item)} to ${nameOf(gift.target)} to build trust.`, gift);
    const listener = pick("talk", a => !toldWant(s, actor, a.target) && !priorRefusal(s, actor, a));
    if (listener) return speak(listener.target);
    if (!hasResidentTrust(s, actor)) return advice("Help someone with a request to earn their trust.");
    const used = new Set(level.receipts?.filter(r => r.kind === "route").map(r => r.source));
    const walk = pick("move", a => !a.item && !used.has(a.target) && me.visited.includes(a.target) &&
      routeBetween(s, a.target, here, actor));
    return walk ? advice(`Look for a request at ${nameOf(walk.target)}.`, walk)
      : speak() || advice("Try another place. Your seals are safe.");
  }
  if (level.pendingRest) return level.atGoal ? null : destination(level.root.target);
  if (level.assist?.kind === "route") {
    const { source, discovery } = level.assist;
    if (discovery) return destination(source);
    const walks = legal.filter(a => a.kind === "move" && !a.item);
    const step = explorationStep(s, actor, source, new Set(walks.map(a => a.target)));
    const out = walks.find(a => a.target === step);
    if (!out) return advice("Look for a new path or set this request aside.");
    return advice(me.visited.includes(step)
      ? `Go through ${nameOf(step)} to find somewhere new.`
      : `Visit ${nameOf(step)}, then return.`, out);
  }

  const want = stepGoal(s, level.assist?.want ?? level.root, actor);
  const { kind, target, step } = want;
  const protectedByQuest = item => reservedItem(s, item) || things[item]?.office ||
    (item === "lamp" && owedPondLamp(s)?.borrower === actor) ||
    [want, ...heldOf(me)].some(w => matchesWantedItem(w, item) || w.step?.items?.some(id =>
      layItemCopies(w, id).includes(item)));
  function acquire(ids, path = []) {
    if (path.length >= 3 || ids.some(id => path.includes(id))) return null;
    const take = pick("take", a => ids.includes(a.item) && !reservedItem(s, a.item));
    if (take) return advice(`Take ${theName(take.item)}.`, take);
    const ask = pick("ask", a => ids.includes(a.item) && !reservedItem(s, a.item) &&
      !priorRefusal(s, actor, a) && (canBorrowPondLamp(s, actor, a.item, a.target) ||
        willingToGive(s, a.target, a.item, actor)));
    if (ask) return advice(`Ask ${nameOf(ask.target)} for ${theName(ask.item)}.`, ask);
    const trade = pick("trade", a => ids.includes(a.receive) && !reservedItem(s, a.receive) &&
      !protectedByQuest(a.item) && !path.includes(a.item) && !priorRefusal(s, actor, a) && expects(s, a));
    if (trade) return advice(`Trade ${theName(trade.item)} for ${theName(trade.receive)}.`, trade);
    const offer = legal.find(a => (a.kind === "ask" && ids.includes(a.item)) ||
      (a.kind === "trade" && ids.includes(a.receive)));
    if (!offer) return find(ids[0]);
    const holder = offer.target;
    if (!toldWant(s, actor, holder)) return speak(holder) || advice("Try a different offer later.");
    const payment = wantedItems(s.actors[holder]?.want).filter(id => !protectedByQuest(id));
    if (payment.length && !payment.some(id => rootHolder(s, id) === actor)) {
      const next = acquire(payment, [...path, offer.receive ?? offer.item]);
      if (next?.action) return next;
    }
    return advice("Keep your goal. Try a different offer or wait.");
  }
  if (kind === "person") {
    const to = step?.at ?? (step?.to === actor ? here : null);
    const nearby = s.actors[target]?.place === s.actors[actor].place || pick("talk", a => a.target === target);
    if (to === here && nearby) return speak(target) || advice("Give them time to talk.");
    if (!nearby && !pick("accompany", a => a.target === target))
      return (to && destination(to)) || find(target);
    const next = to ? routeBetween(s, here, to, actor)?.[1] : lastSeen(s, actor, step?.to);
    const invite = pick("accompany", a => a.target === target && a.destination === next &&
      !priorRefusal(s, actor, a) && accompanyDecision(s, actor, target, next).accepted);
    if (invite) return advice(`Ask ${nameOf(target)} to walk to ${nameOf(next)}.`, invite);
    return speak(target) || advice("Give them time or try a different route.");
  }
  if (step?.verb === "call") {
    const conditions = crossings.find(c => c.id === step.crossing)?.unlockWhen ?? [];
    const hand = conditions.find(c => c.kind === "in_hand")?.item;
    const ground = conditions.find(c => c.kind === "grounded")?.item;
    for (const id of [hand, ground]) {
      if (id && rootHolder(s, id) !== actor && s.items[id].holder !== target) return acquire([id]);
    }
    if (target !== here) return destination(target);
    const drop = pick("drop", a => a.item === ground);
    return drop ? advice(`Set down ${theName(ground)}.`, drop) : advice("Check the signal conditions.");
  }
  if (step?.verb === "lay") {
    const missing = missingLayItems(s, want);
    if (!missing.length) return null;
    const copies = missing.map(id => layItemCopies(want, id));
    const needed = copies.find(ids => !ids.some(id => rootHolder(s, id) === actor));
    if (needed) return acquire(needed);
    if (here !== target) return destination(target);
    const drop = pick("drop", a => copies[0].includes(a.item));
    if (drop) return advice(drop.shown ?? `Set down ${theName(drop.item)}.`, drop);
    return advice("Check the arrangement here.");
  }
  if (kind === "item") {
    const ids = wantedItems(want);
    const held = ids.find(id => rootHolder(s, id) === actor);
    if (!held) return acquire(ids);
    if (step?.at && here !== step.at) return destination(step.at);
    if (step?.verb === "give") {
      const payment = quotedPayment(s, step.to, actor);
      const trade = payment && pick("trade", a => a.target === step.to && a.item === held &&
        a.receive === payment && !priorRefusal(s, actor, a) && expects(s, a));
      if (trade) return advice(`Trade ${theName(held)} for ${theName(payment)}.`, trade);
      const give = pick("give", a => a.target === step.to && a.item === held);
      if (!give) return s.actors[step.to]?.place === s.actors[actor].place || pick("talk", a => a.target === step.to)
        ? advice("Wait until you can hand it over.") : find(step.to);
      if (priorRefusal(s, actor, give) || !(packGiveChoice(s, give) || expects(s, give)))
        return speak(step.to) || advice("Give them time or try another offer.");
      if (want.lit !== undefined) {
        const next = structuredClone(s);
        next.items[held].holder = step.to;
        settleHeldItems(next, handSnapshot(s));
        settleLamp(next);
        if (!holdsAsWanted(next, step.to, want))
          return advice(want.lit ? "They need it lit when you hand it over." : "They need it unlit.");
      }
      return advice(give.shown ?? `Give ${theName(held)} to ${nameOf(step.to)}.`, give);
    }
    if (want.lit !== undefined && !holdsAsWanted(s, actor, want))
      return advice(want.lit ? "Find a way to light it first." : "Put the light out first.");
    if (step?.verb === "eat") {
      const eat = pick("eat", a => !a.target && a.item === held);
      if (eat) return advice(eat.text, eat);
      if (mealConflict(s, actor, held)) return advice(SUPPER_WAIT);
    }
    return advice("Leave and return carrying it.");
  }
  return kind === "place" ? destination(target) : null;
}
