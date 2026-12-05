import {
  entityEnabled,
  itemCopies,
  itemTypeMatches,
} from "./pack-registry.mjs";
import { usedUp } from "./item-use.mjs";

const WINE = "greek-wine-skin";
export const isWineStock = (id) => itemTypeMatches(WINE, id);

// Pressing replaces consumed Wine; movement and absent owners keep stock live.
// Unmade and disabled future stock do not block the press.
export const wineProductionReady = (world) =>
  itemCopies(WINE).every(
    (id) =>
      !world.items?.[id] || usedUp(world, id) || !entityEnabled(world, id),
  );
