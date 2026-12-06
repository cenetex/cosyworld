import { usedUp } from "../item-use.mjs";
import { weavingRecipes, weavingWorkOpen } from "./weaving-registry.mjs";
import { entityActive, itemCopies, packThings } from "../pack-registry.mjs";
import { itemPlace, rootHolder } from "./items.mjs";

export const WEAVING_WANT = "quest:weaving";
const ODYSSEUS = "greek-odysseus";
const STRUNG_BOW = "greek-strung-bow";
const BOW = "greek-story-sophocles-philoctetes-object";
const BOWSTRING = "greek-bowstring";
let byMaker, actors;
function makerOutputs() {
  return byMaker ??= new Map(weavingRecipes().map((id) => [packThings[id].locked.by, id]));
}
export const weavingActors = () => actors ??= [...makerOutputs().keys(), ODYSSEUS];
export const weavingWant = (want) => want?.from === WEAVING_WANT;

const activeItem = (s, id) => Boolean(s.items[id] && entityActive(s, id));
const holds = (s, actor, item) =>
  itemCopies(item).some((id) => activeItem(s, id) && rootHolder(s, id) === actor);

function bowWork(s) {
  return s.actors[ODYSSEUS] && usedUp(s, STRUNG_BOW) &&
    holds(s, ODYSSEUS, BOW);
}

const goal = (s, kind, target) =>
  ({ kind, target, since: s.turn, refusals: 0, from: WEAVING_WANT });

export function weavingGoal(s, actor) {
  const output = makerOutputs().get(actor);
  if (output && weavingWorkOpen(s, output)) {
    const { tool, consumes } = packThings[output].locked;
    if (!activeItem(s, tool)) return null;
    const where = itemPlace(s, tool), previous = s.actors[actor].want;
    const here = s.actors[actor].place;
    const input = consumes.find((id) => !holds(s, actor, id));
    // Keep fetching the input after leaving the Loom. Once held, follow the
    // Loom's live custody again, including a move while the maker was away.
    if (input && (here === where || (weavingWant(previous) && previous.target === input)))
      return goal(s, "item", input);
    if (here === where) return null;
    const carrier = rootHolder(s, tool);
    return s.actors[carrier] ? goal(s, "person", carrier) : goal(s, "place", where);
  }
  if (actor !== ODYSSEUS || !bowWork(s)) return null;
  if (activeItem(s, BOWSTRING))
    return holds(s, actor, BOWSTRING) ? null : goal(s, "item", BOWSTRING);
  return weavingWorkOpen(s, BOWSTRING)
    ? goal(s, "person", packThings[BOWSTRING].locked.by)
    : null;
}

// Only a live order makes Odysseus offer a tool or material to the maker.
export function weavingDelivery(s, actor, target, item) {
  if (actor !== ODYSSEUS || target !== packThings[BOWSTRING].locked.by ||
      !bowWork(s) || !weavingWorkOpen(s, BOWSTRING)) return false;
  const { tool, consumes } = packThings[BOWSTRING].locked;
  return item === tool || consumes.some((input) => itemCopies(input).includes(item));
}

export function keepsWeavingInput(s, actor, id) {
  const output = makerOutputs().get(actor);
  if (!output || !weavingWorkOpen(s, output)) return false;
  const { tool, consumes } = packThings[output].locked;
  return tool === id || consumes.some((input) => itemCopies(input).includes(id));
}
