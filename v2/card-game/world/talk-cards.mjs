// There is no Talk card: a person shows a face-down card when they have
// something for you (a first meeting, a rise in their trust, a request you
// haven't heard, news to pass, a story beat, or a want to talk). Revealing
// it plays the exchange that Talk did. A request that needs trust shows locked until it's there.
// Locked faces name what has to change (Asleep, Carry a lamp).
import { controlledByHuman } from "../human-cast.mjs";
import { isNight } from "../level-tiers.mjs";
import { pathIsLit } from "./trail-light.mjs";
import { POLYNICES } from "./polynices-ritual.mjs";
import { LISTENER } from "./arcana-record.mjs";
import { knowsFact, questFactId } from "../knowledge.mjs";
import { packPlaces, packTalkChoice } from "../pack-registry.mjs";
import { hasTemperament } from "../pack-rules.mjs";
import { ownerWant } from "../quest-call.mjs";
import { residentAsleep } from "../resident-sleep.mjs";
import { questsOf } from "../want.mjs";
import { revealed } from "../want-talk.mjs";
import { earnedTalk, talkedDirectly } from "../conversation.mjs";
import { somethingToSay } from "./social.mjs";
import { firstLoafCue } from "./first-loaf.mjs";
import { talkContext } from "./aftermath.mjs";
import { tarotFocusOn } from "./tarot-stories.mjs";

const wantsToTalk = (s, actor, other) =>
  questsOf(s, actor).some((w) => w.kind === "person" && w.target === other && (!w.step || w.step.verb === "talk"));

export function unheardRequest(s, actor, other) {
  const want = ownerWant(s, other);
  return Boolean(want && !s.actors[other]?.completedQuest &&
    !knowsFact(s, actor, questFactId(other, want)) && revealed(s, other, want, actor));
}

// A story beat (not a recap) waits on this Talk.
function storyBeat(s, actor, other) {
  if (!controlledByHuman(s, actor)) return false;
  const told = packTalkChoice(s, { kind: "talk", actor, target: other });
  const loaf = firstLoafCue(s, actor);
  return Boolean(told?.packId) || (loaf?.step?.verb === "talk" && loaf.target === other) ||
    Boolean(talkContext(s, actor, other)) || tarotFocusOn(s, actor, other);
}

export function talkLock(s, actor, other) {
  // A resident with a temperament is greeted, or woken, by voice.
  if (residentAsleep(s, other) && !hasTemperament(other)) return "Asleep";
  const here = s.actors[actor]?.place;
  const shade = [actor, other].some((id) => s.actors[id]?.fate || id === POLYNICES || id === LISTENER);
  if (isNight(s) && !packPlaces[here] && controlledByHuman(s, actor) && !shade && !pathIsLit(s, here))
    return "Carry a lamp";
  return null;
}

export function talkCard(s, actor, other) {
  const card = !talkedDirectly(s, actor, other) || earnedTalk(s, actor, other) ||
    unheardRequest(s, actor, other) ||
    storyBeat(s, actor, other) || wantsToTalk(s, actor, other) || somethingToSay(s, actor, other);
  if (!card) return { state: "none" };
  const lock = talkLock(s, actor, other);
  return lock ? { state: "locked", lock } : { state: "open" };
}

export function lookLine(s, actor, other, name) {
  const { state, lock } = talkCard(s, actor, other);
  if (state === "locked") return lock === "Asleep" ? `${name} is asleep.` : `Carry a lamp to see ${name}.`;
  if (state === "open") return `${name} has a card for you.`;
  const want = ownerWant(s, other);
  if (want && revealed(s, other, want) && !revealed(s, other, want, actor)) return `${name} doesn't trust you enough yet.`;
  return `Nothing new from ${name}.`;
}

export const talkOpen = (s, actor, other) => talkCard(s, actor, other).state === "open";
