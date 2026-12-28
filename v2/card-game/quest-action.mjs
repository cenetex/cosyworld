import { discardable } from "./quest-card.mjs";
import { playLabel, playText } from "./cards.mjs";
import { questAction } from "./presentation.mjs";

const revealAction = action => ({ action, confirmKey: null, label: "Reveal", tap: "Reveal", title: "Reveal" });

export function pickedQuestAction(quest, legal, revision, confirmation, guide) {
  if (!quest) return null;
  if (quest.holderCard) {
    const action = legal.find(a => a.actor === quest.actor && a.kind === "accept" && a.holder === quest.offer);
    return action ? { action, confirmKey: null, label: action.label, tap: action.label, title: quest.instruction } : null;
  }
  if (quest.kind === "person" && (quest.talk || quest.unheard)) {
    const action = legal.find(a => a.kind === "wake" && a.actor === quest.actor && a.target === quest.offer);
    if (action) return { action, confirmKey: null, label: action.label, tap: action.label, title: playText(action) };
  }
  if (quest.talk) return null;
  if (quest.unheard) {
    const action = quest.kind === "place"
      ? legal.find(a => a.actor === quest.actor && a.kind === "wait" && !a.sleep && !a.guards && !a.waitingForShip)
      : quest.kind === "person" && legal.find((a) =>
        a.kind === "talk" && a.actor === quest.actor && a.target === quest.offer && !a.label);
    if (!action) return null;
    const reveal = action.kind === "talk" && quest.key === `offer:${quest.offer}` ? { ...action, requestOwner: quest.offer } : action;
    return revealAction(reveal);
  }
  if (quest.face === "offered") {
    const action = quest.ready && legal.find((a) =>
      a.kind === "accept" && a.actor === quest.actor && a.tarot === "offer");
    return action ? { action, confirmKey: null, label: action.label, tap: action.label, title: quest.caption } : null;
  }
  if (quest.shipCall) {
    const action = legal.find((a) => a.waitingForShip === quest.shipCall.id ||
      (a.kind === "move" && !a.item && a.target === quest.shipCall.place));
    if (!action) return null;
    const label = action.kind === "move" ? "Board ship" : playLabel(action);
    return { action, confirmKey: null, label, tap: label, title: quest.shipCall.status };
  }
  if (quest.pendingTarot || (quest.pendingRest && quest.atGoal)) {
    const waits = legal.filter(a => a.kind === "wait" && a.actor === quest.actor && !a.guards);
    const action = waits.find(a => a.sleep) ?? waits.find(a => !a.sleep);
    if (!action) return null;
    const label = action.sleep ? "Sleep" : "Wait";
    return { action, confirmKey: null, label, tap: label, title: action.sleep ? "Sleep" : "Wait to settle down before sleeping" };
  }
  if (quest.locked && !quest.assisting) return null;
  if (guide?.action && !quest.blocked && ["personal", "rest"].includes(quest.phase)) {
    const action = legal.find(a => a.actor === quest.actor && a.key === guide.action.key);
    if (!action) return null;
    if (action.kind === "talk") {
      if (quest.personal?.want?.step?.verb !== "meet" || quest.target !== action.target) return null;
      return { action, confirmKey: null, label: "Meet", tap: "Meet", title: "Meet" };
    }
    const label = playLabel(action);
    return { action, confirmKey: null, label, tap: label, title: guide.title || label };
  }
  if (quest.seals !== undefined || quest.offer) {
    const action = legal.find((a) => a.actor === quest.actor && (quest.assisting
      ? a.kind === "unassist"
      : quest.offer && a.kind === "assist" && a.target === quest.offer));
    const play = action ?? (guide?.action?.kind === "trade" && legal.find(a => a.key === guide.action.key));
    if (!play) return null;
    const label = playLabel(play);
    return { action: play, confirmKey: null, label, tap: label, title: playText(play) || label };
  }
  const action = questAction(
    legal,
    quest.index,
    quest.turnable,
    quest.face === "reward" || Boolean(quest.choice),
    discardable(quest),
  );
  if (!action) return null;
  if (quest.turnable) return revealAction(action);
  const accept = action.kind === "accept" ? action.label : null;
  const confirmKey = accept ? null : `${revision}:${quest.key}`;
  const confirming = confirmKey !== null && confirmation === confirmKey;
  return {
    action,
    confirmKey,
    label: confirming ? "Confirm?" : playLabel(action),
    tap: accept ?? (confirming ? "Confirm" : "Discard"),
    title: accept ? playText(action) : "Discard this quest",
  };
}
