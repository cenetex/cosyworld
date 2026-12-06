import { gone, usedUp } from "../item-use.mjs";
import { conditionsMet, entityActive, entityEnabled, packThings } from "../pack-registry.mjs";

let recipes;
export function weavingRecipes() {
  return recipes ??= Object.keys(packThings).filter((id) => packThings[id].locked?.tool).sort();
}

// Evaluate the recipe's conditions with its output in play. A spent String
// waiting for the Strung Bow to split is different from one ready to make.
export function weavingWorkOpen(s, id) {
  const { locked, packId } = packThings[id];
  return usedUp(s, id) && !gone(s, id) && entityActive(s, locked.by) &&
    conditionsMet(s, packId, locked.requires, locked.by) &&
    entityEnabled({ ...s, usedUp: s.usedUp.filter((item) => item !== id) }, id);
}
