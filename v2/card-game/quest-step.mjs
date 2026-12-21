import { settleHeldItems, handSnapshot, settleLamp, entityActive, packGiveChoice, accompanyDecision, expects, itemPlace, legalActions, play, willingToGive, holdsAsWanted, layItemCopies, matchesWantedItem, missingLayItems, wantedItems } from "./rules.mjs";
// A quest offers its legal step. The player chooses how to gather supplies and get there.
import { loafKnown, questDetail, questVisible } from "./quest-card.mjs";
import { questPlan } from "./rules.mjs";

export const NOT_FOUND = {
  item: "Not found yet",
  person: "Not met yet",
  place: "Not discovered yet",
};

function accepted(world, action) {
  if (action.kind === "trade") return expects(world, action);
  if (action.kind === "give")
    return packGiveChoice(world, action) || expects(world, action);
  if (action.kind === "ask")
    return willingToGive(world, action.target, action.item, action.actor);
  if (action.kind === "accompany")
    return accompanyDecision(
      world,
      action.actor,
      action.target,
      action.destination,
      true,
    ).accepted;
  // Meal consent is private to the rules. Read its resolved event from a copy.
  if (action.kind === "eat" && action.target) {
    const result = play(world, action, world.revision, action.actor);
    return (
      result.ok &&
      result.state.log.some(
        (event) =>
          event.seq > world.eventSeq &&
          event.verb === "eat" &&
          event.actorId === action.actor &&
          event.accepted === true,
      )
    );
  }
  return true;
}

function sharesMeal(world, action, companion) {
  const result = play(world, action, world.revision, action.actor);
  return (
    result.ok &&
    result.state.log.some(
      (event) =>
        event.seq > world.eventSeq &&
        event.verb === "eat" &&
        event.actorId === action.actor &&
        event.sharedWithIds?.includes(companion),
    )
  );
}

