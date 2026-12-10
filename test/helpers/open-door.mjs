import {
  createWorld,
  currentActor,
  legalActions,
  play,
} from "../../v2/card-game/world.mjs";
import { entityActive, transports } from "../../v2/card-game/pack-registry.mjs";
import { homeOf, worldLife } from "../../v2/card-game/resident-home.mjs";
import { greekTravelTargets, waitForTrail } from "./greek-travel.mjs";
import { needsVoyage, sailTo } from "./voyage.mjs";
import { endStandoff } from "./standoff.mjs";
import { findPerson, RETURN_TURNS } from "./find-person.mjs";
import { gatesAside, openGreekGate, standAside } from "./greek-gate.mjs";
import { funeralJourney } from "./greek-funeral.mjs";
import {
  summonTransport,
  transportPlace,
} from "../../v2/card-game/pack-transport.mjs";
import { errandSkipped, handOver } from "./greek-objects.mjs";
import { THEBES_ARGOS, endWar } from "./greek-wars.mjs";

export const g = (id) =>
  id === "vale" || id.startsWith("greek-") ? id : `greek-${id}`;

export const OPEN_DOOR_LOCKS = {
  "greek-aethra": { item: "greek-oil-flask", at: "greek-eleusis" },
  "greek-adrastus": { item: "greek-olive-branch", at: "greek-eleusis" },
  "greek-argive-mother": { item: "greek-ash-urn", at: "greek-eleusis" },
  "greek-iphis": { item: "greek-ash-urn", at: "greek-eleusis" },
  "greek-household-witness": { item: "greek-ash-urn", at: "greek-eleusis" },
};
export const OPEN_DOOR_KEYS = [
  "greek-olive-branch",
  "greek-oil-flask",
  "greek-ash-urn",
  "greek-wheat",
  "greek-bread",
];
export const OPEN_DOOR_CAST = [
  ...Object.keys(OPEN_DOOR_LOCKS),
  "greek-quay-host",
  "greek-ismene",
  "greek-rhapsode",
  "greek-market-neighbor",
];

export function greekStart({ full = false } = {}) {
  const world = createWorld(
    full ? { packScopes: { "greek-drama": "full" } } : {},
  );
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = "greek-courtyard";
  world.actors.vale.visited.push("pond", "greek-harbor", "greek-courtyard");
  world.items.lamp.lit = false;
  if (world.items.lamp.holder === "vale")
    world.items.lamp.holder = "greek-courtyard";
  return world;
}

