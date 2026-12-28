// First meetings and trust gains may start dialogue without putting a blank card in the hand.
import { controlledByHuman } from "../human-cast.mjs";
import { isNight } from "../level-tiers.mjs";
import { pathIsLit } from "./trail-light.mjs";
import { POLYNICES } from "./polynices-ritual.mjs";
import { LISTENER } from "./arcana-record.mjs";
import { knowsFact, questFactId } from "../knowledge.mjs";
import { packPlaces, packTalkChoice } from "../pack-registry.mjs";
import { ownerWant } from "../quest-call.mjs";
import { questsOf } from "../want.mjs";
import { tarotOffer } from "./holder-tarot.mjs";
import { questFor } from "../talk-quest.mjs";
import { revealed } from "../want-talk.mjs";
import { earnedTalk, talkedDirectly } from "../conversation.mjs";
import { heardLine, somethingToSay } from "./social.mjs";
import { firstLoafCue } from "./first-loaf.mjs";
import { talkContext } from "./aftermath.mjs";
import { tarotFocusOn } from "./tarot-stories.mjs";

const wantsToTalk = (s, actor, other) =>
  questsOf(s, actor).some((w) => w.kind === "person" && w.target === other && (!w.step || w.step.verb === "talk"));

export function unheardRequest(s, actor, other) {
  const want = ownerWant(s, other);
  return Boolean(want && !s.actors[other]?.completedQuest &&
    !knowsFact(s, actor, questFactId(other, want)) && revealed(s, other, want, actor) &&
    (!controlledByHuman(s, actor) || questFor(s, other, want, actor)));
}

// A story beat (not a recap) waits on this Talk.
function storyBeat(s, actor, other, stackOnly) {
  if (!controlledByHuman(s, actor)) return false;
  const told = packTalkChoice(s, { kind: "talk", actor, target: other });
  const context = talkContext(s, actor, other);
  const loaf = firstLoafCue(s, actor);
  return Boolean(told?.packId && !(stackOnly && heardLine(s, actor, other, told))) || (loaf?.step?.verb === "talk" && loaf.target === other) ||
    Boolean(context && !(stackOnly && context.heard)) || tarotFocusOn(s, actor, other, stackOnly) || Boolean(tarotOffer(s, actor, other, true));
}

export function talkLock(s, actor, other) {
  if (s.actors[other]?.sleeping) return "Asleep";
  const here = s.actors[actor]?.place;
  const shade = [actor, other].some((id) => s.actors[id]?.fate || id === POLYNICES || id === LISTENER);
  if (isNight(s) && !packPlaces[here] && controlledByHuman(s, actor) && !shade && !pathIsLit(s, here))
    return "Carry a lamp";
  return null;
}

export function talkCard(s, actor, other, stackOnly = false) {
  const card = (!stackOnly && (!talkedDirectly(s, actor, other) || earnedTalk(s, actor, other))) ||
    unheardRequest(s, actor, other) ||
    storyBeat(s, actor, other, stackOnly) || wantsToTalk(s, actor, other) || somethingToSay(s, actor, other, stackOnly);
  if (!card) return { state: "none" };
  const lock = talkLock(s, actor, other);
  return lock ? { state: "locked", lock } : { state: "open" };
}

export function lookLine(s, actor, other, name) {
  const { state, lock } = talkCard(s, actor, other, true);
  if (state === "locked") return lock === "Asleep" ? `${name} is asleep.` : `Carry a lamp to see ${name}.`;
  if (state === "open") return `${name} has a card for you.`;
  const want = ownerWant(s, other);
  if (want && revealed(s, other, want) && !revealed(s, other, want, actor)) return `${name} doesn't trust you enough yet.`;
  return `Nothing new from ${name}.`;
}

export const talkOpen = (s, actor, other) => talkCard(s, actor, other).state === "open";
