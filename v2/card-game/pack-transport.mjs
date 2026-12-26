import {
  controlledByHuman,
  humanAvatar,
  humanRoomAvailable,
} from "./human-cast.mjs";
import {
  transports,
  crossings,
  entityActive,
  entityShown,
  packPlaces,
  packPeople,
  conditionsMet,
} from "./pack-registry.mjs";
import { seaLaneBlockedByGrudge } from "./world/mythic-odyssey.mjs";

// A voyage takes one world round along authored lanes between docks.
export const TRANSPORT_VERSION = 3;
// Route search from aboard considers the whole voyage beyond the current course cards.
export const VOYAGE = "@voyage";
const PHASES = ["docked", "course", "sea", "arrived"];
const atBerth = (state) => state.phase === "docked" || state.phase === "arrived";

const shipAt = (place) =>
  Object.entries(transports).find(([, t]) => t.place === place) || null;
export const transportPlace = (place) => Boolean(shipAt(place));

// Every active rider shares the ship’s voyage. An actor aboard whose
// conditions do not yet hold (a resident authored aboard before his story
// reaches him) or a human who left the table is not a rider: he does not
// hold the ship, call it, or sail it.
export const passengers = (s, id) =>
  Object.entries(s.actors)
    .filter(
      ([actor, a]) =>
        a.place === transports[id].place && entityActive(s, actor),
    )
    .map(([, a]) => a);
const passengerIds = (s, id) =>
  Object.entries(s.actors)
    .filter(
      ([actor, a]) =>
        a.place === transports[id].place && entityActive(s, actor),
    )
    .map(([actor]) => actor)
    .sort();

// Two-way lanes unless an authored lane is one-way. Order follows the pack.
export function lanesFrom(t, dock) {
  const out = [];
  for (const lane of t.lanes || []) {
    if (lane.from === dock) out.push(lane.to);
    else if (lane.to === dock && !lane.oneWay) out.push(lane.from);
  }
  return [...new Set(out)];
}
// Each traveller knows their own sea edges, which walking routes cannot follow.

export const seaEdge = (from, to) => [`sea:${from}`, `sea:${to}`];
export const laneOfEdge = ([from, to]) =>
  from?.startsWith("sea:") && to?.startsWith("sea:")
    ? [from.slice(4), to.slice(4)]
    : null;
// Built on first use: the pack registry finishes loading after this module.
let tables = null;
function laneTables() {
  if (tables) return tables;
  const all = Object.values(transports);
  tables = {
    edges: all.flatMap((t) =>
      t.docks.flatMap((dock) =>
        lanesFrom(t, dock).map((to) => seaEdge(dock, to)),
      ),
    ),
    ports: new Set(all.flatMap((t) => t.docks.map(regionOf))),
    shipmasters: new Set(all.map((t) => t.shipmaster).filter(Boolean)),
  };
  return tables;
}
export const laneEdges = () => laneTables().edges;
const regionOf = (dock) => packPlaces[dock]?.packId ?? null;
// A world without a port of its own lives on the hub's shore.
const homeOf = (actor) => {
  const pack = packPeople[actor]?.packId ?? null;
  return laneTables().ports.has(pack) ? pack : null;
};
// A dock opened by a story (Myrto's invitation) teaches its lanes to all.
const storyDock = (s, dock) =>
  Boolean(packPlaces[dock]?.requires?.length) && entityActive(s, dock);
export function knowsLane(s, actor, from, to) {
  // No one in particular, or a shipmaster, knows every lane of the ship.
  if (!actor || laneTables().shipmasters.has(actor)) return true;
  const home = homeOf(actor);
  if (regionOf(from) === home || regionOf(to) === home) return true;
  const a = `sea:${from}`,
    b = `sea:${to}`;
  if ((s.routeKnowledge?.[actor] || []).some(([x, y]) => x === a && y === b))
    return true;
  return storyDock(s, from) || storyDock(s, to);
}
export const knowsLaneFrom = (s, id, dock, actor) =>
  !actor ||
  lanesFrom(transports[id], dock).some(
    (to) => entityActive(s, to) && knowsLane(s, actor, dock, to),
  );
