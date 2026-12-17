import stories from "../tarot-stories.json" with { type: "json" };
import { packPeople } from "../pack-registry.mjs";
import { carried } from "./items.mjs";

const schoolmate = (id, owner) => id !== owner && packPeople[id]?.packId === packPeople[owner].packId;
const classmates = (s, traveler, owner) => s.actors[traveler].talked.filter(id => schoolmate(id, owner));

export function crossingFocus(s, traveler, number, step) {
  const { owner, roles } = stories[number];
  if (number === 0) return [owner, roles.lamp];
  if (number === 1) return step ? [owner, roles.room] : [owner, ...roles.materials];
  if (number === 2) return step ? [owner] : [roles.record, ...classmates(s, traveler, owner), ...roles.witnesses];
  if (number === 7) return step ? [...roles.listeners, "station"] : [owner, roles.signal];
  return step ? ["pond", "keeper"] : [owner, roles.token];
}

export function crossingStep(before, s, traveler, number, step, event) {
  const { owner, roles } = stories[number];
  const { verb, itemId, targetId, witnesses } = event;
  const here = s.actors[traveler].place, from = before.actors[traveler].place;
  const walked = from !== here && ["move", "accompany"].includes(verb);
  const contact = id => targetId === id && witnesses?.includes(id) &&
    ["talk", "accompany", "give", "eat"].includes(verb);
  const withOwner = contact(owner);
  if (number === 0) {
    if (!walked) return step;
    const pip = before.actors[owner], lamp = before.items[roles.lamp].holder;
    const entrusted = lamp === owner || lamp === pip.place || pip.fate;
    if (withOwner && lamp === owner) return 10;
    return entrusted && !carried(before, traveler).length && !carried(s, traveler).length ? 10 : step;
  }
  if (number === 1) {
    const material = roles.materials.includes(itemId) && before.items[itemId].holder === traveler;
    const classmate = schoolmate(targetId, owner) && contact(targetId);
    if (!step) return classmate || (material && ((verb === "give" && withOwner) ||
      (verb === "drop" && here === roles.room))) ? 1 : step;
    return withOwner || (walked && here === roles.room && roles.materials.some(id =>
      [owner, here].includes(s.items[id].holder))) ? 10 : step;
  }
  if (number === 2) {
    const source = roles.witnesses.some(contact) || (schoolmate(targetId, owner) && contact(targetId));
    if (!step) return source || (walked && here === roles.library &&
      [traveler, owner].includes(s.items[roles.record].holder)) ? 1 : step;
    return withOwner || (verb === "drop" && itemId === roles.record && here === roles.library) ? 10 : step;
  }
  if (number === 7) {
    if (!step) return withOwner || (verb === "radio" && itemId === roles.signal && s.items[itemId].radioOn) ? 1 : step;
    return roles.listeners.some(contact) || (walked && here === "station") ||
      (withOwner && walked && here === "pond") ? 10 : step;
  }
  if (!step) return withOwner || (walked && from === roles.home && s.items[roles.token].holder === owner) ? 1 : step;
  return (walked && here === "pond") || contact("keeper") || contact("moth") ? 10 : step;
}
