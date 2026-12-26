import sea from "../sea-story.json" with { type: "json" };
import { entityActive, isFood, itemCopies, itemTypeMatches, transports } from "../pack-registry.mjs";
import { rootHolder } from "./items.mjs";

const state = s => s.packs?.[sea.pack];
const at = (s, item, where) => itemCopies(item).some(id => s.items[id] &&
  !s.usedUp.includes(id) && entityActive(s, id) && rootHolder(s, id) === where);
const foodAt = (s, where) => Object.keys(s.items).find(id =>
  s.items[id].holder === where && isFood(id) && !s.usedUp.includes(id) && entityActive(s, id));

export function harborAdvice(s, actor) {
  if (actor !== transports[sea.ship]?.shipmaster || s.actors[actor].place !== sea.harbor ||
      !state(s)?.flags?.[sea.ajaxOpen]) return [];
  return ["For Pagasae, take the inland road toward Thebes on foot. The Scylla sails from Pagasae to Lemnos. No ship sails from this harbor to Pagasae."];
}

export function seaFocus(s, traveler, number, step) {
  const held = item => at(s, item, traveler);
  const flags = state(s)?.flags ?? {};
  const choices = state(s)?.choices ?? {};
  const house = sea.households[number];
  if (house) {
    const answer = choices[house.outcome];
    if (answer) return [answer === "first" ? house.second : house.first, house.place];
    if (at(s, sea.linen, house.place)) return [sea.linen, house.place];
    return [house.first, held(sea.linen) ? sea.linen : house.second];
  }
  if (number === 3) return [sea.baker, [sea.oil, sea.water, sea.bread].find(held) ?? sea.courtyard];
  if (number === 4) return step ? [sea.guard, sea.gate] : [sea.guard, held(sea.writ) ? sea.writ : sea.wine];
  if (number === 6) return [sea.mourner, !flags[sea.shieldDelivered] && held(sea.shield) ? sea.shield : sea.grave];
  if (number === 10) {
    const passage = choices[sea.response] === "passage" || held(sea.provisions);
    return passage ? [sea.spouse, sea.provisions] : [sea.shelter, held(sea.bough) ? sea.bough : sea.linen];
  }
  return [sea.attendant, foodAt(s, sea.temple) ?? foodAt(s, traveler) ?? sea.temple];
}

function earlierOffering(before, s, { first, place }, actor) {
  const accepted = before.log.findLast(e => e.kind === "action" && !e.generated && e.actorId === actor &&
    e.verb === "accept" && e.targetId === first);
  if (!accepted) return false;
  const delivered = (type, holder) => itemCopies(type).some(id => {
    if (before.items[id]?.holder !== holder || s.items[id]?.holder !== holder ||
        s.usedUp.includes(id) || !entityActive(s, id)) return false;
    const e = before.log.findLast(entry => entry.kind === "action" && (entry.itemId === id || entry.receiveId === id));
    if (!e || e.seq >= accepted.seq || e.actorId !== actor || e.itemId !== id || e.generated || e.sleep ||
        e.handover || e.pressured || e.reason || e.accepted === false || e.targetId !== holder ||
        !e.items?.some(item => item.id === id && item.holder === holder)) return false;
    return holder === first
      ? e.verb === "give" && e.accepted === true && e.witnesses?.includes(first)
      : e.verb === "drop" && e.locationId === place;
  });
  return delivered(sea.water, first) || delivered(sea.linen, place) || delivered("cloth", place);
}

function householdStep(before, s, house, step, action) {
  const { place, first, second, outcome } = house;
  const answer = state(s).choices[outcome];
  const other = answer === "first" ? second : first;
  const offering = at(s, sea.linen, place) || at(s, "cloth", place);
  if (answer && action.talk(other)) return 10;
  if (!step && action.talk(second) && action.witnessed(first) && earlierOffering(before, s, house, action.actor)) return 10;
  if (action.left(place, sea.linen) || action.left(place, "cloth") ||
      action.gave(first, sea.water) || action.shared(first) ||
      (answer && (action.gave(first, sea.linen) || action.gave(second, sea.linen)))) return 1;
  if (step && action.wait(place) && offering) return 10;
  if (step && (action.talk(first) || action.talk(second)) && (offering || at(s, sea.water, first))) return 10;
  if (step && action.talk(first) && action.witnessed(first, second)) return 10;
  if (action.talk(second) && action.witnessed(first, second) &&
      !itemCopies(sea.linen).some(id => before.items[id] && !before.usedUp.includes(id) &&
        (before.items[id].holder === action.actor || !before.actors[before.items[id].holder]))) return 1;
  return step;
}