export function traveler(world = greekStart()) {
  const t = {
    s: world,
    start: world.turn,
    get turns() {
      return t.s.turn - t.start;
    },
    act(kind, fields = {}) {
      t.s = endStandoff(t.s);
      if (errandSkipped(t.s, kind, fields.item)) {
        t.s = handOver(t.s, fields.item);
        return t;
      }
      if (t.s.actors[fields.target] && kind !== "move" && kind !== "accompany")
        t.s = findPerson(t.s, fields.target);
      t.s = standAside(t.s, kind, fields);
      if (kind === "move" || kind === "accompany") {
        const together = kind === "accompany";
        t.s = waitForTrail(t.s, together ? fields.destination : fields.target, together ? fields.target : null);
        standAside(t.s, kind, fields);
      }
      const action = legalActions(t.s).find(
        (a) =>
          a.kind === kind &&
          !a.guards &&
          (kind !== "wait" || !a.sleep) &&
          Object.entries(fields).every(([key, value]) => a[key] === value),
      );
      if (!action)
        throw new Error(
          `No ${kind} ${JSON.stringify(fields)} at ${t.s.actors.vale.place}, turn ${t.s.turn}`,
        );
      const result = play(t.s, action, t.s.revision);
      if (!result.ok) throw new Error(result.error);
      t.s = result.state;
      return t;
    },
    move(...places) {
      for (const place of places)
        for (const target of greekTravelTargets(
          t.s.actors.vale.place,
          g(place),
          gatesAside(t.s),
        )) {
          if (needsVoyage(t.s, currentActor(t.s), target))
            t.s = sailTo(t.s, target);
          else if (transportPlace(target))
            t.s = playOpenDoor(t.s, "move", { target });
          else t.act("move", { target });
        }
      return t;
    },
    take: (item) => t.act("take", { item: g(item) }),
    drop: (item) =>
      t.act("drop", { item: g(item), target: t.s.actors.vale.place }),
    give: (item, to) => t.act("give", { item: g(item), target: g(to) }),
    trade: (item, to, receive) =>
      t.act("trade", { item: g(item), receive: g(receive) }),
    talk(who) {
      t.act("talk", { target: g(who) });
      return legalActions(t.s).some((a) => a.kind === "accept" && a.target === g(who))
        ? t.act("accept", { target: g(who) })
        : t;
    },
    walkWith(who, ...places) {
      for (const place of places)
        for (const destination of greekTravelTargets(
          t.s.actors.vale.place,
          g(place),
          gatesAside(t.s),
        ))
          t.act("accompany", { target: g(who), destination });
      return t;
    },
    waitFor(who, limit = RETURN_TURNS) {
      const id = g(who);
      const ready = () =>
        t.s.actors[id].place === t.s.actors.vale.place &&
        !t.s.actors[id].sleeping &&
        entityActive(t.s, id);
      for (let i = 0; i < limit && !ready(); i++) t.act("wait");
      if (!ready()) throw new Error(`${id} never came to ${t.s.actors.vale.place}`);
      return t;
    },
    creonWrit: () => creonWrit(t),
    waitForDeparture(who, place) {
      const life = worldLife.on;
      worldLife.on = true;
      try {
        for (let n = 0; n < 32 && t.s.actors[g(who)].place === g(place); n++) t.act("wait");
        if (t.s.actors[g(who)].place === g(place)) throw new Error(`${who} never left ${place}`);
        return t;
      } finally {
        worldLife.on = life;
      }
    },
    bring(who, place) {
      t.s = findPerson(t.s, g(who));
      for (const destination of greekTravelTargets(
        t.s.actors.vale.place,
        g(place),
        t.s,
      )) {
        if (t.s.actors.vale.place === g(place)) break;
        t.act("accompany", { target: g(who), destination });
        if (t.s.actors.vale.place !== destination) break;
      }
      return t;
    },
    atHome(who, limit = RETURN_TURNS) {
      return t.meetAt(who, homeOf(g(who), t.s), limit);
    },
    meetAt(who, place, limit = RETURN_TURNS) {
      const still = worldLife.on;
      worldLife.on = true;
      try {
        if (t.s.actors.vale.place !== g(place)) t.move(place);
        return t.waitFor(who, limit);
      } finally {
        worldLife.on = still;
      }
    },
    hands: () =>
      Object.keys(t.s.items)
        .filter((id) => t.s.items[id].holder === "vale")
        .sort(),
    fork: () => traveler(structuredClone(t.s)),
  };
  return t;
}

export function playGreek(world, kind, fields = {}) {
  if (
    kind === "move" &&
    Object.keys(fields).join() === "target" &&
    needsVoyage(world, currentActor(world), fields.target)
  )
    return sailTo(world, fields.target);
  return traveler(world).act(kind, fields).s;
}

export function landRoad(t = traveler()) {
  t.move("courtyard").take("wine-skin");
  t.move("gate").give("wine-skin", "guard");
  const still = worldLife.on;
  worldLife.on = true;
  try {
    for (let i = 0; i < 8 && t.s.actors["greek-guard"].place === "greek-gate"; i++)
      t.act("wait");
  } finally {
    worldLife.on = still;
  }
  t.take("shovel");
  t.move("courtyard").take("oil-flask");
  t.s.items.cloth.holder = "vale";
  return t;
}

export function seaRoad(t = traveler()) {
  t.move("well").take("water-jar");
  t.move("courtyard").give("water-jar", "baker").take("bread");
  t.take("oil-flask").take("wine-skin");
  t.move("harbor").give("bread", "shipmaster");
  t.give("wine-skin", "shipmaster");
  t.move("road-thebes", "courtyard", "well", "palace", "sanctuary");
  t.take("figs");
  t.move("palace", "well", "courtyard", "road-thebes", "harbor");
  t.give("figs", "shipmaster");
  return provisionsFromMyrto(t).move("ship").drop("provisions").move("piraeus");
}

export function provisionsFromMyrto(t) {
  if (!holds(t.s, "shipmaster", "greek-provisions")) return t.take("provisions");
  for (
    let i = 0;
    i < 72 && t.s.actors["greek-shipmaster"].want?.target === "greek-provisions";
    i++
  )
    t.act("wait");
  t.act("ask", { target: "greek-shipmaster", item: "greek-provisions" });
  return t.move("harbor");
}

