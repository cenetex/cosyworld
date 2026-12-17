import { humanAvatarIds } from "../human-cast.mjs";
import { runHash } from "../run-hash.mjs";

export const DOOM_WANTS = 3;
export const houses = ["Moth", "Butterfly", "Bell", "Gong", "Scarf", "Shroud", "Lantern", "Flame"];
export function bearers(s) {
  const order = [...humanAvatarIds];
  for (let i = order.length - 1; i > 0; i--) {
    const j = (runHash(s, `${i}:constellations`) >>> 16) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
export function houseOf(s, id, order = bearers(s)) {
  const house = order.indexOf(id);
  return house < 0 ? runHash(s, `star:${id}`) % houses.length : house;
}

export function starReading(s, id, order) {
  const actor = s.actors[id], doom = actor.doom;
  const house = houseOf(s, id, order);
  const state = actor.fate?.state ?? (doom ? "doomed" : "living");
  const progress = actor.fate ? 1 : doom
    ? 1 - (doom.remaining ?? DOOM_WANTS) / DOOM_WANTS
    : ((actor.starSteps ?? 0) % 12) / 12;
  return { house, state, progress };
}
