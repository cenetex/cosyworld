import { entityActive, entityEnabled, packPlaces, packThings } from "./pack-registry.mjs";
import { craftSupplies } from "./pack-items.mjs";
import { gone, usedUp } from "./item-use.mjs";
import { isWineStock, wineProductionReady } from "./wine-production.mjs";

export function placeCraftOutput(world, action) {
  if (action?.kind !== "drop" || !action.item ||
    world.actors[action.actor]?.place !== action.target ||
    !packPlaces[action.target] || !entityActive(world, action.target)) return null;
  const placed = {
    ...world,
    items: { ...world.items, [action.item]: { ...world.items[action.item], holder: action.target } },
  };
  return Object.keys(packThings).sort().find((id) => {
    const { home, locked } = packThings[id];
    if (!locked || locked.by !== action.target || home !== action.target ||
      !usedUp(world, id) || gone(world, id) ||
      (isWineStock(id) && !wineProductionReady(world))) return false;
    const available = { ...placed, usedUp: world.usedUp.filter((copy) => copy !== id) };
    if (!entityEnabled(available, id)) return false;
    const supplies = craftSupplies(placed, id, action.item).map((slot) => slot.selected);
    return supplies.every(Boolean) && supplies.includes(action.item);
  }) ?? null;
}
