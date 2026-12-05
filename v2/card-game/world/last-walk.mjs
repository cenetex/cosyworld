import { dormant, packPeople } from "../pack-registry.mjs";
import { transportPlace } from "../pack-transport.mjs";
import { levelTier } from "../level-tiers.mjs";
import { seeded } from "./fates.mjs";
import { fateTraits } from "./forms.mjs";
import { doomable } from "./prophecy.mjs";

const standing = (s, id, place) => ({ ...s, actors: { ...s.actors, [id]: { ...s.actors[id], place } } });

export function farthestPlace(s, id, exits) {
  const from = packPeople[id]?.home ?? s.actors[id].place, depth = new Map([[from, 0]]), queue = [from];
  for (let i = 0; i < queue.length; i++)
    for (const next of exits(standing(s, id, queue[i]), queue[i], id))
      if (!depth.has(next) && !transportPlace(next)) {
        depth.set(next, depth.get(queue[i]) + 1);
        queue.push(next);
      }
  const far = Math.max(...depth.values());
  return seeded(s, `last-walk:${id}`, [...depth].filter(([, d]) => d === far).map(([place]) => place));
}

function foretell(s, id, level) {
  const place = s.actors[id].place, all = Object.keys(s.actors).filter((other) => doomable(s, other, id));
  const here = all.filter((other) => s.actors[other].place === place);
  const doomed = seeded(s, `last-walk:${id}:${place}`, here.length ? here : all);
  if (doomed) s.actors[doomed].doom = { by: id, turn: s.turn, tier: levelTier(level(s, doomed)).rank, want: true };
}

export function settleLastWalk(s, level, exits) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (a.fate || dormant(s, id) || !fateTraits(s, id).lastWalk) continue;
    if (!a.lastWalk) {
      a.lastWalk = { stops: [a.place] };
      a.exile = farthestPlace(s, id, exits);
    }
    if (!a.lastWalk.stops.includes(a.place)) {
      a.lastWalk.stops.push(a.place);
      if (a.place !== a.exile) foretell(s, id, level);
    }
    if (a.place !== a.exile) a.homeward = true;
    else {
      a.fate = { state: "shade", place: a.place, turn: s.turn };
      a.want = null;
      delete a.homeward;
    }
  }
}
