// Dialogue context, and on request the drawn scene, for a committed shared
// play. Both read the saved world and never change it, so they live outside
// the shared rules bundle. See docs/design/pack-content-outside-the-engine.md.
import { humanAvatar, seatActors } from "./human-cast.mjs";
import { validateWorld } from "./world.mjs";
import {
  narrativeContext,
  ownFacts,
  residentKnowledge,
  residentScene,
} from "./narrative.mjs";
import { currentScene } from "./scene.mjs";

function ids(value, fallback = []) {
  const result = value === undefined ? fallback : value;
  if (
    !Array.isArray(result) ||
    result.length > 8 ||
    new Set(result).size !== result.length ||
    result.some((id) => !humanAvatar(id))
  )
    throw new Error("Choose valid human avatars.");
  return [...result];
}
function loadSceneWorld(request) {
  if (!request.world || typeof request.world !== "object")
    throw new Error("Load a saved world first.");
  const actor = request.actor || "vale";
  if (!humanAvatar(actor)) throw new Error("Choose a human avatar.");
  const world = structuredClone(request.world);
  const claimed = ids(request.claimed, world.controlledActors || ["vale"]);
  const present = ids(request.present, world.presentActors || claimed);
  if (present.some((id) => !claimed.includes(id)))
    throw new Error("A present avatar needs a claim.");
  world.playerActorId = actor;
  seatActors(world, claimed, present);
  try {
    return validateWorld(world);
  } catch (error) {
    if (error instanceof TypeError) return validateWorld(null);
    throw error;
  }
}

export function sharedScene(request) {
  const world = loadSceneWorld(request);
  if (Array.isArray(request.own)) {
    const ids = request.own.filter((id) => world.actors[id]);
    const each = (facts) =>
      Object.fromEntries(ids.map((id) => [id, facts(world, id)]));
    return {
      own: each(ownFacts),
      known: each(residentKnowledge),
      seen: each(residentScene),
    };
  }
  const revealed = Array.isArray(request.revealed) && new Set(request.revealed);
  const isCovered = revealed ? (id) => !revealed.has(id) : null;
  return {
    context: narrativeContext(world, request.action || null, isCovered),
    ...(request.scene ? { scene: currentScene(world) } : {}),
  };
}
export const sharedContext = (request) => sharedScene(request).context;
