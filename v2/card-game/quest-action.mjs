import { discardable } from "./quest-card.mjs";
import { playLabel, playText } from "./cards.mjs";
import { questAction } from "./presentation.mjs";

export function pickedQuestAction(quest, legal, revision, confirmation) {
  if (!quest) return null;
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
  if (quest.atGoal) {
    const action = legal.find((a) => a.actor === quest.actor && a.kind === "wait" && !a.sleep && !a.guards);
    if (!action) return null;
    return { action, confirmKey: null, label: "Wait", tap: "Wait", title: "Wait here to complete your level quest" };
  }
  if (quest.seals !== undefined || quest.offer) {
    const action = legal.find((a) => a.actor === quest.actor && (quest.assisting
      ? a.kind === "unassist"
      : quest.offer && a.kind === "assist" && a.target === quest.offer));
    if (!action) return null;
    const label = playLabel(action);
    return { action, confirmKey: null, label, tap: label, title: playText(action) || label };
  }
  const action = questAction(
    legal,
    quest.index,
    quest.turnable,
    quest.face === "reward" || Boolean(quest.choice),
    discardable(quest),
  );
  if (!action) return null;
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
