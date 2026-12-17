import { runHash } from "../run-hash.mjs";

export const DOOM_WANTS = 3;
export const houses = ["Moth", "Bell", "Scarf", "Lamp"];
export const houseOf = (s, id) => runHash(s, `star:${id}`) % houses.length;

export function starReading(s, id) {
  const actor = s.actors[id], doom = actor.doom;
  const house = houseOf(s, id);
  const state = actor.fate?.state ?? (doom ? "doomed" : "living");
  const progress = actor.fate ? 1 : doom
    ? 1 - (doom.remaining ?? DOOM_WANTS) / DOOM_WANTS
    : ((actor.starSteps ?? 0) % 12) / 12;
  return { house, state, progress };
}
