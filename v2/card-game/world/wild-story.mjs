import roles from "../wild-story.json" with { type: "json" };
import stories from "../tarot-stories.json" with { type: "json" };
import { isNight } from "../level-tiers.mjs";
import { consumable, isFood, packIdOf } from "../pack-registry.mjs";
import { carried, carriesTravelLamp, rootHolder } from "./items.mjs";

const { keeper, station, pond, bell, light, oil, listener, host, guest, watcher, tree,
  trail, cottage, grove, charm, boatman, spirit, pipe, map, paddle, landing, bank } = roles;
const edible = id => consumable(id) === "food";
const people = [host, guest, watcher, tree];
const held = (s, item) => s.items[item] && rootHolder(s, item);
const walk = (before, s, traveler, e) => ["move", "accompany"].includes(e.verb) &&
  before.actors[traveler].place !== s.actors[traveler].place;
const meets = (e, id) => (e.targetId === id && (e.verb === "talk" ||
  (e.accepted && ["give", "eat", "accompany", "trade"].includes(e.verb)))) ||
  (e.verb === "eat" && e.sharedWithIds?.includes(id));
const escort = (s, e) => e.verb === "accompany" && e.accepted &&
  s.actors[e.targetId]?.place === s.actors[e.actorId].place;

function river(s, traveler) {
  return [
    [boatman, spirit, bank].includes(held(s, pipe)),
    held(s, map) === boatman,
    !s.usedUp.includes(paddle) && [traveler, landing, boatman].includes(held(s, paddle)),
  ];
}

function foreign(id) {
  const pack = packIdOf(id);
  return pack && pack !== "hub" && pack !== packIdOf(tree);
}

function foreignCard(actor) {
  return stories.some(({ owner }, n) => {
    return foreign(owner) && actor.arcana?.cards?.["arcanum-" + n];
  });
}

export function wildFocus(s, traveler, number, step) {
  switch (number) {
    case 9: return step ? [light, station] : [keeper, bell, oil];
    case 11: return step === 2 ? [watcher, trail] : [host, guest, watcher, tree, charm];
    case 12: return [guest, pond, light, bell];
    case 18: return [pipe, map, paddle, boatman, spirit];
    case 19: return [host, guest, cottage, ...carried(s, traveler).filter(isFood)];
    case 21: return [tree, listener, pond, grove];
    default: return [];
  }
}

export function wildStep(before, s, traveler, number, step, event) {
  if (event.verb === "wait") return step;
  const actor = s.actors[traveler], from = before.actors[traveler].place, here = actor.place;
  const moved = walk(before, s, traveler, event), together = moved && escort(s, event);
  const met = id => meets(event, id);
  const lamp = carriesTravelLamp(before, traveler);
  const night = isNight(before);
  switch (number) {
    case 9: {
      if (step && moved && from === station && event.verb === "move" && night && lamp) return 10;
      const refueled = s.items[light]?.fuel > before.items[light]?.fuel && held(s, light) === traveler;
      const returned = event.itemId === bell && [keeper, station].includes(held(s, bell));
      return met(keeper) || refueled || returned ? 1 : step;
    }
    case 11: {
      if (step === 2) {
        if (moved && night && [here, from].includes(trail) && (lamp || together)) return 10;
        if (together && people.includes(event.targetId) && [cottage, grove, trail].includes(here)) return 10;
        return step;
      }
      const local = [host, guest].some(met), guard = [watcher, tree].some(met);
      if (guard && (step || held(before, charm) === traveler)) return 2;
      return local ? 1 : step;
    }
    case 12:
      if (step && moved && here === pond && (together || lamp || held(before, bell) === traveler)) return 10;
      return here !== pond && (met(keeper) || met(guest) || together ||
        (event.itemId === bell && held(s, bell) === traveler)) ? 1 : step;
    case 18: {
      const prior = river(before, traveler), now = river(s, traveler);
      const progress = now.some((ready, i) => ready && !prior[i] && event.itemId === [pipe, map, paddle][i]);
      const meeting = met(boatman) || met(spirit);
      if (!progress && !meeting) return step;
      const count = now.filter(Boolean).length;
      return count >= 2 ? 10 : count ? 1 : step;
    }
    case 19: {
      const visitor = [guest, watcher].some(met) || (together && event.targetId !== host);
      const served = isFood(event.itemId) && !event.pressured &&
        (event.verb === "eat" || event.verb === "give" && event.accepted && event.witnesses?.includes(event.targetId)) &&
        [host, guest, watcher].some(met);
      const supper = edible(event.itemId) && (event.verb === "drop" && held(s, event.itemId) === cottage ||
        event.verb === "eat" && (event.accepted && event.targetId || event.sharedWithIds?.length));
      if (step && (served || here === cottage && (supper || together && visitor))) return 10;
      return visitor || met(host) && (supper || served) ? 1 : step;
    }
    case 21: {
      if (step && (met(tree) || together && here === grove && actor.trust?.[event.targetId] > 0)) return 10;
      const crossing = moved && (here === pond ||
        packIdOf(here) === packIdOf(tree) && packIdOf(from) !== packIdOf(tree));
      return met(listener) || crossing && (foreignCard(actor) || carried(before, traveler).some(foreign)) ? 1 : step;
    }
    default: return step;
  }
}