// Sailing a lane, or hearing it, saves it both ways when it is two-way.
export function learnLane(s, actor, from, to) {
  const t = Object.values(transports).find((t) =>
    lanesFrom(t, from).includes(to),
  );
  if (!t || !s.actors[actor]) return false;
  const edges = [seaEdge(from, to)];
  if (lanesFrom(t, to).includes(from)) edges.push(seaEdge(to, from));
  const key = ([x, y]) => `${x}>${y}`;
  const known = new Map(
    (s.routeKnowledge?.[actor] || []).map((edge) => [key(edge), edge]),
  );
  const before = known.size;
  for (const edge of edges) known.set(key(edge), edge);
  if (known.size === before) return false;
  s.routeKnowledge ??= {};
  s.routeKnowledge[actor] = [...known.values()].sort((x, y) =>
    key(x).localeCompare(key(y)),
  );
  return true;
}
// The authored lane a ship sails from one dock to another, or null.
export const laneBetween = (t, from, to) =>
  (t.lanes || []).find(
    (lane) =>
      (lane.from === from && lane.to === to) ||
      (!lane.oneWay && lane.from === to && lane.to === from),
  ) ?? null;
const laneGate = (t, from, to) => laneBetween(t, from, to)?.opensWith ?? null;
// The authored conditions that open a gated lane, or null.
export const laneConditions = (from, to) =>
  Object.values(transports)
    .map((t) => laneGate(t, from, to))
    .find(Boolean) ?? null;
const availableLanes = (s, t, dock, actor, emptyRecall = false) =>
  lanesFrom(t, dock).filter((to) => {
    if (!entityActive(s, to)) return false;
    const lane = laneBetween(t, dock, to);
    return lane?.opensWith
      ? (emptyRecall && lane.emptyRecall === true) ||
          conditionsMet(s, t.packId, lane.opensWith)
      : knowsLane(s, actor, dock, to);
  });
const openLanes = (s, t, dock, actor, emptyRecall) =>
  availableLanes(s, t, dock, actor, emptyRecall).filter((to) => !seaLaneBlockedByGrudge(s, actor, dock, to));

export function grudgeLockedCourses(s, place, actor) {
  if (!s.mythic?.odyssey?.grudges?.[actor]?.length) return [];
  const found = shipAt(place);
  if (!found) return [];
  const [id, t] = found, state = read(s, id);
  if (!atBerth(state)) return [];
  return availableLanes(s, t, state.dock, actor).filter((to) => seaLaneBlockedByGrudge(s, actor, state.dock, to));
}

// A gated lane marked `sealed`, shut from the dock where the ship lies, shows
// its port as a locked card to a traveller aboard; what opens it is read from
// its gate (rules 102, 133).
export function shutLanes(s, place) {
  const found = shipAt(place);
  if (!found) return [];
  const [id, t] = found,
    state = read(s, id);
  if (!atBerth(state)) return [];
  return (t.lanes || [])
    .filter(
      (lane) =>
        lane.sealed &&
        lane.from === state.dock &&
        entityShown(s, lane.to) &&
        !conditionsMet(s, t.packId, lane.opensWith),
    )
    .map((lane) => ({ to: lane.to }));
}
// A ship's berth is reachable while some active port shares an open lane
// with it. Any place that is not a berth answers true.
export function berthOpen(s, place) {
  const ships = Object.values(transports).filter((t) =>
    t.docks.includes(place),
  );
  return (
    !ships.length ||
    ships.some((t) =>
      t.docks.some((from) => {
        if (from === place || !lanesFrom(t, from).includes(place)) return false;
        const gate = laneGate(t, from, place);
        return (
          entityActive(s, from) && (!gate || conditionsMet(s, t.packId, gate))
        );
      }),
    )
  );
}

