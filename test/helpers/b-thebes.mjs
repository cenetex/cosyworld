import { legalActions, play } from "../../v2/card-game/world.mjs";
import { greekTravelTargets } from "./greek-travel.mjs";
import { beside, findPerson, RETURN_TURNS } from "./find-person.mjs";
import { endStandoff } from "./standoff.mjs";
import { worldLife } from "../../v2/card-game/resident-home.mjs";

export function playWhere(world, test, actor = "vale") {
  world = endStandoff(world);
  const action = legalActions(world, actor).find(test);
  if (!action)
    throw new Error(`No matching action at ${world.actors[actor].place}, turn ${world.turn}`);
  const result = play(world, action, world.revision, actor);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

export function waitBeside(world, id, actor = "vale", limit = RETURN_TURNS) {
  for (let n = 0; n < limit && !beside(world, id, actor); n++)
    world = playWhere(world, (a) => a.kind === "wait" && !a.sleep && !a.guards, actor);
  if (!beside(world, id, actor))
    throw new Error(`${id} never came to ${world.actors[actor].place}`);
  return world;
}

export function waitLiving(world, id, actor = "vale", limit = RETURN_TURNS) {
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
