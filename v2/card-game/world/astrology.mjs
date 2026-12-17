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

export function soulBearer(s, id) {
  if (humanAvatarIds.includes(id)) return id;
  const actor = s.actors?.[id];
  if (actor?.fate?.soulBearer) return actor.fate.soulBearer;
  const trust = (traveler) => actor?.trust?.[traveler] ?? 0;
  const highest = Math.max(...humanAvatarIds.map(trust));
  const tied = humanAvatarIds.filter((traveler) => trust(traveler) === highest);
  return tied[(runHash(s, `soul:${id}`) >>> 8) % tied.length];
}

export function bindSoul(s, id) {
  const fate = s.actors[id].fate;
  if (fate && fate.soulBearer === undefined && !humanAvatarIds.includes(id))
    fate.soulBearer = soulBearer(s, id);
}

export function houseOf(s, id, order = bearers(s)) {
  const house = order.indexOf(s.actors?.[id]?.fate ? soulBearer(s, id) : id);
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