// Shortest open lane path between two docks, or null.
export function lanePath(
  s,
  id,
  from,
  to,
  actor = null,
  { emptyRecall = false } = {},
) {
  const t = transports[id];
  const queue = [[from]],
    seen = new Set([from]);
  for (let i = 0; i < queue.length; i++) {
    const path = queue[i];
    if (path.at(-1) === to) return path;
    for (const next of openLanes(s, t, path.at(-1), actor, emptyRecall)) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([...path, next]);
    }
  }
  return null;
}
function laneReach(s, id, from, actor = null) {
  const t = transports[id];
  const seen = new Set([from]),
    queue = [from];
  for (let i = 0; i < queue.length; i++)
    for (const next of openLanes(s, t, queue[i], actor))
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
  return queue.slice(1);
}

// Released rule bundles wrote version 2 ships. Reads see them as version 3;
// a change to the ship writes the version 3 record first.
const read = (s, id) => {
  const state = s.transports?.[id];
  return state?.version === 2 ? upgradeTransportState(s, id, state) : state;
};
const own = (s, id) => (s.transports[id] = read(s, id));

const freshState = (dock, turn = 0) => ({
  version: TRANSPORT_VERSION,
  phase: "docked",
  dock,
  destination: null,
  riders: [],
  since: turn,
  recall: null,
});

export function installTransports(s) {
  s.transports ??= {};
  for (const [id, t] of Object.entries(transports))
    s.transports[id] ??= freshState(t.at, s.turn || 0);
}

// An unlocked crossing unlocks the whole vessel, including its return shore.
export function transportUnlocked(s, id) {
  const locks = crossings.filter((c) => c.transport === id && c.unlockWhen);
  return !locks.length || locks.some((c) => s.crossings[c.id].discovered);
}

// The dock where the ship lies now. A ship at sea has none.
export const shipDock = (s, id) =>
  read(s, id)?.phase === "sea" ? null : (read(s, id)?.dock ?? null);
export const shipAtSea = (s, id) => read(s, id)?.phase === "sea";

function settleEmpty(state, turn) {
  Object.assign(state, {
    phase: "docked",
    dock: state.recall || state.dock,
    destination: null,
    riders: [],
    since: turn,
    recall: null,
  });
}

// An unlocked crossing calls an empty ship at once. A ship with people aboard
// keeps its voyage and answers the call when it is empty.
export function summonTransport(s, id, dock) {
  const state = own(s, id);
  if (passengers(s, id).length) state.recall = dock;
  else {
    state.recall = dock;
    settleEmpty(state, s.turn || 0);
  }
}

const humanAboard = (s, t) =>
  Object.entries(s.actors).some(
    ([who, a]) => a.place === t.place && controlledByHuman(s, who),
  );
const playerAvatar = (s, who) =>
  controlledByHuman(s, who) || Boolean(humanAvatar(who));

// Arrived riders can disembark, as can players until they set a course.
export function canDisembark(s, id, actor) {
  const state = read(s, id);
  if (!atBerth(state) || s.actors[actor]?.place !== transports[id].place)
    return false;
  return state.riders.includes(actor) || controlledByHuman(s, actor);
}

export const canLandWith = (s, id, actor, other) =>
  canDisembark(s, id, other) ||
  (packPeople[other]?.place !== transports[id].place && canDisembark(s, id, actor));

// The dock's open lanes give course cards, and residents defer to humans aboard.
export function courseOptions(s, id, actor = null) {
  const t = transports[id],
    state = read(s, id);
  if (!atBerth(state)) return [];
  if (actor && s.actors[actor]?.place !== t.place) return [];
  if (actor && !controlledByHuman(s, actor) && humanAboard(s, t)) return [];
  return openLanes(s, t, state.dock, actor);
}

