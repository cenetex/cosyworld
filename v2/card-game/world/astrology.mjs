import { runHash } from "../run-hash.mjs";

export const DOOM_WANTS = 3;
export const houses = ["Moth", "Bat", "Bell", "Hush", "Scarf", "Shroud", "Lamp", "Eclipse"];
export const bearers = ["nell", "mara", "ash", "rue", "tavi", "ada", "vale", "orin"];
export function houseOf(s, id) {
  const house = bearers.indexOf(id);
  return house < 0 ? runHash(s, `star:${id}`) % houses.length : house;
}

export function starReading(s, id) {
  const actor = s.actors[id], doom = actor.doom;
  const house = houseOf(s, id);
  const state = actor.fate?.state ?? (doom ? "doomed" : "living");
  const progress = actor.fate ? 1 : doom
    ? 1 - (doom.remaining ?? DOOM_WANTS) / DOOM_WANTS
    : ((actor.starSteps ?? 0) % 12) / 12;
  return { house, state, progress };
}
