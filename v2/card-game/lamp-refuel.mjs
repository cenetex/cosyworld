// A `refuels` thing fills its dry target only when its holder plays the two
// cards together, and is used up: a pack thing by its cycle, a hub thing for good.
import forest from "./forest.json" with { type: "json" };
import { usedUp } from "./item-use.mjs";
import { fillLampFuel, lampDry } from "./lamp-state.mjs";
import { consume } from "./pack-items.mjs";
import { entityActive, packThings } from "./pack-registry.mjs";
import { giveUpForGood } from "./world/for-good.mjs";
import { rootHolder } from "./world/items.mjs";

const fuelOf = (id) => {
  const thing = packThings[id] ?? forest.things[id];
  return thing.refuels ?? packThings[thing.type]?.refuels;
};
export const fuelItems = [
  ...Object.keys(forest.things),
  ...Object.keys(packThings).sort(),
].filter(fuelOf);
const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);

export const canPour = (s, actor, id) =>
  Boolean(s.actors[actor] && s.items[id] && fuelOf(id)) &&
  !usedUp(s, id) &&
  rootHolder(s, id) === actor &&
  rootHolder(s, fuelOf(id)) === actor &&
  lampDry(s) &&
  entityActive(s, id) &&
  entityActive(s, fuelOf(id));

export const pourOffers = (s, actor, nameOf) =>
  fuelItems
    .filter((id) => canPour(s, actor, id))
    .map((id) => {
      const target = fuelOf(id);
      return {
        kind: "refuel",
        actor,
        item: id,
        target,
        text: `${nameOf(actor)} empties ${the(nameOf(id))} into the dry ${nameOf(target)}. The ${nameOf(target)} is full.`,
        cards: [id, target],
        key: `refuel:${actor}:${id}:${target}`,
        label: `Fill ${nameOf(target)}`,
      };
    });

export function pour(s, id) {
  fillLampFuel(s);
  if (packThings[id]) consume(s, id);
  else giveUpForGood(s, id);
}