export function seaStep(before, s, traveler, number, step, event) {
  if (!state(s) || event.actorId !== traveler || event.accepted === false) return step;
  const { verb, itemId, targetId, locationId } = event;
  const witnessed = (...ids) => ids.every(id => event.witnesses?.includes(id));
  const item = type => itemId && itemTypeMatches(type, itemId) &&
    before.items[itemId]?.holder === traveler;
  const left = (place, type) => verb === "drop" && locationId === place && item(type) && at(s, type, place);
  const gave = (who, type) => verb === "give" && event.accepted && item(type) && targetId === who && witnessed(who);
  const talk = who => verb === "talk" && targetId === who && witnessed(who);
  const wait = place => verb === "wait" && locationId === place;
  const shared = who => verb === "eat" && witnessed(who) &&
    ((event.accepted && targetId === who) || event.sharedWithIds?.includes(who));
  const house = sea.households[number];
  if (house) return householdStep(before, s, house, step, { actor: traveler, left, gave, wait, shared, talk, witnessed });
  if (number === 3) {
    return left(sea.courtyard, sea.oil) || gave(sea.baker, sea.oil) ||
      gave(sea.baker, sea.water) || (shared(sea.baker) && item(sea.bread)) ? 10 : step;
  }
  if (number === 4) {
    const passed = ["move", "accompany"].includes(verb) &&
      before.actors[traveler].place === sea.gate && s.actors[traveler].place === sea.field;
    const granted = at(before, sea.writ, sea.guard) || at(before, sea.wine, sea.guard) ||
      before.gateOpen?.[sea.gate]?.includes(traveler);
    if (passed && (step || granted || before.thebanWitnesses?.watch)) return 10;
    if (step && wait(sea.gate)) return 10;
    return gave(sea.guard, sea.wine) || gave(sea.guard, sea.writ) || (granted && talk(sea.guard)) ? 1 : step;
  }
  if (number === 6) {
    const flags = state(s).flags;
    if (flags[sea.buried] && (talk(sea.mourner) || (step && wait(sea.grave)))) return 10;
    if (verb === "drop" && locationId === sea.grave &&
        ["fareBy", "waterBy", "breadBy"].some(key => s.ajaxGrave?.[key] === traveler && !before.ajaxGrave?.[key])) return 10;
    if (step && wait(sea.grave) && at(s, sea.linen, sea.grave)) return 10;
    if (flags[sea.shieldDelivered] && talk(sea.mourner)) return 10;
    return left(sea.grave, sea.linen) || (verb === "bury" && flags[sea.buried]) ||
      gave(sea.mourner, sea.shield) ? 1 : step;
  }
  if (number === 10) {
    const request = before.actors[sea.shelter]?.want;
    if (request?.kind === "place" && request.step?.verb === "lay" &&
        request.step.items?.length === 1 && left(request.target, request.step.items[0])) return 10;
    if (request?.kind === "person" && request.step?.verb === "talk" && verb === "accompany" && event.accepted) {
      const pair = [sea.shelter, request.target];
      const destination = event.destinationId;
      if (pair.includes(targetId) && witnessed(targetId) && before.actors[targetId].place !== destination &&
          before.actors[pair.find(id => id !== targetId)]?.place === destination &&
          pair.every(id => s.actors[id]?.place === destination)) return 10;
    }
    const answer = state(s).choices[sea.response];
    if (answer === "passage" && (gave(sea.spouse, sea.provisions) || talk(sea.spouse))) return 10;
    if (answer === "shelter" && (gave(sea.shelter, sea.linen) || talk(sea.shelter))) return 10;
    return left(sea.tomb, sea.linen) || left(sea.beach, sea.bough) ? 10 : step;
  }
  if (locationId === sea.temple && shared(sea.attendant)) return 10;
  if (step && ((wait(sea.temple) && foodAt(s, sea.temple)) ||
      (talk(sea.attendant) && (foodAt(s, sea.attendant) || foodAt(s, sea.temple))))) return 10;
  return itemId && isFood(itemId) && (left(sea.temple, itemId) || gave(sea.attendant, itemId)) ? 1 : step;
}
