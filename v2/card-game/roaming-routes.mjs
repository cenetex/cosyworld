import forest from "./forest.json" with { type: "json" };
import { movedStationDoors } from "./station-exits.mjs";
import {
  packDefinitions,
  packPeople,
  packPlaces,
  crossings,
  transports,
} from "./pack-registry.mjs";
export const authoredRouteEdges = () => [
  ...Object.entries({ ...forest.places, ...packPlaces }).flatMap(([from, p]) =>
    p.exits.map((to) => [from, to]),
  ),
  ...(forest.reflectionRoutes || []).map(({ from, to }) => [from, to]),
  ...packDefinitions.flatMap((p) =>
    (p.routes || []).map((r) => [r.from, r.to]),
  ),
  ...crossings.flatMap((c) =>
    c.transport
      ? [
          [c.from, transports[c.transport].place],
          [transports[c.transport].place, c.from],
        ]
      : [[c.from, c.to]],
  ),
];
// Retired crossings remain valid saved steps and cannot be learned again.
const retiredStep = ([from, to]) =>
  crossings.some(
    (c) => c.retired && !c.transport && c.from === from && c.to === to,
  );
const regionEdges = (home) =>
  authoredRouteEdges().filter(
    (edge) =>
      !retiredStep(edge) &&
      (home
        ? packPlaces[edge[0]]?.packId === home
        : !packPlaces[edge[0]] && !packPlaces[edge[1]]),
  );
export const initialRouteEdges = (actor) => regionEdges(packPeople[actor]?.packId);
const seedEdges = (actor, here) => [
  ...initialRouteEdges(actor),
  ...regionEdges(packPlaces[here]?.packId),
];
export const visibleRouteEdges = (place) =>
  authoredRouteEdges().filter(
    (edge) => edge[0] === place && !retiredStep(edge),
  );
export const witnessedRouteEdges = (world, actor) =>
  world.log
    .filter(
      (e) =>
        e.verb === "move" &&
        (e.actorId === actor || e.witnesses?.includes(actor)) &&
        e.fromLocationId &&
        e.locationId &&
        authoredRouteEdges().some(
          ([from, to]) => from === e.fromLocationId && to === e.locationId,
        ),
    )
    .map((e) => [e.fromLocationId, e.locationId]);

const edgeKey = ([from, to]) => `${from}>${to}`;
export function rememberRoutes(world, actor, edges) {
  const knowledge = (world.routeKnowledge ??= {});
  const known = new Map(
    (knowledge[actor] || []).map((edge) => [edgeKey(edge), edge]),
  );
  for (const edge of edges) known.set(edgeKey(edge), [...edge]);
  knowledge[actor] = [...known.values()].sort((a, b) =>
    edgeKey(a).localeCompare(edgeKey(b)),
  );
}
export function restoreStationRoutes(world, actor) {
  const replacements = [];
  const routes = world.routeKnowledge[actor].filter(([from, to]) => {
    if (!(from === "station" && movedStationDoors.includes(to)) &&
        !(to === "station" && movedStationDoors.includes(from))) return true;
    replacements.push([from, "behind-station"], ["behind-station", to]);
    return false;
  });
  if (!replacements.length) return;
  world.routeKnowledge[actor] = routes;
  rememberRoutes(world, actor, replacements);
}
const landEdge = ([from]) => !from.startsWith("sea:");
export function routeEdges(world, actor, here) {
  const known = world.routeKnowledge?.[actor] || [];
  return [
    ...known,
    ...(known.some(landEdge) ? [] : seedEdges(actor, here)),
    ...visibleRouteEdges(here),
  ];
}
export function learnWalk(world, actor, from, to) {
  const known = world.routeKnowledge?.[actor];
  if (!known || from === to) return;
  rememberRoutes(world, actor, [
    ...(known.some(landEdge) ? [] : seedEdges(actor, from)),
    ...authoredRouteEdges().filter((e) => e[0] === from && e[1] === to && !retiredStep(e)),
    ...visibleRouteEdges(to),
  ]);
}
export function knownRoute(world, actor, from, to, allowed = () => true) {
  const queue = [[from]],
    seen = new Set([from]);
  const edges = routeEdges(world, actor, from);
  while (queue.length) {
    const path = queue.shift(),
      here = path.at(-1);
    if (here === to) return path;
    for (const [start, end] of edges) {
      if (start !== here || seen.has(end) || !allowed(start, end, path.at(-2)))
        continue;
      seen.add(end);
      queue.push([...path, end]);
    }
  }
  return null;
}
export function validRouteKnowledge(world, edges) {
  if (!world.routeKnowledge || typeof world.routeKnowledge !== "object")
    return false;
  const allowed = new Set(edges.map(edgeKey));
  return Object.entries(world.routeKnowledge).every(
    ([actor, known]) =>
      world.actors[actor] &&
      Array.isArray(known) &&
      known.length <= allowed.size &&
      new Set(known.map(edgeKey)).size === known.length &&
      known.every(
        (edge) =>
          Array.isArray(edge) &&
          edge.length === 2 &&
          allowed.has(edgeKey(edge)),
      ),
  );
}