export function isCourse(s, from, to, actor = null) {
  const found = shipAt(from);
  if (!found) return false;
  const [id, t] = found;
  const state = read(s, id);
  return (
    atBerth(state) &&
    to !== state.dock &&
    openLanes(s, t, state.dock, actor).includes(to)
  );
}

export function setCourse(s, from, to) {
  const found = shipAt(from);
  if (!found) return null;
  const state = own(s, found[0]);
  Object.assign(state, {
    phase: "course",
    destination: to,
    riders: [],
    since: s.turn,
  });
  return found[0];
}

// The first lane step toward a dock the planner wants to reach by sea.
export function courseToward(s, place, target, actor = null) {
  const found = shipAt(place);
  if (!found) return null;
  const dock = read(s, found[0]).dock;
  // Back to the port it left: sail out on the first lane and return. A
  // resident sails nowhere for its own dock; it waits to go ashore.
  if (dock === target)
    return actor && !playerAvatar(s, actor)
      ? null
      : (openLanes(s, found[1], dock, actor)[0] ?? null);
  return lanePath(s, found[0], dock, target, actor)?.[1] ?? null;
}

const transportName = (t) => packPlaces[t.place].name;
const berthsAt = (s, place) =>
  Object.entries(transports).filter(([id, t]) =>
    t.docks.includes(place) && transportUnlocked(s, id) &&
    entityActive(s, t.place) && entityActive(s, place),
  );

function callPath(s, id, place, turn) {
  const state = read(s, id);
  if (
    !transportUnlocked(s, id) ||
    state.phase !== "docked" ||
    state.dock === place ||
    (state.since === turn && turn > 0) ||
    passengers(s, id).length
  )
    return null;
  return lanePath(s, id, state.dock, place, null, { emptyRecall: true });
}

const approachText = (name, remaining) =>
  `${name} is ${remaining} sea ${remaining === 1 ? "leg" : "legs"} away.`;

export function transportWait(s, action) {
  if (!controlledByHuman(s, action.actor)) return action;
  const place = s.actors[action.actor].place;
  const berth = berthsAt(s, place).find(([id]) =>
    callPath(s, id, place, s.turn + 1),
  );
  return berth
    ? { ...action, label: "Wait", waitingForShip: berth[0] }
    : action;
}

// An empty docked ship comes one lane closer to a human waiting at a port.
export function waitForTransport(s, place, actor, log = null) {
  if (!controlledByHuman(s, actor)) return;
  callTransport(s, place, false, (t, remaining) => {
    const name = transportName(t);
    const text = remaining
      ? approachText(name, remaining)
      : `${name} has reached the berth.`;
    log?.(text, place);
  });
}

// A traveller waiting to board brings the empty ship one lane closer. The
// ship moves at most one lane in a world round, however many people wait.
// A resident's call never takes the ship away from a human at its dock.
export function callTransport(s, place, resident = false, onApproach = null) {
  for (const [id, t] of Object.entries(transports)) {
    if (!t.docks.includes(place)) continue;
    const state = own(s, id);
    if (
      resident && Object.entries(s.actors).some(
        ([who, a]) => a.place === state.dock && controlledByHuman(s, who),
      )
    )
      continue;
    const path = callPath(s, id, place, s.turn);
    if (!path) continue;
    Object.assign(state, { dock: path[1], since: s.turn });
    onApproach?.(t, path.length - 2);
  }
}

export function transportArrival(s, actor) {
  if (controlledByHuman(s, actor)) return null;
  const found = Object.entries(transports).find(
    ([, t]) => t.place === s.actors[actor]?.place,
  );
  if (!found) return null;
  return canDisembark(s, found[0], actor) ? read(s, found[0]).dock : null;
}

const pruneRiders = (s, id) => {
  const aboard = new Set(passengerIds(s, id));
  const state = own(s, id);
  state.riders = state.riders.filter((a) => aboard.has(a));
};

