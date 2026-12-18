import polynices from "../polynices.json" with { type: "json" };
import { humanAvatarIds } from "../human-cast.mjs";
import { entityActive } from "../pack-registry.mjs";

// The buried stay at their grave; a buried player drops to the Underworld Landing.
const LANDING = polynices?.river?.landing;
export const restingPlace = (world, id, grave) =>
  humanAvatarIds.includes(id) && LANDING && entityActive(world, LANDING) ? LANDING : grave;
