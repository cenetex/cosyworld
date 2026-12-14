// A thing whose data says `refuels` fills its dry target when one avatar holds
// both. A pack thing is used up by its own cycle; a hub thing goes home full.
import forest from "./forest.json" with { type: "json" };
import { isNight } from "./level-tiers.mjs";
import { usedUp } from "./item-use.mjs";
import { fillLampFuel, lampDry, settleLamp } from "./lamp-state.mjs";
import { consume } from "./pack-items.mjs";
import { worldLife } from "./resident-home.mjs";
import { entityActive, entityEnabled, packThings } from "./pack-registry.mjs";
import { nameOf, sanctuaries } from "./world/catalog.mjs";
import { giveUpForGood } from "./world/for-good.mjs";
import { itemPlace, rootHolder } from "./world/items.mjs";
import { restPlace, sanctuaryFound } from "./world/wild-sanctuaries.mjs";

const fuelOf = (id) => {
  const thing = packThings[id] ?? forest.things[id];
  return thing.refuels ?? packThings[thing.type]?.refuels;
};
export const fuelItems = [
  ...Object.keys(forest.things),
  ...Object.keys(packThings).sort(),
].filter(fuelOf);
const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);

const canPour = (s, actor, id) =>
  Boolean(s.actors[actor]) &&
  !usedUp(s, id) &&
  rootHolder(s, fuelOf(id)) === actor &&
  lampDry(s) &&
  entityActive(s, id) &&
  entityActive(s, fuelOf(id));

export function refuelCarried(s, addLog) {
  for (const id of fuelItems) {
    const target = fuelOf(id),
      actor = s.items[id] && rootHolder(s, id);
    if (!canPour(s, actor, id)) continue;
    const home = !packThings[id] && forest.things[id].home;
    const text = `${nameOf(actor)} empties ${the(nameOf(id))} into the dry ${nameOf(target)}. The ${nameOf(target)} is full.${home ? ` Back at ${nameOf(home)}, ${the(nameOf(id))} stands full again.` : ""}`;
    fillLampFuel(s);
    s.items[target].history = [
      ...s.items[target].history,
      `Turn ${s.turn}: ${text}`,
    ].slice(-12);
    if (packThings[id]) consume(s, id);
    else if (home) s.items[id].holder = home;
    else giveUpForGood(s, id);
    addLog(s, "World", text, {
      kind: "narration",
      verb: "refuel",
      actorId: actor,
      itemId: id,
      targetId: target,
      itemIds: [id, target],
      locationId: s.actors[actor].place,
      ...(home && { returnLocationId: home }),
    });
  }
}
const restedBy = (s, previousTurn, place) =>
  Object.keys(s.actors).some((id) =>
    restPlace(s, id, place) &&
    [s, previousTurn].some((w) => w.actors[id]?.sleeping?.place === place));
// The Lamp can stay overnight without a sleeper.
const keptOvernight = (s, previousTurn, place) =>
  worldLife.visits &&
  (sanctuaries.includes(place) || sanctuaryFound(s, place)) &&
  itemPlace(previousTurn, "lamp") === place;

// Where the Oil flask comes at dawn: beside a Lamp that the night (`previousTurn`)
// kept at a sanctuary, or that someone rested beside. Null when it does not come.
export function dawnFlaskPlace(s, previousTurn = s) {
  if (!forest.things.oil?.besideRestingLampAtDawn ||
      !entityActive(s, "lamp") || !entityEnabled(s, "oil")) return null;
  const place = itemPlace(s, "lamp");
  if (s.items.oil.holder === place || rootHolder(s, "oil") === rootHolder(s, "lamp") ||
      !entityActive(s, place) ||
      !(keptOvernight(s, previousTurn, place) || restedBy(s, previousTurn, place))) return null;
  return place;
}

// While the night keeps the Lamp there, the flask waits beside it in a locked
// box that opens at dawn.
export function dawnFlaskBox(s) {
  const place = isNight(s) && dawnFlaskPlace(s);
  return place && itemPlace(s, "oil") !== place ? { kind: "dawn", at: place, id: "oil" } : null;
}

export function settleCarriedFuel(s, addLog, previousTurn = null) {
  settleLamp(s);
  refuelCarried(s, addLog);
  settleLamp(s);
  if (!previousTurn || !isNight(previousTurn) || isNight(s)) return;
  const place = dawnFlaskPlace(s, previousTurn);
  if (!place) return;
  s.items.oil.holder = place;
  const text = "At dawn, the Oil flask appears beside the Lamp.";
  s.items.oil.history = [...s.items.oil.history, `Turn ${s.turn}: ${text}`].slice(-12);
  addLog(s, "World", text, { kind: "narration", itemId: "oil", locationId: place });
}
