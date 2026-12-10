import {
  localRoadEnds,
  packDefinition,
  packPlaces,
  transports,
} from "../../v2/card-game/pack-registry.mjs";
import { knowsLaneFrom } from "../../v2/card-game/pack-transport.mjs";
import { fillLampFuel } from "../../v2/card-game/lamp-state.mjs";
import { isNight } from "../../v2/card-game/level-tiers.mjs";
import { visibleExits } from "../../v2/card-game/world/geography.mjs";
import { hasTravelLight } from "../../v2/card-game/world/items.mjs";
import { currentActor, exits, holdChoice, legalActions, play } from "../../v2/card-game/world.mjs";

export function equipTrailLamp(world, actor = currentActor(world)) {
  world.items.lamp.holder = actor;
  fillLampFuel(world);
  holdChoice(world, actor, { item: "lamp", revision: world.revision });
}

export function trailNeedsDaylight(world, target, actor = currentActor(world), companion = null) {
  const here = world.actors[actor].place;
  return target && isNight(world) && !hasTravelLight(world, actor) &&
    !(companion && hasTravelLight(world, companion)) &&
    visibleExits(world, here, actor, true).includes(target) &&
    !exits(world, here, actor, null, true).includes(target);
}
export function waitForTrail(world, target, companion = null) {
  const actor = currentActor(world);
  if (!trailNeedsDaylight(world, target, actor, companion)) return world;
  while (isNight(world)) {
    const wait = legalActions(world, actor).find(a => a.kind === "wait" && !a.sleep && !a.guards);
    const next = play(world, wait, world.revision, actor);
    if (!next.ok) throw new Error(next.error);
    world = next.state;
  }
  return world;
}

export function greekTravelTargets(from, to, world = null) {
  if (world) {
    const live = walk(from, to, { world, sail: true });
    if (live) return live;
  }
  if (packPlaces[from]?.exits.includes(to)) return [to];
  if (from === "greek-harbor" && to === "greek-piraeus")
    return ["greek-ship", to];
  if (from === "greek-piraeus" && to === "greek-harbor")
    return ["greek-ship", to];
  if (routes.some((r) => r.from === from && r.to === to)) return [to];
  return walk(from, to) || [to];
}

// The shortest walk over the pack's live exits and gated routes, skipping
// retired roads and places. Given a world, a closed gate is passed over and
// a ship whose lanes the traveller knows may carry them between docks; a
// provisioned lane counts as open unless the traveller carries the load.
const routes = packDefinition("greek-drama").routes;
const voyageLegs = Object.entries(transports).flatMap(
  ([id, { place, lanes }]) =>
    lanes
      .filter((lane) =>
        (lane.opensWith || []).every(
          (c) => c.kind === "item_at" && c.item === "greek-provisions",
        ),
      )
      .flatMap((lane) => {
        const load = Boolean(lane.opensWith?.length);
        return [
          { id, load, from: lane.from, steps: [place, lane.to] },
          ...(lane.oneWay
            ? []
            : [{ id, load, from: lane.to, steps: [place, lane.from] }]),
        ];
      }),
);
const nextSteps = (here, { world, sail }) => [
  ...(world
    ? visibleExits(world, here, currentActor(world))
    : packPlaces[here]?.exits || []).map((next) => [next]),
  ...(world ? [] : routes)
    .filter((r) => r.from === here)
    .map((r) => [r.to]),
  ...(sail
    ? voyageLegs
        .filter(
          (leg) =>
            leg.from === here &&
            knowsLaneFrom(world, leg.id, here, currentActor(world)) &&
            !(
              leg.load &&
              world.items["greek-provisions"]?.holder === currentActor(world)
            ),
        )
        .map((leg) => leg.steps)
    : []),
];
const passable = (place) =>
  !localRoadEnds(place) && !packPlaces[place]?.retired;
function walk(from, to, options = {}) {
  const frontier = [{ here: from, path: [] }],
    seen = new Set();
  while (frontier.length) {
    frontier.sort((a, b) => a.path.length - b.path.length);
    const { here, path } = frontier.shift();
    if (seen.has(here)) continue;
    if (here === to) return path;
    seen.add(here);
    for (const steps of nextSteps(here, options)) {
      const next = steps.at(-1);
      if (!seen.has(next) && passable(next))
        frontier.push({ here: next, path: [...path, ...steps] });
    }
  }
  return null;
}

export function greekMoveSteps(start) {
  let here = start;
  return (...ids) =>
    ids.flatMap((id) => {
      const target = `greek-${id}`;
      const steps = greekTravelTargets(here, target).map((to) => ({
        kind: "move",
        target: to,
      }));
      here = target;
      return steps;
    });
}
