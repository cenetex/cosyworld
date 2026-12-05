import {
  entityEnabled,
  itemCopies,
  itemTypeMatches,
} from "./pack-registry.mjs";
import { usedUp } from "./item-use.mjs";

const WINE = "greek-wine-skin";
export const isWineStock = (id) => itemTypeMatches(WINE, id);

// Pressing replaces consumed Wine. Moving it or changing its owner leaves
// that stock in play, including Wine carried by an absent traveler.
// Authored future stock and an unmade copy do not block the press.
export const wineProductionReady = (world) =>
  itemCopies(WINE).every(
    (id) =>
      !world.items?.[id] || usedUp(world, id) || !entityEnabled(world, id),
  );
