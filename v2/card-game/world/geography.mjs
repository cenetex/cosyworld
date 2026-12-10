import lighting from "../trail-light.json" with { type: "json" };
import {
  crossings,
  entityActive,
  entityShown,
  homeUnlockedByShade,
  packExits,
  personalRouteOpen,
  packDefinitions,
  packIdOf,
  sealedRouteCanOpen,
} from "../pack-registry.mjs";
import { riverPassage, riverVoyages } from "./aether.mjs";
import { carriesCurse, controlledByHuman, humanRoomAvailable, currentActor } from "../human-cast.mjs";
import {
  guardedExits,
  guardOf,
  guardedFrom,
  isGuardable,
} from "../resident-guard.mjs";
import { factionLines } from "../faction.mjs";
import { gateHeld, gatePost } from "../gate-presence.mjs";
import { crossingScenery, crossingExits } from "../pack-rules.mjs";
import {
  isCourse,
  transportExits,
  transportPlace,
  transportScenery,
} from "../pack-transport.mjs";
import { stationExits } from "../station-exits.mjs";
import { reflectionOpen, sensesFor, reflectionsFrom } from "./senses.mjs";
import { nameOf, places } from "./catalog.mjs";
import { baseExits, stationCandidates, limitedExits } from "./station.mjs";
import { wayfinderExit } from "./elysium-travel.mjs";
import { coordinateScenery } from "./elysium-coordinates.mjs";
import { isNight } from "../level-tiers.mjs";
import { carriesTravelLamp } from "./items.mjs";
import { lampNeeded, pathIsLit } from "./trail-light.mjs";
import { expeditionLightRoutes, expeditionLocksExits, isWildernessRoom, wildernessDoor, wildernessGateExits, wildernessScenery } from "./wilderness.mjs";

export const placeText = (s, place) =>
  [
    place === "attic" && reflectionOpen(s, place)
      ? "A tall mirror opens onto a black shore. A path leads through the glass."
      : places[place].text,
    coordinateScenery(s, place),
    ...crossingScenery(s, place, sensesFor(s),
      place === "station" ? stationCandidates(s).filter((id) =>
        !stationExits(s, stationCandidates(s)).includes(id)) : []),
    ...transportScenery(s, place, nameOf),
    ...factionLines(s, place, nameOf),
    ...wildernessScenery(s, place, currentActor(s)),
  ]
    .filter(Boolean)
    .join(" ");
let homeVoyage = false;
export function sailingHome(plan) {
  const before = homeVoyage;
  homeVoyage = true;
  try {
    return plan();
  } finally {
    homeVoyage = before;
  }
}
function rawOrdinaryExits(s, place, actor, previous, withGuide) {
  return [
    ...new Set([
      ...baseExits(s, place),
      ...reflectionsFrom(s, place),
      ...crossingExits(
        s,
        place,
        actor,
        sensesFor(s),
        homeVoyage && previous != null && transportPlace(place),
        withGuide,
      ),
      ...transportExits(s, place, previous, actor),
      ...packExits(s, place, actor),
    ]),
  ];
}
function ordinaryExits(s, place, actor, previous, withGuide) {
  return limitedExits(s, place, rawOrdinaryExits(s, place, actor, previous, withGuide));
}
export function exits(s, place, actor = null, previous = null, withGuide = false) {
  return travelExits(s, place, actor, previous, withGuide, carriesTravelLamp(s, actor ?? currentActor(s)));
}

// Keep otherwise open paths in the hand so the player can see why travel waits.
export function visibleExits(s, place, actor, withGuide = false, previous = null) {
  return travelExits(s, place, actor, previous, withGuide, true);
}
function nearestLight(s, from, first, actor) {
  let frontier = [first];
  const seen = new Set([from, first]);
  for (let steps = 1; frontier.length; steps++) {
    const lights = frontier.filter(room => pathIsLit(s, room));
    if (lights.length) return { step: first, steps, lights };
    const next = [];
    for (const room of frontier) {
      if (s.standoffs?.some(fight => fight.location === room)) continue;
      for (const to of travelExits(s, room, actor, null, false, true, false)) {
        if (seen.has(to) || (isWildernessRoom(to) && wildernessDoor(room, to))) continue;
        seen.add(to);
        next.push(to);
      }
    }
    frontier = next;
  }
  return { step: first, steps: Infinity, lights: [] };
}
function nearestLightRoutes(s, here, paths, actor) {
  const routes = paths.map(step => nearestLight(s, here, step, actor));
  const nearest = Math.min(...routes.map(route => route.steps));
  return routes.filter(route => route.lights.length && route.steps === nearest);
}