// Boarding keeps the ship at its harbour. A disembark at the arrival port
// leaves the ship there for everyone still aboard.
export function moveTransport(s, from, to) {
  for (const [id, t] of Object.entries(transports)) {
    const state = own(s, id);
    if (to === t.place) {
      if (state.phase === "docked" || state.phase === "arrived")
        state.since = s.turn;
    } else if (from === t.place) {
      pruneRiders(s, id);
      if (!passengers(s, id).length) {
        if (state.phase !== "sea") settleEmpty(state, s.turn);
      } else if (state.phase === "arrived" && !state.riders.length)
        state.phase = "docked";
    }
  }
}

// A ship whose dock leaves the world puts in at its home port and everyone
// aboard goes ashore there; things aboard stay aboard.
export function sendShipHome(s, id) {
  const t = transports[id],
    state = own(s, id),
    from = state.dock,
    ashore = [];
  // A player the home port has no room for stays aboard (rules 98).
  for (const actor of passengerIds(s, id))
    if (humanRoomAvailable(s, actor, t.at)) {
      s.actors[actor].place = t.at;
      ashore.push(actor);
    }
  Object.assign(state, {
    phase: "docked",
    dock: t.at,
    destination: null,
    riders: [],
    since: s.turn,
  });
  if (state.recall && !entityActive(s, state.recall)) state.recall = null;
  if (state.recall) settleEmpty(state, s.turn);
  return { id, kind: "home", from, dock: t.at, ashore };
}

// End of a world round: a set course casts off and a ship at sea arrives.
export function sailTransports(s) {
  const events = [];
  for (const id of Object.keys(transports)) {
    const state = own(s, id);
    pruneRiders(s, id);
    const aboard = passengerIds(s, id);
    if (state.phase === "sea") {
      const from = state.dock;
      // Everyone who sailed the lane now knows it.
      for (const actor of aboard)
        learnLane(s, actor, state.dock, state.destination);
      Object.assign(state, {
        dock: state.destination,
        destination: null,
        phase: "arrived",
        since: s.turn,
      });
      // Who is aboard is read again at the dock: a resident whose card opens
      // on this arrival (a `ship_at` appearance) is aboard too, and steps
      // ashore like the others. Those who sailed are in this list as before.
      const arrived = passengerIds(s, id);
      Object.assign(state, {
        riders: arrived,
        phase: arrived.length ? "arrived" : "docked",
      });
      if (!arrived.length && state.recall) settleEmpty(state, s.turn);
      events.push({
        id,
        kind: "arrive",
        from,
        dock: state.dock,
        riders: arrived,
      });
    } else if (state.phase === "course") {
      if (!aboard.length) settleEmpty(state, s.turn);
      else {
        Object.assign(state, { phase: "sea", since: s.turn });
        events.push({
          id,
          kind: "sail",
          from: state.dock,
          to: state.destination,
        });
      }
    } else if (state.phase === "arrived" && !state.riders.length)
      state.phase = "docked";
  }
  return events;
}

// Card exits aboard are the Disembark port when available and the course cards.
// A planner (previous set) looks through the ship to every dock it can reach.
export function transportExits(s, place, previous = null, actor = null) {
  const found = shipAt(place);
  if (!found) return [];
  const [id, t] = found,
    state = read(s, id);
  // Someone ashore, or no one in particular, sees where the ship can reach.
  const aboard = actor && s.actors[actor]?.place === t.place;
  if ((previous !== null && previous !== undefined) || !aboard) {
    if (t.docks.includes(previous)) return laneReach(s, id, previous, actor);
    const from =
      state.phase === "sea" || state.phase === "course"
        ? state.destination
        : state.dock;
    return [
      ...(state.phase === "sea" ||
      state.phase === "course" ||
      canDisembark(s, id, actor)
        ? [from]
        : []),
      ...laneReach(s, id, from, actor),
    ].filter((dock, i, all) => all.indexOf(dock) === i);
  }
  return [
    ...(canDisembark(s, id, actor) ? [state.dock] : []),
    ...courseOptions(s, id, actor),
  ];
}

