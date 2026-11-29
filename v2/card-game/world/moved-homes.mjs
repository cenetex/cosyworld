import forest from "../forest.json" with { type: "json" };
import moved from "../moved-homes.json" with { type: "json" };
import { usedUp } from "../item-use.mjs";
import { packThings } from "../pack-registry.mjs";

const authoredHolder = (id) =>
  packThings[id]?.holder ?? forest.initialState.items[id]?.holder;

export const leftHome = (place, item) =>
  moved?.[item] === place && authoredHolder(item) !== place;

export const homesMoved = (homes = moved) => Object.keys(homes ?? {}).sort();

export function moveHomes(world, homes = moved ?? {}) {
  const done = new Set(Array.isArray(world.homesMoved) ? world.homesMoved : []);
  const movedNow = [];
  for (const id of homesMoved(homes)) {
    if (done.has(id)) continue;
    done.add(id);
    const item = world.items?.[id],
      home = authoredHolder(id);
    if (
      !item ||
      !home ||
      home === homes[id] ||
      item.holder !== homes[id] ||
      item.history.length ||
      usedUp(world, id)
    )
      continue;
    item.holder = home;
    movedNow.push(id);
  }
  world.homesMoved = [...done].sort();
  return movedNow;
}
