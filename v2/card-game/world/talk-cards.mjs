// Talk is a small card that sits on each person, for travelers and residents
// alike. It is open, covered or locked:
//   open     the first Talk with someone is free, and each time their trust
//            in you rises (a gift they needed, a shared meal, help) one more
//            Talk uncovers. Talking covers it again.
//   covered  earn it: raise their trust.
//   locked   the world has to change first; the face names the condition
//            (Asleep, Carry a lamp).
// A story never stalls on a covered card: news since your last Talk, a want
// to talk with them, or a request of theirs not yet heard keeps it open.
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
import { talkHasNews } from "./social.mjs";

const wantsToTalk = (s, actor, other) =>
  questsOf(s, actor).some((w) => w.kind === "person" && w.target === other && (!w.step || w.step.verb === "talk"));

function unheardRequest(s, actor, other) {
  const want = ownerWant(s, other);
  return Boolean(want && !s.actors[other]?.completedQuest &&
    !knowsFact(s, actor, questFactId(other, want)) && revealed(s, other, want, actor));
}

// A story beat (not a recap) waits on this Talk.
function storyBeat(s, actor, other) {
  if (!controlledByHuman(s, actor)) return false;
  const told = packTalkChoice(s, { kind: "talk", actor, target: other });
  return Boolean(told?.packId);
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
  const lock = talkLock(s, actor, other);
  if (lock) return { state: "locked", lock };
  if (!talkedDirectly(s, actor, other) || earnedTalk(s, actor, other))
    return { state: "open" };
  if (wantsToTalk(s, actor, other) || unheardRequest(s, actor, other) || storyBeat(s, actor, other) ||
      talkHasNews(s, actor, other))
    return { state: "open", story: true };
  return { state: "covered" };
}

export const talkOpen = (s, actor, other) => talkCard(s, actor, other).state === "open";