export function transportCrossing(s, from, to) {
  for (const [id, t] of Object.entries(transports)) {
    if (to === t.place && t.docks.includes(from)) {
      const c = crossings.find((c) => c.transport === id && c.from === from);
      return { ...c, to, travel: "aboard" };
    }
    if (from === t.place && t.docks.includes(to)) {
      const state = read(s, id);
      if (!atBerth(state) || state.dock !== to) continue;
      const c = crossings.find((c) => c.transport === id && c.from === to);
      return { ...c, from, to, travel: "from the ship" };
    }
  }
  return null;
}

// Talk and the place card describe where the ship is.
export function transportScenery(s, place, nameOf) {
  const found = shipAt(place);
  if (!found) {
    return berthsAt(s, place).map(([id, t]) => {
      const state = read(s, id), name = transportName(t);
      if (!atBerth(state)) return `${name} is underway and cannot answer a call.`;
      if (state.dock === place)
        return state.phase === "arrived"
          ? `${name} has arrived at the berth.`
          : `${name} is at the berth.`;
      if (passengers(s, id).length)
        return `${name} has passengers aboard and cannot answer a call.`;
      const path = callPath(s, id, place, s.turn + 1);
      return path
        ? `${approachText(name, path.length - 1)} Wait here to bring it closer.`
        : `${name} cannot be called from this berth right now.`;
    });
  }
  const state = read(s, found[0]);
  if (state.phase === "sea")
    return [`The ship is at sea, bound for ${nameOf(state.destination)}.`];
  if (state.phase === "course")
    return [`The ship has set its course for ${nameOf(state.destination)}.`];
  if (state.phase === "arrived")
    return [`The ship has arrived at ${nameOf(state.dock)}.`];
  return [`The ship is docked at ${nameOf(state.dock)}.`];
}

const whole = (n) => Number.isSafeInteger(n) && n >= 0;

export function validTransports(s) {
  const saved = s.transports;
  if (
    !saved ||
    Array.isArray(saved) ||
    Object.keys(saved).sort().join() !== Object.keys(transports).sort().join()
  )
    return false;
  return Object.entries(transports).every(([id, t]) => {
    const state = saved[id];
    if (
      !state ||
      Object.keys(state).sort().join() !==
        "destination,dock,phase,recall,riders,since,version" ||
      state.version !== TRANSPORT_VERSION ||
      !PHASES.includes(state.phase) ||
      !t.docks.includes(state.dock) ||
      !whole(state.since) ||
      state.since > (s.turn ?? 0) ||
      !Array.isArray(state.riders) ||
      new Set(state.riders).size !== state.riders.length ||
      state.riders.some((a) => !s.actors[a]) ||
      (state.recall !== null && !t.docks.includes(state.recall))
    )
      return false;
    const aboard = passengers(s, id).length;
    if (!aboard && state.recall !== null && state.phase !== "sea") return false;
    if (state.phase === "docked")
      return state.destination === null && !state.riders.length;
    if (state.phase === "arrived")
      // A switched-off pack's ship keeps its sleeping crew (pack-toggle.mjs).
      return (
        state.destination === null && (aboard > 0 || state.riders.length > 0)
      );
    return (
      !state.riders.length &&
      lanesFrom(t, state.dock).includes(state.destination) &&
      (state.phase === "sea" || aboard > 0)
    );
  });
}

// Version 2 ships sailed any dock in one play. An occupied ship that had not
// landed waits docked for a course; one that had landed has arrived.
export function upgradeTransportState(s, id, state) {
  const aboard = passengerIds(s, id);
  const arrived = aboard.length > 0 && state.dock === state.destination;
  return {
    version: TRANSPORT_VERSION,
    phase: arrived ? "arrived" : "docked",
    dock: state.dock,
    destination: null,
    riders: arrived ? aboard : [],
    since: s.turn || 0,
    recall: aboard.length ? state.recall : null,
  };
}
