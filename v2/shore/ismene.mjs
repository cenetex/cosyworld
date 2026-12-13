import { createLandingWorld } from "../card-game/pack-landing.mjs";
import { packDefinition } from "../card-game/pack-registry.mjs";
import { cardActions } from "../card-game/cards.mjs";
import { play } from "../card-game/world.mjs";

// Replay the opening on a separate practice table. The baker trades the token
// for water. Visiting Creon with Ismene gives her a reason to take it home.
export function ismeneOpening() {
  let world = createLandingWorld(packDefinition("greek-drama"), 17);
  for (const cards of [
    ["road-thebes"], ["courtyard"], ["wine-skin"], ["well"], ["water-jar"],
    ["courtyard"], ["water-jar", "household-token"], ["household-token", "ismene"],
    ["ismene", "well"], ["ismene", "palace"], ["ismene", "sanctuary"],
  ]) {
    const [action] = cardActions(world, cards.map(id => "greek-" + id)).actions;
    const result = action && play(world, action);
    if (!result?.ok) throw Error("Cannot prepare the Ismene walk at " + cards.join(", "));
    world = result.state;
  }
  return world;
}
