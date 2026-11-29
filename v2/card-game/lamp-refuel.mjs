// A thing whose data says `refuels` fills its dry target when one avatar holds
// both, and is used up: a pack thing by its own cycle, a hub thing for good.
import forest from "./forest.json" with { type: "json" };
import { usedUp } from "./item-use.mjs";
import { fillLampFuel, lampDry } from "./lamp-state.mjs";
import { consume } from "./pack-items.mjs";
import { entityActive, packThings } from "./pack-registry.mjs";
import { giveUpForGood } from "./world/for-good.mjs";
import { rootHolder } from "./world/items.mjs";

const fuelOf = (id) => (packThings[id] ?? forest.things[id]).refuels;
export const fuelItems = [
  ...Object.keys(forest.things),
  ...Object.keys(packThings).sort(),
].filter(fuelOf);
const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);

export function refuelCarried(s, nameOf, log) {
  for (const id of fuelItems) {
    const target = fuelOf(id),
      actor = s.items[id] && !usedUp(s, id) && rootHolder(s, id);
    if (
      !s.actors[actor] ||
      rootHolder(s, target) !== actor ||
      !lampDry(s) ||
      !entityActive(s, id) ||
      !entityActive(s, target)
    )
      continue;
    const text = `${nameOf(actor)} empties ${the(nameOf(id))} into the dry ${nameOf(target)}. The ${nameOf(target)} is full.`;
    fillLampFuel(s);
    s.items[target].history = [
      ...s.items[target].history,
      `Turn ${s.turn}: ${text}`,
    ].slice(-12);
    if (packThings[id]) consume(s, id);
    else giveUpForGood(s, id);
    log(text, {
      kind: "narration",
      verb: "refuel",
      actorId: actor,
      itemId: id,
      targetId: target,
      itemIds: [id, target],
      locationId: s.actors[actor].place,
    });
  }
}
