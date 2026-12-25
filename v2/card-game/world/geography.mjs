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
import { arriveAt, gateHeld, gatePost } from "../gate-presence.mjs";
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
import { factOf, withReads } from "./reads.mjs";
import { advance, approachTrail, returnTrail, sheltered } from "./return-trail.mjs";
import { expeditionLightRoutes, expeditionLocksExits, isWildernessRoom, wildernessDoor, wildernessGateExits, wildernessScenery } from "./wilderness.mjs";
import { isHeldAtPlace } from "./mythic-odyssey.mjs";
import { mazeBlocksExit } from "./mythic-labyrinth.mjs";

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
function roadTrail(s, actor, here) {
  return approachTrail(s, actor, here, room => {
    const ways = travelExits(s, room, actor, null, false, true, false);
    const portal = wayfinderExit(s, room, actor);
    return ways.filter(to => to !== portal && !(isWildernessRoom(to) && wildernessDoor(room, to)));
  });
}

export function arriveByRoad(s, actor, from, to) {
  if (from === to) return;
  const traveler = s.actors[actor];
  if (sheltered(s, to)) delete traveler.returnTrail;
  else {
    let trail = sheltered(s, from) ? [from] : returnTrail(s, actor, from);
    if (!sheltered(s, trail[0]) && lampNeeded(s, from) && !carriesTravelLamp(s, actor)) {
      const escape = roadTrail(s, actor, from);
      if (to === escape.at(-2)) trail = escape;
    }
    traveler.returnTrail = advance([...trail], to);
  }
  arriveAt(traveler, from, to);
}

function retreatRoute(s, here, open, actor) {
  if (here === "pond") {
    const back = returnTrail(s, actor, here).at(-2);
    if (!back || back === "attic")
      return open.includes("station") ? { step: "station", lights: ["station"] } : null;
  }
  const trail = roadTrail(s, actor, here);
  const step = trail.at(-2);
  if (!open.includes(step) || trail.slice(1, -1).some(room => s.standoffs?.some(f => f.location === room))) return null;
  return { step, lights: sheltered(s, trail[0]) ? [trail[0]] : [] };
}

export function travelLightRoutes(s, actor, steps) {
  const here = s.actors[actor].place;
  if (!steps.length || here === "attic" || !lampNeeded(s, here) || carriesTravelLamp(s, actor)) return [];
  if (expeditionLocksExits(s, here, actor))
    return expeditionLightRoutes(s, actor).filter(route => steps.includes(route.step));
  if (here === "pond" && !isNight(s))
    return steps.filter(to => pathIsLit(s, to)).map(step => ({ step, lights: [step] }));
  const route = retreatRoute(s, here, visibleExits(s, here, actor), actor);
  return route?.lights.length && steps.includes(route.step) ? [route] : [];
}

function unassistedExits(s, here, open, actor) {
  if (!lighting || here === "attic") return open;
  if (transportPlace(here)) return open.filter(to => to === "pond" || isCourse(s, here, to, actor) || pathIsLit(s, to));
  if (lampNeeded(s, here) && (here !== "pond" || isNight(s))) {
    const route = retreatRoute(s, here, open, actor ?? currentActor(s));
    return route ? [route.step] : [];
  }
  return open.filter(to => {
    if (here !== "station" && to === "attic") return true;
    if (lighting.nightHomes[actor] === to && !controlledByHuman(s, actor)) return true;
    if (to === "pond" && here !== "station" && crossings.some(c => c.from === here && c.to === to)) return true;
    if (here === "station" && (to === "pond" || to === "attic")) return false;
    return pathIsLit(s, to);
  });
}
function travelExits(s, place, actor, previous, withGuide, light, allowTrailGate = light || !isNight(s)) {
  const key = `${place}|${actor}|${previous}|${withGuide}|${light}|${allowTrailGate}|${homeVoyage}`;
  return withReads(() => factOf(s, "exits", key, () =>
    readTravelExits(s, place, actor, previous, withGuide, light, allowTrailGate))).slice();
}
function readTravelExits(s, place, actor, previous, withGuide, light, allowTrailGate) {
  if (expeditionLocksExits(s, place, actor) || (actor && isHeldAtPlace(s, place, actor))) return [];
  const ways = [...ordinaryExits(s, place, actor, previous, withGuide)];
  // A guardable way, and the way back through it (rules 100).
  for (const to of guardedExits(s, place))
    if (!ways.includes(to)) ways.push(to);
  const usable = (to) =>
    !riverPassage(place, to) && entityActive(s, to) &&
    !(actor && mazeBlocksExit(s, place, to, actor)) &&
    humanRoomAvailable(s, actor, to) &&
    personalRouteOpen(s, place, to, actor || currentActor(s)) &&
    (carriesCurse(s, actor) || (!guardOf(s, place, to, actor) && !gateHeld(s, place, to, actor)) || homeUnlockedByShade(s, to) || homeUnlockedByShade(s, place));
  const open = limitedExits(s, place, ways.filter(usable));
  if (!light && !allowTrailGate && lampNeeded(s, place)) {
    const back = returnTrail(s, actor ?? currentActor(s), place).at(-2);
    if (back && !open.includes(back) && wildernessGateExits(s, place, actor ?? currentActor(s)).includes(back) && usable(back)) open.push(back);
  }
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
