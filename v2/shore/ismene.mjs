import { createLandingWorld } from "../card-game/pack-landing.mjs";
import { packDefinition } from "../card-game/pack-registry.mjs";

// Only the local practice table uses this setup. The token still has to be
// given, the gate opened and each leg accepted by Ismene through normal play.
export function ismeneOpening() {
  const world = createLandingWorld(packDefinition("greek-drama"), 17);
  world.actors.vale.place = "greek-sanctuary";
  world.items["greek-household-token"].holder = "vale";
  world.actors["greek-creon"].trust.vale = 2;
  return world;
}
