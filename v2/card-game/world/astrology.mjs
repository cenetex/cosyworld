import { DAYLIGHT_TURNS } from "../level-tiers.mjs";
import { runHash } from "../run-hash.mjs";

const DAY = DAYLIGHT_TURNS * 2;
const firstDusk = (turn) => Math.ceil((turn - DAYLIGHT_TURNS) / DAY) * DAY + DAYLIGHT_TURNS;
const star = (s, id) => runHash(s, `star:${id}`);
const span = (seed) => 3 + (seed >>> 30);
const setting = (doom, days) => firstDusk(doom.turn) + days * DAY;

export const deathDusk = (s, id) => setting(s.actors[id].doom, span(star(s, id)));

export function starReading(s, id) {
  const actor = s.actors?.[id], doom = actor?.doom;
  const seed = star(s, id), house = seed % 4;
  const state = actor?.fate?.state ?? (doom ? "doomed" : "living");
  if (state !== "doomed")
    return { house, state, progress: state === "living" ? 0 : 1, pace: 0, nights: 0 };
  if (doom.remaining !== undefined)
    return { house, state, progress: 1 - doom.remaining / 3, pace: 0, nights: 0 };
  const days = span(seed);
  const left = Math.max(0, setting(doom, days) - s.turn);
  const progress = Math.max(0, 1 - left / (days * DAY));
  return { house, state, progress, pace: 1 / days, nights: Math.ceil(left / DAY) };
}