export function travelLightRoutes(s, actor, steps) {
  const here = s.actors[actor].place;
  if (!steps.length || here === "attic" || !lampNeeded(s, here) || carriesTravelLamp(s, actor)) return [];
  if (expeditionLocksExits(s, here, actor))
    return expeditionLightRoutes(s, actor).filter(route => steps.includes(route.step));
  const lit = steps.filter(step => pathIsLit(s, step));
  if (lit.length || here === "pond") return lit.map(step => ({ step, lights: [step] }));
  // A mirror or enchanted return to the dark shore does not point to a light.
  return nearestLightRoutes(s, here, steps.filter(step => step !== "attic" && step !== "pond"), actor);
}

function unassistedExits(s, here, open, actor) {
  if (!lighting || here === "attic") return open;
  if (transportPlace(here)) return open.filter(to => to === "pond" || isCourse(s, here, to, actor) || pathIsLit(s, to));
  const lit = open.filter(to => {
    if (here !== "station" && to === "attic") return true;
    if (lighting.nightHomes[actor] === to && !controlledByHuman(s, actor)) return true;
    if (to === "pond" && here !== "station" && crossings.some(c => c.from === here && c.to === to)) return true;
    if (here === "station" && (to === "pond" || to === "attic")) return false;
    return pathIsLit(s, to);
  });
  if (lit.length || !lampNeeded(s, here) || here === "pond") return lit;
  return nearestLightRoutes(s, here, open, actor).map(route => route.step);
}
function travelExits(s, place, actor, previous, withGuide, light, allowTrailGate = light || !isNight(s)) {
  if (expeditionLocksExits(s, place, actor)) return [];
  const ways = [...ordinaryExits(s, place, actor, previous, withGuide)];
  // A guardable way, and the way back through it (rules 100).
  for (const to of guardedExits(s, place))
    if (!ways.includes(to)) ways.push(to);
  const usable = (to) =>
    !riverPassage(place, to) && entityActive(s, to) &&
    humanRoomAvailable(s, actor, to) &&
    personalRouteOpen(s, place, to, actor || currentActor(s)) &&
    (carriesCurse(s, actor) || (!guardOf(s, place, to, actor) && !gateHeld(s, place, to, actor)) || homeUnlockedByShade(s, to) || homeUnlockedByShade(s, place));
  const open = limitedExits(s, place, ways.filter(usable));
  const admitted = light ? open : unassistedExits(s, place, open, actor);
  const portal = wayfinderExit(s, place, actor);
  if (portal && usable(portal) && !admitted.includes(portal)) admitted.push(portal);
  if (allowTrailGate) for (const gateTo of wildernessGateExits(s, place, actor || currentActor(s)))
    if (usable(gateTo) && !admitted.includes(gateTo)) admitted.push(gateTo);
  return admitted;
}

// A sealed way (rules 95): a pack route that names its sealed card and the
// quest that opens it, while it is shut from where the traveller stands.
// A guarded way shows the same sealed card while its guard bars it (rules
// 100); what opens it is read from the guard (world/boxes.mjs).
let sealedRoutes = null;
export function sealedWays(s, actor = currentActor(s)) {
  sealedRoutes ??= packDefinitions.flatMap((pack) =>
    (pack.routes || []).filter((r) => r.sealed || isGuardable(r.from, r.to)),
  );
  const here = s.actors[actor]?.place,
    ways = [
      ...sealedRoutes.filter((r) => r.from === here),
      // A guard bars his way from both sides (rules 100).
      ...guardedFrom(here).map((to) => ({ from: here, to })),
      ...(gatePost(here) ? ordinaryExits(s, here, actor).map((to) => ({ from: here, to })) : []),
    ]
      // The card beyond lies shut even while its own conditions fail (rules
      // 133); `exits` still uses `entityActive`, so it cannot be entered.
      .filter((r) => entityShown(s, r.to) && entityActive(s, here));
  if (!ways.length) return [];
  const open = [...visibleExits(s, here, actor), ...riverVoyages(s, here, actor).map(({ target }) => target)],
    seen = new Set();
  return ways
    .filter((r) => !open.includes(r.to))
    .flatMap((r) => {
      const guard = guardOf(s, here, r.to, actor) ?? gateHeld(s, here, r.to, actor);
      if (!guard)
        return r.sealed && sealedRouteCanOpen(s, packIdOf(r.from), r) ? [r] : [];
      // The card beyond a guarded way is locked and gives no quest (rules
      // 102). Talk with him gives his.
      return [{ ...r, sealed: {}, guardedBy: guard }];
    })
    .filter((r) => !seen.has(r.to) && seen.add(r.to));
}
