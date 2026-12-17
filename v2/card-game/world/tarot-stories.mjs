import { demosAllowed, demosFocus, demosStep } from "./demos-story.mjs";
import { settleThebes, thebanAllowed, thebanFocus, thebanStep } from "./theban-story.mjs";
import { isNight } from "../level-tiers.mjs";
import { becameOf, entityActive, isFood, itemCopies, itemTypeMatches, packNames } from "../pack-registry.mjs";
import stories from "../tarot-stories.json" with { type: "json" };
import forest from "../forest.json" with { type: "json" };
import { carried, rootHolder } from "./items.mjs";

export const tarotStories = stories ?? [];
export const tarotEnding = number => stories[number].ending;
export const keepsOriginalHome = new Set(tarotStories.filter(t => t.keepOriginalHome).map(t => t.owner));

export const stageCount = number => stories[number]?.stages ?? stories[number]?.steps?.length;

export function invitationAllowed(s, traveler, number) {
  return stories[number]?.arc === "demos" ? demosAllowed(s, traveler) : thebanAllowed(s, number);
}

export { settleThebes as settleTarotStories };

const missing = (s, traveler, item) => itemCopies(item).every(id => {
  if (!s.items[id] || !entityActive(s, id) || s.usedUp.includes(id)) return true;
  const holder = rootHolder(s, id);
  return holder !== traveler && (s.actors[holder] || s.items[id].holder !== holder || !entityActive(s, holder));
});

function needsAlternate(s, traveler, rule) {
  if (!rule) return false;
  if (rule.gone) {
    const who = becameOf(s, rule.gone), a = s.actors[who];
    if (!a || a.fate || a.exile || !entityActive(s, who) || (rule.awayFrom && a.place !== rule.awayFrom)) return true;
  }
  return rule.missing?.every(item => missing(s, traveler, item)) ?? false;
}

export function tarotInstruction(s, traveler, number, step = 0) {
  const story = stories[number];
  if (story?.arc) {
    const ids = story.arc === "demos" ? demosFocus(s, traveler) : thebanFocus(s, number);
    const actor = s.actors[traveler];
    const known = id => actor.talked.includes(id) || actor.visited.includes(id) ||
      s.actors[id]?.place === actor.place || s.items[id]?.holder === actor.place || s.items[id]?.holder === traveler;
    const names = ids.filter(known).map(id => packNames[id]).filter(Boolean);
    if (names.length) return [...new Set(names)].join(" · ");
    return known(story.owner) ? packNames[story.owner] : packNames[actor.place] ?? forest.places[actor.place].name;
  }
  const current = stories[number]?.steps[step];
  if (!current) return "";
  if (needsAlternate(s, traveler, current.alternate)) return current.alternate.text;
  if (current.changed && becameOf(s, current.any[0].target) === current.changed.target) return current.changed.text;
  return current.text;
}

function matches(rule, before, s, traveler, event) {
  if (rule.flag) return !before.packs[rule.pack]?.flags?.[rule.flag] && s.packs[rule.pack]?.flags?.[rule.flag];
  const walk = rule.verb === "walk";
  if (walk ? !["move", "accompany"].includes(event.verb) : rule.verb !== event.verb) return false;
  if (rule.place && rule.place !== event.locationId) return false;
  if (rule.night && !isNight(before)) return false;
  if (rule.item && !itemTypeMatches(rule.item, event.itemId)) return false;
  if (rule.food && !(event.itemId && isFood(event.itemId))) return false;
  if (rule.verb === "give" && !event.accepted) return false;
  if (rule.target && !rule.leave && event.targetId !== becameOf(before, rule.target)) return false;
  if (walk || rule.from || rule.to) {
    const from = before.actors[traveler].place, here = s.actors[traveler].place;
    if (from === here || (rule.from && rule.from !== from) || (rule.to && rule.to !== here)) return false;
    if (rule.empty && (carried(before, traveler).length || carried(s, traveler).length)) return false;
    if (rule.leave && ![rule.target, before.actors[rule.target]?.place].includes(before.items[rule.leave]?.holder)) return false;
  }
  return true;
}

export function tarotStep(before, s, traveler, number, step, fresh) {
  if (!stories[number] || step < 0 || step >= stageCount(number)) return step;
  const story = stories[number];
  if (story.arc === "demos") return demosStep(before, s, traveler, step, fresh);
  const current = story.steps?.[step];
  for (const event of fresh) {
    if (event.kind !== "action" || event.actorId !== traveler || event.generated || event.sleep ||
      event.accepted === false || event.handover || event.reason) continue;
    if (story.arc === "thebes") return thebanStep(s, number, event);
    const done = rule => matches(rule, before, s, traveler, event);
    if (current.any.some(done) || (current.alternate?.any.some(done) && needsAlternate(before, traveler, current.alternate)))
      return step + 1 === story.steps.length ? 10 : step + 1;
  }
  return step;
}
