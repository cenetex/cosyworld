import { exits, legalActions, play } from "../../v2/card-game/world.mjs";
import { transportPlace } from "../../v2/card-game/pack-transport.mjs";
import { beside } from "./find-person.mjs";
import { endStandoff } from "./standoff.mjs";

const waiting = (a) => a.kind === "wait" && !a.sleep && !a.guards;

export function stepToward(s, to, me = "vale") {
  const from = s.actors[me].place;
  if (from === to) return null;
  const came = new Map([[from, null]]);
  const queue = [from];
  for (let i = 0; i < queue.length && !came.has(to); i++)
    for (const next of exits(s, queue[i], me))
      if (!came.has(next) && !transportPlace(next)) {
        came.set(next, queue[i]);
        queue.push(next);
      }
  if (!came.has(to)) return null;
  let step = to;
  while (came.get(step) !== from) step = came.get(step);
  return step;
}

function advance(s, target, me) {
  const step = target ? stepToward(s, target, me) : null;
  const actions = legalActions(s, me);
  const action =
    (step &&
      actions.find((a) => a.kind === "move" && a.target === step && !a.item)) ||
    actions.find(waiting);
  if (!action) return null;
  const result = play(s, action, s.revision, me);
  return result.ok ? result.state : null;
}

export function seek(world, id, me = "vale", limit = 96) {
  let s = world;
  for (let i = 0; i < limit && !beside(s, id, me); i++) {
    s = endStandoff(s);
    const next = advance(s, s.actors[id].place, me);
    if (!next) break;
    s = next;
  }
  return s;
}

export function waitFor(world, done, me = "vale", limit = 96) {
  let s = world;
  for (let i = 0; i < limit && !done(s); i++) {
    const next = advance(s, null, me);
    if (!next) break;
    s = next;
  }
  return s;
}

export function goTo(world, place, me = "vale", limit = 96) {
  let s = world;
  for (let i = 0; i < limit && s.actors[me].place !== place; i++) {
    const next = advance(endStandoff(s), place, me);
    if (!next) break;
    s = next;
  }
  return s;
}
