import { unlitPath } from "./trail-light.mjs";

// Keep the route even during the day: sunset can catch a traveler already on the road.
export const sheltered = (s, place) => place !== "pond" && place !== "attic" && !unlitPath(s, place);
export function advance(path, place) {
  const back = path.indexOf(place);
  if (back === -1) path.push(place);
  else path.length = back + 1;
  return path;
}

export function returnTrail(s, actor, here) {
  const saved = s.actors[actor]?.returnTrail;
  if (saved?.at(-1) === here) return saved;
  const anchorStep = saved?.indexOf(here) ?? -1;
  if (anchorStep >= 0) return saved.slice(0, anchorStep + 1);
  // Old saves have action receipts but no persistent trail. Only join consecutive
  // confirmed arrivals for this traveler, including accepted trips with a companion.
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
  return reverse.reverse().reduce(advance, []);
}

// Saves from before per-traveler trails can end partway through the road. Fill
// only the missing approach. Once walked, this exact route survives log pruning.
export function approachTrail(s, actor, here, ways) {
  const trail = returnTrail(s, actor, here);
  const start = trail[0];
  if (sheltered(s, start)) return trail;
  const seen = new Map(trail.map(room => [room, null]));
  const visited = s.actors[actor]?.visited ?? [];
  let frontier = [start];
  while (frontier.length) {
    const lights = frontier.filter(room => sheltered(s, room));
    const light = lights.find(room => visited.includes(room)) ?? lights[0];
    if (light) {
      const prefix = [];
      for (let room = light; room !== start; room = seen.get(room)) prefix.push(room);
      return [...prefix, ...trail];
    }
    const next = [];
    for (const room of frontier) {
      if (room !== start && s.standoffs?.some(fight => fight.location === room)) continue;
      for (const to of ways(room)) {
        if (seen.has(to) || to === "attic" || to === "pond") continue;
        seen.set(to, room);
        next.push(to);
      }
    }
    frontier = next;
  }
  return trail;
}
