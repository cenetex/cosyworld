import {
  localRoadEnds,
  packDefinition,
  packPlaces,
  packRouteOpen,
  transports,
} from "../../v2/card-game/pack-registry.mjs";
import { knowsLaneFrom } from "../../v2/card-game/pack-transport.mjs";
import { currentActor, exits } from "../../v2/card-game/world.mjs";

export function greekTravelTargets(from, to, world = null) {
  if (packPlaces[from]?.exits.includes(to)) return [to];
  if (from === "greek-harbor" && to === "greek-piraeus")
    return ["greek-ship", to];
  if (from === "greek-piraeus" && to === "greek-harbor")
    return ["greek-ship", to];
  if (routes.some((r) => r.from === from && r.to === to)) return [to];
  if (world) {
    const live = walk(from, to, { world, sail: true });
    if (live) return live;
  }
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
  ...(packPlaces[here]?.exits || []).map((next) => [next]),
  ...routes
    .filter(
      (r) =>
        r.from === here &&
        (!world ||
          packRouteOpen(world, r.from, r.to) ||
          exits(world, r.from, currentActor(world)).includes(r.to)),
    )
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
