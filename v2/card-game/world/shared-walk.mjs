import { controlledByHuman, humanAvatar, humanPresent } from "../human-cast.mjs";
import { consumable, entityActive, itemCopies, packThings } from "../pack-registry.mjs";
import { rootHolder } from "./items.mjs";
import life from "../world-life.json" with { type: "json" };

const walks = new Map(Object.entries(life.sharedWalks ?? {}));

// The invitation still needs its named food. Once the walk starts, either
// traveler may supply any edible food for the last stop. Drinks are separate.
let foods;
const mealItems = () => foods ??= Object.keys(packThings).filter(id => consumable(id) === "food");
export const walkFood = (want, item) =>
  want?.walk !== undefined && consumable(item) === "food";

function canBegin(s, actor, owner, path) {
  const resident = s.actors[owner], want = resident?.want;
  return resident?.place === path.from && s.actors[actor]?.place === path.from &&
    !resident.fate && !s.actors[actor].fate && entityActive(s, owner) &&
    humanAvatar(actor) && humanPresent(s, actor) && !controlledByHuman(s, owner) &&
    want?.target === path.food && want.step?.verb === "eat" && !want.step.at && !want.step.with &&
    path.stops.every(id => entityActive(s, id)) &&
    itemCopies(path.food).some(id => s.items[id] && rootHolder(s, id) === actor);
}

export function beginWalk(s, actor, owner, to) {
  const path = walks.get(owner);
  if (!path || to !== path.stops[0] || !canBegin(s, actor, owner, path)) return;
  const want = s.actors[owner].want;
  s.actors[owner].want = {
    ...want, since: s.turn, walk: 0, step: { verb: "eat", at: path.stops.at(-1), with: actor },
  };
}

export function validWalk(owner, want) {
  const path = walks.get(owner);
  return Boolean(path && want.kind === "item" && want.target === path.food &&
    want.step?.verb === "eat" && want.step.at === path.stops.at(-1) && humanAvatar(want.step.with) &&
    Number.isInteger(want.walk) && want.walk >= 0 && want.walk <= path.stops.length);
}

export const nextStop = (owner, want) => want?.walk === undefined ? null : walks.get(owner)?.stops[want.walk] ?? null;

// Either walker can arrive second. Only the next joint visit counts.
export function advanceWalks(s, actors) {
  for (const [owner] of walks) {
    const resident = s.actors[owner], want = resident?.want;
    const stop = nextStop(owner, want);
    if (!stop || resident.place !== stop || resident.fate || !entityActive(s, owner)) continue;
    const partner = want.step.with;
    if ((actors.includes(owner) || actors.includes(partner)) && humanPresent(s, partner) &&
        !s.actors[partner].fate && s.actors[partner].place === stop) {
      want.walk++;
      want.since = s.turn;
    }
  }
}

export function sharedWalkCards(s, actor, toldWant) {
  const cards = [];
  for (const [owner, path] of walks) {
    const resident = s.actors[owner], want = resident?.want;
    const offer = want?.walk === undefined;
    if (offer ? !canBegin(s, actor, owner, path) || !toldWant(s, actor, owner)
      : want.step.with !== actor || resident.fate || !entityActive(s, owner)) continue;
    const visited = want.walk ?? 0;
    const at = path.stops[visited];
    const carriedFood = who => mealItems().find(id =>
      s.items[id]?.holder === who && entityActive(s, id));
    const food = offer || at ? path.food : carriedFood(actor) ??
      (resident.place === s.actors[actor].place ? carriedFood(owner) : null) ?? path.food;
    cards.push({
      key: `walk:${owner}:${actor}:${visited}`, index: -1, actor, ritual: "walk",
      stops: path.stops.length, visited, food, shelter: path.stops.at(-1),
      ...(at ? { kind: "person", target: owner, step: { verb: "bring", at } }
        : { kind: "item", target: food, tag: "food", step: { ...want.step, with: owner } }),
    });
  }
  return cards;
}