export function questStep(world, quest, covered, legal = legalActions(world)) {
  if (!questVisible(world, quest)) return null;
  const { actor, kind, target, step } = quest;
  if (quest.phase || (quest.assisting && quest.returnTrip)) {
    if (quest.pendingTarot || (quest.pendingRest && quest.atGoal)) return null;
    if (covered && target) return { reason: NOT_FOUND[kind] ?? NOT_FOUND.item };
    return questPlan(world, actor, legal);
  }
  if (kind === "connect" || !target) return null;
  if (covered) return { reason: NOT_FOUND[kind] ?? NOT_FOUND.item };
  const here = world.actors[actor].place,
    loaf = quest.ritual === "first-loaf",
    mine = legal.filter((a) => a.actor === actor),
    placeOf = (id) => world.actors[id]?.place,
    choose = (test) => {
      // Let a guest answer the actual invitation. The cue cannot predict consent.
      const action = mine.find((a) => test(a) && (loaf || accepted(world, a)));
      return action ? { action } : null;
    },
    arrive = (place) =>
      choose((a) => a.kind === "move" && !a.item && a.target === place);
  if (quest.ritual === "polynices" && here === step.at)
    return choose((a) => a.ritual === "polynices" && a.kind === "drop");
  if (step?.verb === "lay") {
    if (here !== target) return null;
    if (quest.remaining)
      return choose(
        (a) =>
          a.kind === "give" &&
          layItemCopies(quest, quest.remaining[0]).includes(a.item) &&
          a.target === "greek-antigone" &&
          packGiveChoice(world, a),
      );
    const missing = missingLayItems(world, quest);
    return missing.length === 1
      ? choose((a) => a.kind === "drop" && layItemCopies(quest, missing[0]).includes(a.item))
      : null;
  }
  if (step?.verb === "rest")
    return kind === "place" && here === target ? { rest: true } : null;
  if (step?.verb === "trade")
    return choose((a) => a.kind === "trade" && a.target === step.to && a.item === target && a.receive === step.for);
  if (step?.verb === "give")
    return choose(
      (a) => a.kind === "give" && matchesWantedItem(quest, a.item) && a.target === step.to,
    );
  if (step?.verb === "eat") {
    if (step.at && here !== step.at) return null;
    if (loaf && !step.with)
      return choose((a) => a.kind === "eat" && !a.target && matchesWantedItem(quest, a.item));
    const meal = choose(
      (a) => a.kind === "eat" && matchesWantedItem(quest, a.item) &&
        (!step.with || a.target === step.with ||
          (!a.target && placeOf(step.with) === here && sharesMeal(world, a, step.with))),
    );
    if (meal || quest.ritual !== "walk" || placeOf(step.with) !== here) return meal;
    const wait = mine.find(a => a.kind === "wait" && !a.sleep && !a.guards);
    if (!wait) return null;
    const result = play(world, wait, world.revision, actor);
    return result.ok && result.state.log.some(e =>
      e.seq > world.eventSeq && e.verb === "eat" && e.actorId === step.with &&
      e.targetId === actor && e.accepted && matchesWantedItem(quest, e.itemId))
      ? { action: wait } : null;
  }
  if (step?.verb === "find") {
    const sites = wantedItems(quest)
      .filter((id) => id === target || entityActive(world, id))
      .map((id) => itemPlace(world, id));
    return choose((a) => a.kind === "move" && !a.item && sites.includes(a.target));
  }
  if (step?.verb === "meet")
    return !step.at || placeOf(target) === step.at
      ? arrive(placeOf(target))
      : null;
  if (step?.verb === "bring") {
    const to = step.at ?? placeOf(step.to);
    if ((quest.ritual === "walk" || loaf) && placeOf(target) === to) return arrive(to);
    if (kind === "person")
      return choose(
        (a) =>
          a.kind === "accompany" && a.target === target && a.destination === to,
      );
    if (step.to && placeOf(step.to) !== to) return null;
    return holdsAsWanted(world, actor, quest)
      ? arrive(to)
      : here === to
        ? choose((a) => ["take", "ask"].includes(a.kind) && matchesWantedItem(quest, a.item))
        : null;
  }
  if (step) return choose((a) => a.kind === step.verb && a.target === target);
  if (kind === "place") return arrive(target);
  if (kind === "person")
    return choose((a) => a.kind === "talk" && a.target === target);
  if (kind !== "item") return null;
  const targets = wantedItems(quest);
  return choose((a) => {
    if (
      !["take", "ask"].includes(a.kind) ||
      !targets.some((id) => a.item === id || world.items[id]?.holder === a.item ||
        world.items[a.item]?.holder === id)
    )
      return false;
    const next = structuredClone(world);
    next.items[a.item].holder = actor;
    settleHeldItems(next, handSnapshot(world));
    settleLamp(next);
    return holdsAsWanted(next, actor, quest);
  });
}

export function firstLoafAction(world, quest, known, legal) {
  if (!loafKnown(quest, known)) return null;
  const action = questStep(world, quest, false, legal)?.action;
  return action && action.cards.every((id) => known(id)) ? action : null;
}

export function questGuidance(world, quest, legal, known = () => true) {
  if (quest?.offer && quest.step?.verb === "trade" && !quest.locked &&
      [quest.offer, quest.target, quest.step.for].every(known)) {
    const trade = questStep(world, quest, false, legal)?.action;
    if (trade) return { action: trade };
  }
  if ((!quest?.phase && !(quest?.assisting && quest.returnTrip)) || quest.pendingTarot) return null;
  const plan = questStep(world, quest, false, legal);
  const action = plan?.action && legal.find(a => a.actor === quest.actor && a.key === plan.action.key);
  const visible = action && [action.target, action.item, action.destination, action.receive]
    .every(id => !id || known(id));
  const detail = questDetail(quest, known);
  const returning = quest.phase === "personal" && quest.kind === "place" &&
    action?.kind === "move" && action.target === quest.target;
  const homeward = quest.assisting && quest.returnTrip === "return" &&
    (action?.kind === "move" && !action.item || action?.kind === "course" ||
      action?.kind === "wait" && !action.sleep && !action.guards);
  const hint = plan?.action && !visible ? "Look at the nearby cards first" : returning ? "" : plan?.hint;
  return {
    note: [detail, hint].filter(Boolean).join(" · "),
    title: visible ? plan.hint : "",
    action: visible && !quest.blocked && (homeward || quest.phase === "personal" || quest.phase === "rest") ? action : null,
  };
}
