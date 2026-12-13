import { humanAvatar } from "../human-cast.mjs";
import lighting from "../trail-light.json" with { type: "json" };
import { restsAt } from "./home.mjs";

export const SANCTUARY_DEPTH = 3;
export const isWildSanctuary = (id) => Boolean(id && lighting?.sources?.[id]?.found === true);
export const sanctuaryFound = (s, id) => Boolean(s?.wilderness?.foundSanctuaries?.includes(id));
// Sleep rests this avatar here: a sanctuary, its own home, or a found shrine.
export const restPlace = (s, actor, id) => restsAt(actor, id) || sanctuaryFound(s, id);

export function findSanctuaries(s) {
  for (const id of Object.keys(s.actors ?? {}).sort()) {
    const here = s.actors[id].place;
    if (!s.wilderness || !humanAvatar(id) || !isWildSanctuary(here) || sanctuaryFound(s, here)) continue;
    s.wilderness.foundSanctuaries = [...(s.wilderness.foundSanctuaries ?? []), here].sort();
  }
}

export const validFoundSanctuaries = (list) =>
  list === undefined ||
  (Array.isArray(list) && list.every(isWildSanctuary) && new Set(list).size === list.length);

export function placeSanctuaries(rooms) {
  const lead = rooms.filter((id) => !isWildSanctuary(id)).slice(0, SANCTUARY_DEPTH - 1);
  return [...lead, ...rooms.filter((id) => !lead.includes(id))];
}
