import { authoredRouteEdges, rememberRoutes } from "../roaming-routes.mjs";

const replacedRoads = [
  [["harbor", "argolid-road"], ["piraeus", "road-saronic", "argolid-road"]],
  [["well", "cadmea-street"], ["cithaeron", "cithaeron-shrine"]],
  [["cithaeron", "eleusis"], ["cithaeron", "cithaeron-shrine", "road-cithaeron-eleusis", "eleusis"]],
];

const greekPath = (path) => path.map((place) => `greek-${place}`);
const pathEdges = (path) =>
  [path, path.toReversed()].flatMap((way) => way.slice(1).map((to, i) => [way[i], to]));

export function reconcileThebanRoads(s) {
  const live = new Set(authoredRouteEdges().map((edge) => edge.join(">")));
  const replacements = new Map();
  for (const [former, road] of replacedRoads)
    for (const edge of pathEdges(greekPath(former)))
      if (!live.has(edge.join(">"))) replacements.set(edge.join(">"), pathEdges(greekPath(road)));
  for (const [actor, edges] of Object.entries(s.routeKnowledge || {})) {
    if (!Array.isArray(edges)) continue;
    const learned = [];
    const kept = edges.filter((edge) => {
      const steps = Array.isArray(edge) && replacements.get(edge.join(">"));
      if (steps) learned.push(...steps);
      return !steps;
    });
    if (!learned.length) continue;
    s.routeKnowledge[actor] = kept;
    rememberRoutes(s, actor, learned);
  }
}
