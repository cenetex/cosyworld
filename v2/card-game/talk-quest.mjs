// Talk turns item wants into gifts and ordinary place wants into escorts.
// Explicit steps keep their conditions. Completed calls keep their receipt.
import { currentActor } from "./human-cast.mjs";
import { nextStop } from "./world/shared-walk.mjs";
import { closedBy, heldOf, releaseQuest, sameQuest } from "./want.mjs";
import { revealed } from "./want-talk.mjs";
import { askOffer, pruneOffers } from "./offer-chance.mjs";
import { staysByRole } from "./resident-guard.mjs";
import { recallQuest } from "./quest-recall.mjs";
import { shareWant } from "./world/card-exchange.mjs";
import { knowsFact, questFactId } from "./knowledge.mjs";
import { ownerWant } from "./quest-call.mjs";
import { rootHolder } from "./world/items.mjs";

// A resident who cannot leave its place (the Oak, Badger, a guard at his
// post) is never asked to be escorted: its quest is to bring the other
// person to it.
const fixedResident = (s, id) => staysByRole(s, id);

// The avatar a quest serves, when Talk gave it: null for any other quest.
export function talkQuestFrom(w) {
  if (!w?.step || w.quest || w.story) return null;
  if (w.kind === "item" && w.step.verb === "give") return w.step.to;
  if (w.kind === "person" && w.step.verb === "bring") return w.target;
  return null;
}
// The quest that meets this want of theirs, or null for a want Talk gives
// no quest for.
export function questFor(s, them, want, actor = currentActor(s)) {
  if (!want || (want.walk !== undefined && (nextStop(them, want) || want.step.with !== actor))) return null;
  const base = { since: s.turn, refusals: 0 };
  if (want.kind === "item" && want.step?.verb === "eat") {
    const { at, with: companion } = want.step;
    if (companion === actor || (!companion && at))
      return {
        kind: "item", target: want.target, ...base,
        step: { verb: "eat", ...(at ? { at } : {}), ...(companion ? { with: them } : {}) },
      };
    if (companion && rootHolder(s, want.target) === them) return null;
  }
  if (want.kind === "item" && want.step?.verb === "give") {
    if (rootHolder(s, want.target) === them)
      return fixedResident(s, them)
        ? { kind: "item", target: want.target, ...base, step: { verb: "give", to: want.step.to } }
        : { kind: "person", target: them, ...base, step: { verb: "bring", to: want.step.to } };
    return { kind: "item", target: want.target, ...base, step: { verb: "give", to: them } };
  }
  if (want.kind === "item" && want.step?.verb === "bring" && want.step.at) {
    if (rootHolder(s, want.target) === them)
      return fixedResident(s, them)
        ? null
        : { kind: "person", target: them, ...base, step: { verb: "bring", at: want.step.at } };
    return { kind: "item", target: want.target, ...base, step: { verb: "give", to: them } };
  }
  if (want.kind === "item")
    return {
      kind: "item",
      target: want.target,
      ...base,
      ...(want.lit === undefined ? {} : { lit: want.lit }),
      step: { verb: "give", to: them },
    };
  if (["lay", "call"].includes(want.step?.verb))
    return { ...base, kind: "place", target: want.target, step: want.step };
  // One who cannot travel is not escorted: a place it wants is no quest, and
  // the person it wants is brought to it ("bring Pip to the Oak").
  const fixed = fixedResident(s, them);
  if (want.kind === "place")
    return fixed
      ? null
      : {
          kind: "person",
          target: them,
          ...base,
          step: { verb: "bring", at: want.target },
        };
  if (want.kind === "person")
    return fixed
      ? {
          kind: "person",
          target: want.target,
          ...base,
          step: { verb: "bring", to: them },
        }
      : {
          kind: "person",
          target: them,
          ...base,
          step: { verb: "bring", to: want.target },
        };
  return null;
}

export function servesRequest(s, actor, source, want) {
  const card = questFor(s, source, s.actors[source]?.want, actor);
  return Boolean(card && sameQuest(card, want));
}

export function askerOf(s, w, actor = currentActor(s)) {
  if (!w?.step || w.quest || w.story) return null;
  const source = w.from?.startsWith("quest:from:") && w.from.slice("quest:from:".length);
  if (source) return servesRequest(s, actor, source, w) ? source : null;
  const them = talkQuestFrom(w);
  if (them && servesRequest(s, actor, them, w)) return them;
  if (w.kind === "person" && w.step.to && servesRequest(s, actor, w.step.to, w)) return w.step.to;
  return null;
}
// A player's Talk with `them`: the want of theirs that Talk reveals is
// learned as their quest fact. The quest it would be is `questFor`.
export function talkQuest(s, actor, them, api, event) {
  const want = ownerWant(s, them);
  if (!api.player(actor) || them === actor || !want) return null;
  const quest = revealed(s, them, want, actor) && questFor(s, them, want, actor);
  if (!quest) return null;
  if (!event || !shareWant(s, event, them, actor, want)) return null;
  recallQuest(s, actor, questFactId(them, want));
  if (s.actors[them].want) askOffer(s, actor, them);
  return quest;
}
// Whether the player knows this avatar's quest, from them or second-hand.
export function toldWant(s, actor, them) {
  const want = ownerWant(s, them);
  return Boolean(want && (knowsFact(s, actor, questFactId(them, want)) ||
    (s.actors[them].completedQuest && closedBy(s.actors[actor], `quest:from:${them}`, want))));
}

// A Talk quest whose want they no longer hold, met by someone else or set
// aside, leaves the player. Nothing is refused and nothing is drawn.
export function pruneTalkQuests(s, api) {
  pruneOffers(s);
  for (const id of Object.keys(s.actors)) {
    if (!api.player(id)) continue;
    for (const w of heldOf(s.actors[id])) {
      if (w.from && !w.from.startsWith("quest:from:")) continue;
      if (!talkQuestFrom(w) && !(w.step && !w.quest && !w.story && w.kind === "person" && w.step.to))
        continue;
      if (!askerOf(s, w, id)) releaseQuest(s.actors[id], w);
    }
  }
}
