import { crossingFocus, crossingStep } from "./crossing-story.mjs";
import { demosAllowed, demosFocus, demosStep } from "./demos-story.mjs";
import { seaFocus, seaStep } from "./sea-story.mjs";
import { settleThebes, thebanAllowed, thebanFocus, thebanStep } from "./theban-story.mjs";
import { wildFocus, wildStep } from "./wild-story.mjs";
import { entityActive, packNames } from "../pack-registry.mjs";
import stories from "../tarot-stories.json" with { type: "json" };
import forest from "../forest.json" with { type: "json" };

export const tarotStories = stories ?? [];
export const keepsOriginalHome = new Set(tarotStories.filter(t => t.keepOriginalHome).map(t => t.owner));
export const stageCount = number => tarotStories[number]?.stages;

export function invitationAllowed(s, traveler, number) {
  return tarotStories[number]?.arc === "demos" ? demosAllowed(s, traveler) : thebanAllowed(s, number);
}

export { settleThebes as settleTarotStories };

const focus = {
  crossing: crossingFocus, sea: seaFocus, wild: wildFocus, demos: demosFocus,
  thebes: (s, traveler, number) => thebanFocus(s, number),
};
const name = id => packNames[id] ?? forest.places[id]?.name ?? forest.people[id]?.name ?? forest.things[id]?.name;

export function tarotInstruction(s, traveler, number, step = 0) {
  const story = tarotStories[number], actor = s.actors[traveler];
  if (!story || !actor || step >= story.stages) return "";
  const ids = focus[story.arc](s, traveler, number, step);
  const known = id => actor.talked.includes(id) || actor.visited.includes(id) ||
    (entityActive(s, id) && !s.usedUp.includes(id) && (s.actors[id]?.place === actor.place ||
      s.items[id]?.holder === actor.place || s.items[id]?.holder === traveler));
  const names = ids.filter(known).map(name).filter(Boolean);
  if (names.length) return [...new Set(names)].join(" · ");
  return name(known(story.owner) ? story.owner : actor.place);
}

const advance = {
  crossing: crossingStep, sea: seaStep, wild: wildStep,
  thebes: (before, s, traveler, number, step, event) => thebanStep(s, number, event),
  demos: (before, s, traveler, number, step, event) => demosStep(before, s, traveler, step, [event]),
};

export function playedAction(before, s, traveler, event) {
  if (event.kind !== "action" || event.actorId !== traveler || event.generated || event.sleep ||
    event.accepted === false || event.handover || event.reason || event.turn !== s.turn ||
    !(event.seq > before.eventSeq && event.seq <= s.eventSeq)) return false;
  if (["give", "ask", "trade", "accompany"].includes(event.verb) ||
    (event.verb === "eat" && event.targetId)) return event.accepted === true;
  return true;
}

export function tarotStep(before, s, traveler, number, step, fresh) {
  const story = tarotStories[number];
  if (!story || !Number.isInteger(step) || step < 0 || step >= story.stages) return step;
  const event = fresh.find(e => playedAction(before, s, traveler, e));
  return event ? advance[story.arc](before, s, traveler, number, step, event) : step;
}

export function tarotFocusOn(s, traveler, other, advancing = false) {
  return (s.actors[traveler]?.arcana?.spread ?? []).some((slot) => {
    const number = Number(String(slot?.card).split("-")[1]), story = tarotStories[number];
    const step = slot.story ?? 0, here = s.actors[traveler].place;
    const talk = { kind: "action", verb: "talk", actorId: traveler, targetId: other, locationId: here,
      witnesses: [traveler, other], turn: s.turn, seq: (s.eventSeq ?? 0) + 1 };
    return slot.face === "up" && story && step < story.stages &&
      ((!advancing && focus[story.arc](s, traveler, number, step).includes(other)) ||
        advance[story.arc](s, s, traveler, number, step, talk) > step);
  });
}
