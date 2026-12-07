import { legalActions, play } from "../../v2/card-game/world.mjs";
import { entityActive, packPeople } from "../../v2/card-game/pack-registry.mjs";
import { itemPlace } from "../../v2/card-game/world/items.mjs";
import { routeBetween } from "../../v2/card-game/world/routing.mjs";
import { endStandoff } from "./standoff.mjs";

export const storyErrands = (s) =>
  Object.entries(packPeople)
    .filter(([id]) => s.actors[id] && entityActive(s, id))
    .flatMap(([id, person]) =>
      (person.wants || [])
        .filter(({ want }) => want?.kind === "item" && s.items[want.target])
        .map(({ want }) => ({ item: want.target, to: id })),
    )
    .filter((e, i, all) => all.findIndex((o) => o.item === e.item) === i && s.items[e.item].holder !== e.to);

const placeOf = (s, id) => (s.actors[id] ? s.actors[id].place : itemPlace(s, id));

function step(s, player, errand, memo) {
  const plays = legalActions(s, player).filter((a) => !a.guards && !a.sleep);
  const here = s.actors[player].place, { item, to } = errand;
  const held = (id) => s.items[id].holder === player;
  if (held(item)) {
    const give = plays.find((a) => a.kind === "give" && a.item === item && a.target === to);
    if (give) return give;
    return walk(s, player, plays, s.actors[to].place, memo);
  }
  const tried = (errand.declined ??= new Set());
  const there = itemPlace(s, item) === here;
  const get = there && plays.find(
    (a) => (a.kind === "take" && a.item === item) || (a.kind === "trade" && a.receive === item && !tried.has(a.item)) ||
      (a.kind === "ask" && a.item === item && !errand.refused),
  );
  if (get) return get;
  if (!errand.refused) return walk(s, player, plays, itemPlace(s, item), memo);
  const stale = plays.find((a) => a.kind === "drop" && tried.has(a.item));
  if (stale) return stale;
  if (Object.keys(s.items).some((id) => held(id) && !tried.has(id))) return walk(s, player, plays, itemPlace(s, item), memo);
  const owner = s.actors[s.items[item].holder];
  const asked = new Set([...(owner?.want?.step?.items || []), owner?.want?.kind === "item" ? owner.want.target : null]);
  const spares = Object.keys(s.items)
    .filter((id) => id !== item && !tried.has(id) && entityActive(s, id) && s.items[id].holder === placeOf(s, id))
    .sort((x, y) => asked.has(y) - asked.has(x) || x.localeCompare(y));
  const take = plays.find((a) => a.kind === "take" && a.item === spares[0]);
  return take ?? walk(s, player, plays, spares.length ? placeOf(s, spares[0]) : null, memo);
}

function walk(s, player, plays, goal, memo) {
  const here = s.actors[player].place;
  if (memo.route?.at(-1) !== goal || memo.route[0] !== here)
    memo.route = goal && goal !== here ? routeBetween(s, here, goal, player) : null;
  const move = plays.find((a) => a.kind === "move" && a.target === memo.route?.[1]);
  if (move) memo.route = memo.route.slice(1);
  return move ?? plays.find((a) => a.kind === "wait");
}

export async function courier(world, { player = world.playerActorId || "vale", turns, until = () => false, patience = 240, errands = null }) {
  let s = world;
  const end = s.turn + turns, memo = {}, queue = errands ? [...errands] : storyErrands(s);
  let errand = null, since = 0;
  for (let n = 1; s.turn < end && !until(s); n++) {
    if (n % 200 === 0) await new Promise((resolve) => setImmediate(resolve));
    s = endStandoff(s);
    if (errand && (s.items[errand.item].holder === errand.to || s.turn - since > patience)) errand = null;
    if (!errand && queue.length) (errand = queue.shift()), (since = s.turn);
    const action = errand ? step(s, player, errand, memo) : legalActions(s, player).find((a) => a.kind === "wait" && !a.sleep);
    const result = play(s, action, s.revision);
    if (!result.ok) throw new Error(result.error);
    if (action.kind === "ask" && result.state.items[action.item].holder !== player) errand.refused = true;
    if (action.kind === "trade" && result.state.items[action.receive].holder !== player) errand.declined.add(action.item);
    s = result.state;
  }
  return s;
}
