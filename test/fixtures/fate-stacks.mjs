import { fateAvatars } from "../../v2/card-game/human-cast.mjs";
import { fateKeeper, handOver } from "../../v2/card-game/world/fate-cards.mjs";
import { levelOf } from "../../v2/card-game/want.mjs";

export const fateAvatarFor = (fate) => fateAvatars.find((a) => a.fate === fate).id;
export const queueOf = (s) => (s.actors[fateKeeper(s)].fateQueue ??= []);
const stacks = (s) => [...fateAvatars.map((a) => s.actors[a.id]?.fateStack ?? []), queueOf(s)];
export const laid = (s, fate) => stacks(s).flat().filter((card) => card.fate === fate);
export const cardsFor = (s, id) => stacks(s).flat().filter((card) => card.for === id);
export const curseOf = (s, id) => cardsFor(s, id)[0];
export const cursed = (s) => [...new Set(stacks(s).flat().map((card) => card.for))].sort();

export function setFate(s, id, fate) {
  const card = curseOf(s, id);
  for (const stack of stacks(s)) stack.splice(0, stack.length, ...stack.filter((one) => one !== card));
  queueOf(s).push({ ...card, fate });
}

export function deliver(s, id) {
  for (const card of cardsFor(s, id)) {
    handOver(s, card, levelOf);
    for (const stack of stacks(s)) stack.splice(0, stack.length, ...stack.filter((one) => one !== card));
  }
  return s;
}
