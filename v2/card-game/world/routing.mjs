import { controlledByHuman } from "../human-cast.mjs";
import { wanders } from "../resident-home.mjs";
import { crossings, entityActive, packDefinitions } from "../pack-registry.mjs";
import { courseToward, transportPlace, VOYAGE } from "../pack-transport.mjs";
import { places } from "./catalog.mjs";
import { homeless } from "./forms.mjs";
import { exits, sailingHome } from "./geography.mjs";
import { levelReturnHome, resting, wantOf } from "../want.mjs";
import { itemPlace, rootHolder } from "./items.mjs";
import { keptByOffice } from "./watch.mjs";

// The destination follows the live holder, including a portable tool on the road.
export function wantPlace(s, id) {
  const home = levelReturnHome(s, id);
  if (home) return home;
  const want = wantOf(s, id);
  if (!want || resting(s, id)) return null;
  if (want.kind === "place") return want.target;
  if (!entityActive(s, want.target)) return null;
  if (want.kind === "person") return s.actors[want.target]?.place ?? null;
  if (want.kind !== "item") return null;
  const holder = rootHolder(s, want.target);
  return holder === id || keptByOffice(s, holder, want.target) ? null : itemPlace(s, want.target);
}

// Geography identifies resources beyond the attic; each real trip keeps its gates.
export const atticInterior = (() => {
  const found = new Set(["attic"]),
    queue = ["attic"];
  const routes = packDefinitions.flatMap((pack) => pack.routes || []);
  for (let i = 0; i < queue.length && i < Object.keys(places).length; i++) {
    const from = queue[i];
    for (const to of [
      ...places[from].exits,
      ...crossings
        .filter((c) => c.from === from && !c.transport)
        .map((c) => c.to),
      ...routes.filter((r) => r.from === from).map((r) => r.to),
    ]) {
      if (to === "pond" || found.has(to)) continue;
      found.add(to);
      queue.push(to);
    }
  }
  return found;
})();

export function movesTo(world, actor, to) {
  const from = world.actors[actor].place;
  const steps = new Map([[from, 0]]),
    came = new Map(),
    queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const here = queue[i];
    if (here === to) return steps.get(here);
    const projected = {
      ...world,
      actors: {
        ...world.actors,
        [actor]: { ...world.actors[actor], place: here },
      },
    };
    for (const next of exits(projected, here, actor, came.get(here) ?? null))
      if (!steps.has(next)) {
        steps.set(next, steps.get(here) + 1);
        came.set(next, here);
        queue.push(next);
      }
  }
  return null;
}

// Places an actor can route to now, for drawing a next want.
// A resident kept to a range searches only within it (rules 100).
export function reachable(s, actor, within = null) {
  const from = s.actors[actor].place,
    seen = new Set([from]),
    queue = [from],
    sails = controlledByHuman(s, actor) || !wanders(s, actor) || homeless(s, actor);
  for (let i = 0; i < queue.length; i++)
    for (const next of exits(s, queue[i], actor))
      if (!seen.has(next) && entityActive(s, next) &&
        (sails || !transportPlace(next)) && (!within || within(next))) {
        seen.add(next);
        queue.push(next);
      }
  return [...seen].filter((id) => id !== from && !transportPlace(id)).sort();
}

// Routes use the exits available to the actor who is planning the trip.
export function routeBetween(s, from, target, actor = null, reads = null) {
  if (!reads) return readRouteBetween(s, from, target, actor);
  const routes = (reads.routes ??= new Map());
  if (!routes.has(actor)) routes.set(actor, new Map());
  const origins = routes.get(actor);
  if (!origins.has(from)) origins.set(from, new Map());
  const destinations = origins.get(from);
  if (!destinations.has(target))
    destinations.set(target, readRouteBetween(s, from, target, actor));
  return destinations.get(target)?.slice();
}
function readRouteBetween(s, from, target, actor = null) {
  const queue = [[from]],
    visited = new Set([from]);
  while (queue.length) {
    const route = queue.shift();
    if (route.at(-1) === target) return route;
    const here = route.at(-1);
    const projected =
      s.actors[actor] && s.actors[actor].place !== here
        ? {
            ...s,
            actors: {
              ...s.actors,
              [actor]: { ...s.actors[actor], place: here },
            },
          }
        : s;
    const previous = route.at(-2) ?? (transportPlace(here) ? VOYAGE : null);
    for (const next of exits(projected, here, actor, previous))
      if (!visited.has(next)) {
        visited.add(next);
        queue.push([...route, next]);
      }
  }
}

export const homeRoute = (s, from, target, actor) =>
  sailingHome(() => readRouteBetween(s, from, target, actor));

// Aboard a ship, reaching a dock means setting a course toward it, waiting
// out the voyage, or stepping ashore once the ship has arrived.
export function voyageAction(s, actor, dock, actions) {
  const here = s.actors[actor].place;
  if (!transportPlace(here)) return undefined;
  const ashore = actions.find((a) => a.kind === "move" && a.target === dock);
  if (ashore) return ashore;
  const lane = courseToward(s, here, dock, actor);
  return (
    actions.find((a) => a.kind === "course" && a.target === lane) ||
    actions.find((a) => a.kind === "wait")
  );
}

export function toward(s, actor, target, legalActions, reads = null) {
  const here = s.actors[actor].place;
  const route = routeBetween(s, here, target, actor, reads);
  let actions;
  const getActions = () => (actions ??= legalActions(s, actor));
  if (route)
    return (
      getActions().find((a) => a.kind === "move" && a.target === route[1]) ||
      voyageAction(s, actor, route[1], getActions())
    );
  if (target === "attic" && !["attic", "pond", "station"].includes(here)) {
    const approach = routeBetween(s, here, "pond", actor, reads);
    if (approach?.length > 1)
      return getActions().find(
        (a) => a.kind === "move" && a.target === approach[1],
      );
  }
  if (
    target !== "attic" &&
    atticInterior.has(target) &&
    !atticInterior.has(here)
  )
    return toward(s, actor, "attic", legalActions, reads);
  if (
    here !== "attic" &&
    atticInterior.has(here) &&
    routeBetween(s, "pond", target, actor, reads)
  ) {
    const approach = routeBetween(s, here, "attic", actor, reads);
    if (approach?.length > 1)
      return getActions().find(
        (a) => a.kind === "move" && a.target === approach[1],
      );
  }
  // Sound can reopen an outward crossing while the traveler stays on its shore.
  if (
    crossings.some(
      (c) =>
        c.from === here &&
        !c.transport &&
        c.requires.some((r) => r.kind === "sound" && r.at.includes(here)) &&
        routeBetween(s, c.to, target, actor, reads),
    )
  ) {
    const sound = getActions().find(
      (a) => a.kind === "ring" && a.item === "bell",
    );
    if (sound) return sound;
  }
}
