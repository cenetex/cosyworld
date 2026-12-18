// Help: a wantless resident takes up a request heard from someone who trusts it,
// as travelers do through "Help <name>" (level-quest.mjs).
import { awayAvatar, controlledByHuman, humanAvatar } from "../human-cast.mjs";
import { usedUp } from "../item-use.mjs";
import { knowsFact, questFactId } from "../knowledge.mjs";
import { maddened } from "../level-tiers.mjs";
import { entityActive } from "../pack-registry.mjs";
import { questFor } from "../talk-quest.mjs";
import { closedAny, heldOf, holdQuest, lostOf, sameQuest } from "../want.mjs";
import { people } from "./catalog.mjs";
import { offerId } from "./offers.mjs";

const from = (owner) => offerId("resident", owner);

function takenBy(s, owner, quest) {
  return Object.values(s.actors).some((a) =>
    heldOf(a).some((w) => w.from === from(owner) && sameQuest(w, quest)));
}

export function helpOffers(s, actor) {
  const a = s.actors[actor];
  if (!a || a.want || maddened(a) || humanAvatar(actor) || controlledByHuman(s, actor) ||
      awayAvatar(s, actor) || !entityActive(s, actor)) return [];
  const offers = [];
  for (const owner of Object.keys(s.actors).sort()) {
    const o = s.actors[owner], want = o?.want;
    if (owner === actor || !people[owner] || o.place !== a.place || !want ||
        !entityActive(s, owner) || (o.completedQuest && sameQuest(o.completedQuest.want, want)) || !(o.trust?.[actor] >= 1) ||
        want.kind !== "item" || !knowsFact(s, actor, questFactId(owner, want))) continue;
    const quest = questFor(s, owner, want, actor);
    if (quest?.kind !== "item" || quest.step?.verb !== "give" || quest.step.to !== owner) continue;
    const item = s.items[quest.target];
    if (!item || usedUp(s, quest.target) || !entityActive(s, quest.target) || item.holder === owner ||
        lostOf(s, quest) || closedAny(a, quest) || takenBy(s, owner, quest)) continue;
    offers.push({ owner, want: quest });
  }
  return offers;
}

export function takeUpHelp(s, action, witnesses, addLog) {
  const help = helpOffers(s, action.actor).find((o) => o.owner === action.target);
  if (!help || !holdQuest(s, action.actor, help.want, from(help.owner))) return;
  addLog(s, "World", action.text, {
    kind: "action", verb: "help", actorId: action.actor, targetId: action.target, witnesses,
  });
}