const awakeAt = (s, id, place) =>
  s.actors[id].place === place && !s.actors[id].sleeping;

export function creonWrit(t) {
  const still = worldLife.on;
  worldLife.on = true;
  try {
    for (let i = 0; i < 6 && !holds(t.s, "vale", "greek-creon-writ"); i++) {
      t.bring("ismene", "palace");
      if (!awakeAt(t.s, "greek-creon", "greek-palace")) t.bring("creon", "palace");
      if (
        awakeAt(t.s, "greek-ismene", "greek-palace") &&
        awakeAt(t.s, "greek-creon", "greek-palace") &&
        holds(t.s, "ismene", "greek-household-token")
      )
        t.talk("creon");
      else if (awakeAt(t.s, "greek-creon", "greek-palace") && !awakeAt(t.s, "greek-ismene", "greek-palace"))
        t.meetAt("ismene", "palace");
      else if (!awakeAt(t.s, "greek-creon", "greek-palace"))
        t.atHome("creon");
      else t.act("wait");
    }
  } finally {
    worldLife.on = still;
  }
  return t;
}

export function burial(t) {
  if (t.s.actors["greek-antigone"].place === "greek-gate") {
    t.move("gate");
    t.s.actors["greek-antigone"].trust.vale = Math.max(2, t.s.actors["greek-antigone"].trust.vale);
    t.act("accompany", { target: "greek-antigone", destination: "greek-battlefield" });
  } else t.move("battlefield");
  for (
    let i = 0;
    i < 48 &&
    !legalActions(t.s).some(
      (a) => a.kind === "talk" && a.target === "greek-polynices-shade",
    );
    i++
  )
    t.act("wait");
  t.talk("polynices-shade").move("polynices-hollow");
  for (const item of ["greek-oil-flask", "cloth", "greek-shovel"]) {
    try {
      t.waitFor("antigone");
    } catch {
      openGreekGate(t.s);
      t.s.actors["greek-antigone"].place = t.s.actors.vale.place;
      t.waitFor("antigone");
    }
    t.act("give", { item, target: "greek-antigone" });
  }
  return t;
}

export const whereIs = (s, id) => s.items[id].holder;
export const holds = (s, who, id) => s.items[id].holder === g(who);
export const satisfied = (s, who) => s.actors[g(who)].metTurn !== undefined;


export const OPEN_DOOR_PLACES = [
  "greek-athens",
  "greek-piraeus",
  "greek-colonus",
  "greek-eleusis",
];
export function openDoorAction(world, kind, fields = {}) {
  const action = legalActions(world).find(
    (a) =>
      a.kind === kind &&
      Object.entries(fields).every(([key, value]) => a[key] === value),
  );
  if (!action)
    throw new Error(`Missing Greek action: ${kind} ${JSON.stringify(fields)}`);
  return action;
}
export function playOpenDoor(world, kind, fields = {}) {
  const ship =
    kind === "move" &&
    Object.keys(transports).find((id) => transports[id].place === fields.target);
  if (ship)
    for (
      let wait = 0;
      wait < 32 &&
      !legalActions(world).some(
        (a) => a.kind === "move" && a.target === fields.target,
      );
      wait++
    ) {
      if (world.transports[ship].dock !== world.actors.vale.place)
        summonTransport(world, ship, world.actors.vale.place);
      world = playGreek(world, "wait");
    }
  return playGreek(standAside(world, kind, fields), kind, fields);
}
export const openDoorWalk = (world, ...places) =>
  traveler(world).move(...places).s;

let buried;
export function openDoorStart({ rumours = false } = {}) {
  buried ||= funeralJourney().buried;
  let world = structuredClone(buried);
  if (rumours) world.packs["greek-drama"].scope = "full";
  openGreekGate(world);
  world = openDoorWalk(world, "courtyard");
  if (world.items.lamp.holder === "vale")
    world = playGreek(world, "drop", {
      item: "lamp",
      target: "greek-courtyard",
    });
  return world;
}

export function theseusBough(t) {
  t.s = endWar(t.s, THEBES_ARGOS);
  return t
    .move("eleusis")
    .take("olive-branch")
    .move("athens")
    .waitFor("theseus");
}

let plea;
export function openSeas() {
  if (!plea) {
    const t = traveler(openDoorStart());
    theseusBough(t).drop("olive-branch");
    plea = t.s;
  }
  return structuredClone(plea);
}
