// A desire is a scene: a thing, perhaps a place and company, and the act that
// ends it. What the scene still lacks is read from the world each turn, in no
// order, so any route meets it. A thing counts when someone in the resident's
// company has it, not only when the resident holds it (world/drawn.mjs).
import { controlledByHuman } from "../human-cast.mjs";
import { conditionsMet, entityActive, itemCopies, packPeople } from "../pack-registry.mjs";
import { stagedWants } from "../want-talk.mjs";
import { matchesWantedItem, wantOf } from "../want.mjs";

// The whole desire. A resident whose authored stages are "hold it" and then
// "use it there with them" has one desire, so the second stage gives the
// scene as soon as holding the thing is all that stage still waits for.
export function sceneOf(s, id) {
  const want = wantOf(s, id);
  if (want?.kind !== "item" || want.step || want.lit !== undefined) return want;
  const packId = packPeople[id]?.packId;
  const last = packPeople[id]?.wants && stagedWants(s, id).find((entry) =>
    entry.want.kind === "item" && entry.want.target === want.target && entry.want.step?.verb === "eat" &&
    conditionsMet(s, packId, entry.when.filter((c) =>
      !(c.kind === "holding" && c.actor === id && itemCopies(want.target).includes(c.item)))));
  return last ? { ...want, step: last.want.step } : want;
}

// Everyone in a shared meal that completes a desire here: the one who wants
// it and the company it names.
function diners(s, id, item) {
  const scene = sceneOf(s, id), step = scene?.step, here = s.actors[id].place;
  if (step?.verb !== "eat" || (!step.with && !step.at) || scene.walk !== undefined ||
      controlledByHuman(s, id) || !entityActive(s, id) || !matchesWantedItem(scene, item) ||
      (step.at && step.at !== here)) return [];
  if (!step.with) return [id];
  return s.actors[step.with]?.place === here && entityActive(s, step.with) ? [id, step.with] : [];
}
// The people `companion` would complete a desire with over this food, or none.
export function tableOf(s, companion, item) {
  const here = s.actors[companion].place;
  for (const id of [companion, ...Object.keys(s.actors)]) {
    if (s.actors[id].place !== here) continue;
    const table = diners(s, id, item);
    if (table.includes(companion)) return table;
  }
  return [];
}
// An act that ends a desire whose thing stayed in someone else's hand: a meal
// shared with it, or a walk taken together by the light it wanted (a lamp
// goes out on reaching a bright place, so its light at setting out counts).
export function sceneMet(s, id, action) {
  const scene = sceneOf(s, id);
  if (scene?.kind !== "item" || !action) return false;
  if (action.kind === "eat") {
    const at = [action.actor, action.target, ...(action.sharedWith ?? [])], step = scene.step;
    return step?.verb === "eat" && scene.walk === undefined && action.accepted !== false && at.includes(id) &&
      matchesWantedItem(scene, action.item) && (!step.with || at.includes(step.with)) &&
      (!step.at || s.actors[id].place === step.at);
  }
  if (action.kind !== "accompany" || scene.lit !== true || scene.step || !action.led?.includes(id)) return false;
  const item = s.items[scene.target];
  return item.holder === action.actor && (Boolean(item.lit) || action.lit === scene.target) &&
    !Object.values(s.items).some((i) => i.holder === scene.target);
}
