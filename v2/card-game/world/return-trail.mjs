import lighting from "../trail-light.json" with { type: "json" };
import { gatePost } from "../gate-presence.mjs";
import { places } from "./catalog.mjs";
import { unlitPath } from "./trail-light.mjs";

export const sheltered = (s, place) => place !== "pond" && place !== "attic" && !unlitPath(s, place);
export function advance(path, place) {
  const back = path.indexOf(place);
  if (back === -1) path.push(place);
  else path.length = back + 1;
  return path;
}

export function returnTrail(s, actor, here) {
  const traveler = s.actors[actor];
  const saved = traveler?.returnTrail;
  const position = saved?.indexOf(here) ?? -1;
  if (position > 0) return position === saved.length - 1 ? saved : saved.slice(0, position + 1);
  // Older saves preserve consecutive solo and accompanied arrivals in the log.
  const reverse = [here];
  for (let i = (s.log?.length ?? 0) - 1; i >= 0; --i) {
    const e = s.log[i];
    if (e.generated || e.fromLocationId === e.locationId || !e.fromLocationId) continue;
    const party = e.verb === "accompany" && e.accepted;
    if (e.actorId !== actor && !(party && e.targetId === actor)) continue;
    if (e.verb === "sent-home" || e.verb === "expedition") break;
    if (!party && e.verb !== "move" && e.verb !== "retreat") continue;
    if (e.locationId !== reverse.at(-1)) break;
    reverse.push(e.fromLocationId);
    if (sheltered(s, e.fromLocationId)) break;
  }
  const from = traveler?.cameFrom;
  if (reverse.length === 1 && traveler?.place === here && gatePost(here) &&
      from !== here && Object.hasOwn(places, from)) reverse.push(from);
  return reverse.reverse().reduce(advance, []);
}

export function approachTrail(s, actor, here, ways) {
  const trail = returnTrail(s, actor, here);
  const start = trail[0];
  if (sheltered(s, start)) return trail;
  const seen = new Map(trail.map(room => [room, null]));
  const lights = new Set();
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const room = queue[i];
    if (room !== start && s.standoffs?.some(fight => fight.location === room)) continue;
    for (const to of ways(room)) {
      if (seen.has(to) || to === "attic" || to === "pond") continue;
      seen.set(to, room);
      if (sheltered(s, to)) lights.add(to);
      else queue.push(to);
    }
  }
  const light = previousLight(s, actor, start, lights);
  const prefix = [];
  for (let room = light; room && room !== start; room = seen.get(room)) prefix.push(room);
  return [...prefix, ...trail];
}

function previousLight(s, actor, start, lights) {
  if (!lights.size) return null;
  for (let i = (s.log?.length ?? 0) - 1; i >= 0; --i) {
    const e = s.log[i], together = e.verb === "accompany" && e.accepted && e.targetId === actor;
    if (e.generated || (!together && e.actorId !== actor)) continue;
    if (lights.has(e.locationId)) return e.locationId;
    if (lights.has(e.fromLocationId)) return e.fromLocationId;
  }
  const visited = (s.actors[actor]?.visited ?? []).filter(place => lights.has(place));
  if (visited.length === 1) return visited[0];
  const home = lighting?.legacyReturns?.[start];
  if (lights.has(home)) return home;
  return lights.size === 1 ? lights.values().next().value : null;
}
