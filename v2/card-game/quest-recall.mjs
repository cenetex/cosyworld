import { currentActor, heldByHuman } from "./human-cast.mjs";

export const RECALL_LIMIT = 3;
const questFact = (world, id) => world.knowledge?.facts?.[id]?.source?.kind === "quest";
function learned(world, actor) {
  const known = world.knowledge?.known?.[actor] || {};
  return Object.keys(known)
    .filter((id) => questFact(world, id))
    .sort((a, b) =>
      known[a].learnedTurn - known[b].learnedTurn ||
      known[a].eventSeq - known[b].eventSeq ||
      a.localeCompare(b))
    .slice(-RECALL_LIMIT);
}
export const recalled = (world, actor) => world.actors[actor]?.recall ?? learned(world, actor);
export const recallsQuests = (world, actor) =>
  Object.hasOwn(world.actors, actor) && (actor === currentActor(world) || heldByHuman(world, actor));
export function recallQuest(world, actor, id) {
  if (!recallsQuests(world, actor) || !questFact(world, id)) return;
  world.actors[actor].recall = [...recalled(world, actor).filter((held) => held !== id), id].slice(-RECALL_LIMIT);
}
export const validRecall = (recall) =>
  recall === undefined ||
  (Array.isArray(recall) &&
    recall.length > 0 &&
    recall.length <= RECALL_LIMIT &&
    new Set(recall).size === recall.length &&
    recall.every((id) => typeof id === "string" && /^quest:[^\s]{1,200}$/u.test(id)));
