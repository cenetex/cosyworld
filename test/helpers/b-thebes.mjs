import { legalActions, play } from "../../v2/card-game/world.mjs";
import { greekTravelTargets } from "./greek-travel.mjs";
import { beside, findPerson, RETURN_TURNS } from "./find-person.mjs";
import { endStandoff } from "./standoff.mjs";
import { DAY_TURNS, worldLife } from "../../v2/card-game/resident-home.mjs";
import { staying } from "../../v2/card-game/world/dwell.mjs";

export function playWhere(world, test, actor = "vale") {
  world = endStandoff(world);
  const action = legalActions(world, actor).find(test);
  if (!action)
    throw new Error(`No matching action at ${world.actors[actor].place}, turn ${world.turn}`);
  const result = play(world, action, world.revision, actor);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

export function waitBeside(world, id, actor = "vale", limit) {
  const firstDeadline = world.turn + (limit ?? RETURN_TURNS);
  let deadline = firstDeadline;
  while (world.turn < deadline && !beside(world, id, actor)) {
    world = playWhere(world, (a) => a.kind === "wait" && !a.sleep && !a.guards, actor);
    // A resident can arrive for a long visit late in the wait. Honor that
    // recorded stay once and allow two walking days to return.
    if (limit === undefined && world.turn === firstDeadline &&
        world.actors[id].place !== world.actors[actor].place && staying(world, id))
      deadline = world.actors[id].stay.until + 2 * DAY_TURNS;
  }
  if (!beside(world, id, actor))
    throw new Error(`${id} never came to ${world.actors[actor].place}`);
  return world;
}

export function waitLiving(world, id, actor = "vale", limit) {
  const was = worldLife.on;
  worldLife.on = true;
  try {
    return waitBeside(world, id, actor, limit);
  } finally {
    worldLife.on = was;
  }
}

export function walkWithTo(world, id, place) {
  world = findPerson(world, id);
  for (const destination of greekTravelTargets(world.actors.vale.place, place, world))
    world = playWhere(
      world,
      (a) => a.kind === "accompany" && a.target === id && a.destination === destination,
    );
  return world;
}

const PALACE = "greek-palace";
const talksCreon = (a) => a.kind === "talk" && a.target === "greek-creon";
export function askCreonWithIsmene(world, limit = RETURN_TURNS) {
  for (let n = 0; n < limit; n++) {
    const creonHome =
      world.actors["greek-creon"].place === PALACE &&
      !world.actors["greek-creon"].sleeping;
    if (world.actors.vale.place === PALACE && beside(world, "greek-ismene") && beside(world, "greek-creon"))
      return playWhere(world, talksCreon);
    if (world.actors["greek-creon"].place !== PALACE && !world.actors["greek-creon"].sleeping) {
      world = walkWithTo(world, "greek-creon", PALACE);
      continue;
    }
    const leading = legalActions(world).some(
      (a) => a.kind === "accompany" && a.target === "greek-ismene" && a.destination === PALACE,
    );
    world =
      !beside(world, "greek-ismene")
        ? findPerson(world, "greek-ismene", "vale", 1)
        : creonHome && leading
          ? playWhere(
              world,
              (a) => a.kind === "accompany" && a.target === "greek-ismene" && a.destination === PALACE,
            )
          : playWhere(world, (a) => a.kind === "wait" && !a.sleep && !a.guards);
  }
  throw new Error("Ismene and Creon never met at the palace");
}
