import { legalActions, play } from "../../v2/card-game/world.mjs";
import { entityActive } from "../../v2/card-game/pack-registry.mjs";
import { transportPlace } from "../../v2/card-game/pack-transport.mjs";
import { greekTravelTargets } from "./greek-travel.mjs";
import { endStandoff } from "./standoff.mjs";
import { MAX_STAY } from "../../v2/card-game/world/dwell.mjs";

export const RETURN_TURNS = MAX_STAY + 96;

const waiting = (a) => a.kind === "wait" && !a.sleep && !a.guards;

export const beside = (s, id, me = "vale") =>
  s.actors[id]?.place === s.actors[me].place &&
  !s.actors[id].sleeping &&
  entityActive(s, id);

export function findPerson(world, id, me = "vale", limit = 96) {
  let s = world;
  for (let i = 0; i < limit && !beside(s, id, me); i++) {
    s = endStandoff(s);
    const here = s.actors[me].place, there = s.actors[id].place;
    const step = there === here ? null : greekTravelTargets(here, there, s)[0];
    const actions = legalActions(s);
    const action =
      (step && !transportPlace(step) &&
        actions.find((a) => a.kind === "move" && a.target === step && !a.item)) ||
      actions.find(waiting);
    if (!action) break;
    const result = play(s, action, s.revision);
    if (!result.ok) break;
    s = result.state;
  }
  return s;
}
