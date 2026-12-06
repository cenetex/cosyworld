import { controlledByHuman, roomHumanCount } from "../human-cast.mjs";
import { gone, usedUp } from "../item-use.mjs";
import { weavingRecipes, weavingWorkOpen } from "./weaving-registry.mjs";
import { entityActive, itemCopies, packThings } from "../pack-registry.mjs";
import { itemPlace, rootHolder } from "./items.mjs";

// Saved provenance uses the shared importer's existing quest and craft tokens.
export const WEAVING_WANT = "quest:craft";
const ODYSSEUS = "greek-odysseus";
const STRUNG_BOW = "greek-strung-bow";
const BOW = "greek-story-sophocles-philoctetes-object";
const BOWSTRING = "greek-bowstring";
let byMaker, bySupply, actors;
function makerOutputs() {
  return byMaker ??= new Map(weavingRecipes().map((id) => [packThings[id].locked.by, id]));
}
export const weavingActors = () => actors ??= [...makerOutputs().keys(), ODYSSEUS];

function possibleWeaves(item) {
  if (!bySupply) {
    bySupply = new Map();
    for (const id of weavingRecipes())
      for (const expected of packThings[id].locked.consumes)
        for (const supply of itemCopies(expected))
          bySupply.set(supply, [...(bySupply.get(supply) ?? []), id]);
  }
  return bySupply.get(item);
}

// Keep the player's choice when a loose input could go to more than one maker.
// Fresh regrowth beside an observed working Loom also waits for their play.
export function leavesObservedWeavingSupply(s, actor, item) {
  const recipes = possibleWeaves(item);
  if (!recipes || controlledByHuman(s, actor)) return false;
  const here = s.actors[actor].place, stock = s.items[item];
  if (rootHolder(s, item) !== here || !roomHumanCount(s, here)) return false;
  const fresh = !stock.history.length && packThings[item].returnsTo?.includes(stock.holder);
  let waiting = 0;
  for (const output of recipes) {
    const { by, tool } = packThings[output].locked;
    if (s.actors[by]?.place === here && activeItem(s, tool) && itemPlace(s, tool) === here &&
      weavingWorkOpen(s, output) && (++waiting === 2 || fresh)) return true;
  }
  return false;
}
export const weavingWant = (want) => want?.from === WEAVING_WANT;

const activeItem = (s, id) => Boolean(s.items[id] && entityActive(s, id));
const holds = (s, actor, item) =>
  itemCopies(item).some((id) => activeItem(s, id) && rootHolder(s, id) === actor);

function bowWork(s) {
  return s.actors[ODYSSEUS] && usedUp(s, STRUNG_BOW) && !gone(s, STRUNG_BOW) &&
    holds(s, ODYSSEUS, BOW);
}

const goal = (s, kind, target) =>
  ({ kind, target, since: s.turn, refusals: 0, from: WEAVING_WANT });

export function isWeavingTool(actor, item) {
  return packThings[makerOutputs().get(actor)]?.locked.tool === item;
}

export function wantsWeavingTool(s, actor, item) {
  return isWeavingTool(actor, item) && weavingWorkOpen(s, makerOutputs().get(actor));
}

export function validWeavingWant(actor, want) {
  if (want.step || want.lit !== undefined || want.story) return false;
  if (actor === ODYSSEUS)
    return (want.kind === "item" && want.target === BOWSTRING) ||
      (want.kind === "person" && want.target === packThings[BOWSTRING].locked.by);
  const recipe = packThings[makerOutputs().get(actor)]?.locked;
  return want.kind === "item" && Boolean(recipe &&
    (want.target === recipe.tool || recipe.consumes.includes(want.target)));
}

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
    return goal(s, "item", tool);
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

export function weavingOffer(s, actor, actions, expects) {
  if (actor !== ODYSSEUS) return null;
  const { tool } = packThings[BOWSTRING].locked;
  const allows = (a) => a.kind === "give" && weavingDelivery(s, actor, a.target, a.item) && expects(s, a);
  return actions.find((a) => a.item === tool && allows(a)) ?? actions.find(allows);
}

export function keepsWeavingInput(s, actor, id) {
  const output = makerOutputs().get(actor);
  if (!output || !weavingWorkOpen(s, output)) return false;
  const { tool, consumes } = packThings[output].locked;
  return tool === id || consumes.some((input) => itemCopies(input).includes(id));
}

// Only consider a new offstage plan when a work exchange is possible in this
// room. Give mobile makers a regular chance between general world-life plays.
export function localWeavingExchanges(s) {
  return weavingActors().filter((id, slot) => {
    const actor = s.actors[id], want = actor?.want;
    if (s.turn % 6 !== slot || !weavingWant(want)) return false;
    if (want.kind === "item" && weavingGoal(s, id)?.target === want.target)
      return itemCopies(want.target).some((item) => activeItem(s, item) &&
        rootHolder(s, item) !== id && itemPlace(s, item) === actor.place);
    if (id !== ODYSSEUS || want.kind !== "person" || s.actors[want.target]?.place !== actor.place)
      return false;
    const { tool, consumes } = packThings[BOWSTRING].locked;
    return [tool, ...consumes].some((item) => holds(s, id, item));
  });
}
