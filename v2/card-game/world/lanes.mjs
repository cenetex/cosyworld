// Lane facts and the ships that tell them, split out of world.mjs (#1390).
import {
  transports,
  entityActive,
  packDefinitions,
  conditionsMet,
} from "../pack-registry.mjs";
import {
  laneEdges,
  laneOfEdge,
  knowsLane,
  laneConditions,
  laneBetween,
  lanesFrom,
  learnLane,
} from "../pack-transport.mjs";
import { nameOf } from "./catalog.mjs";
import { knowsFact } from "../knowledge.mjs";

export const atPort = (s, actor) =>
  Object.values(transports).some(
    (t) =>
      t.place === s.actors[actor].place ||
      t.docks.includes(s.actors[actor].place),
  );

const scyllaShoreCourses = {
  "greek-story-sophocles-philoctetes-first": ["greek-pagasae", "greek-thrace"],
  "greek-story-euripides-hecuba-first": ["greek-lemnos", "greek-tauris"],
};

export const scyllaGuide = (actor) =>
  transports["greek-scylla"]?.shipmaster === actor ||
  Object.hasOwn(scyllaShoreCourses, actor);

export function scyllaDirections(world, speaker, listener) {
  const ship = transports["greek-scylla"];
  const from = world.actors[speaker]?.place;
  if (!ship?.docks.includes(from) || !entityActive(world, from))
    return null;
  const shoreCourses = scyllaShoreCourses[speaker];
  const to = lanesFrom(ship, from).find((to) =>
    (speaker === ship.shipmaster || shoreCourses?.includes(to)) &&
    entityActive(world, to) &&
    knowsLane(world, speaker, from, to) &&
    !knowsLane(world, listener, from, to) &&
    conditionsMet(world, ship.packId, laneBetween(ship, from, to).opensWith),
  );
  return to ? laneFact(from, to) : null;
}

export function shipmasterDirections(world, speaker, listener) {
  const from = world.actors[speaker]?.place;
  if (!from || scyllaGuide(speaker) || world.actors[listener]?.place !== from) return null;
  const ship = Object.values(transports).find(t => t.shipmaster === speaker && t.docks.includes(from));
  if (!ship || !entityActive(world, from)) return null;
  const to = lanesFrom(ship, from).find(id => entityActive(world, id) &&
    knowsLane(world, speaker, from, id) && !knowsLane(world, listener, from, id) &&
    !knowsFact(world, listener, `lane:${from}>${id}`));
  return to ? laneFact(from, to) : null;
}

// A lane the speaker knows and the listener does not, nearest first.
export function laneToTell(s, speaker, listener) {
  const here = s.actors[speaker].place;
  const ship = Object.entries(transports).find(([, t]) => t.place === here);
  const near = ship ? s.transports[ship[0]].dock : here;
  const lanes = laneEdges()
    .map(laneOfEdge)
    .filter(
      ([from, to]) =>
        entityActive(s, from) &&
        entityActive(s, to) &&
        knowsLane(s, speaker, from, to) &&
        !knowsLane(s, listener, from, to),
    )
    .sort(
      ([a, b], [c, d]) =>
        Number(c === near || d === near) - Number(a === near || b === near),
    );
  return lanes.length ? laneFact(...lanes[0]) : null;
}
// Talk context: the lanes a person at a port knows from it. Narration only.
export function laneTalkFacts(s, actor) {
  if (!s.actors[actor] || !atPort(s, actor)) return [];
  const here = s.actors[actor].place;
  const ship = Object.entries(transports).find(([, t]) => t.place === here);
  const near = ship ? s.transports[ship[0]].dock : here;
  const known = laneEdges()
    .map(laneOfEdge)
    .filter(
      ([from, to]) =>
        from === near && entityActive(s, to) && knowsLane(s, actor, from, to),
    )
    .map(([, to]) => nameOf(to));
  const facts = known.length
    ? [`I know ships sail from ${nameOf(near)} to ${known.join(" and ")}.`]
    : [`I know of no ship lane from ${nameOf(near)}.`];
  if (actor === transports["greek-ship"]?.shipmaster && here === "greek-harbor" &&
      s.packs?.["greek-drama"]?.flags?.["greek-ajax-open"]) {
    facts.push("For Pagasae, take the inland road toward Thebes on foot. The Scylla sails from Pagasae to Lemnos. No ship sails from this harbor to Pagasae.");
  }
  return facts;
}
// A gated lane is told with its condition; telling it never opens it. A
// named thing is told by name; a world's things as "something from there",
// or by the world's short name when it is one of several choices.
const worldName = (pack) =>
  packDefinitions.find((p) => p.id === pack)?.name.split(":")[0] ?? "there";
const needOf = (c, choice = false) =>
  c.kind === "any"
    ? [...new Set(c.conditions.map((r) => needOf(r, true)))].join(" or ")
    : c.item
      ? nameOf(c.item)
      : c.home
        ? `something from ${nameOf(c.home)}`
        : choice && c.pack
        ? `something from ${worldName(c.pack)}`
        : "something from there";
const laneNeed = (gate) =>
  [...new Set(gate.map((c) => needOf(c)))].join(" and ");
export const laneFact = (from, to) => {
  const gate = laneConditions(from, to);
  return {
    id: `lane:${from}>${to}`,
    text: gate
      ? `Ships for ${nameOf(to)} leave from ${nameOf(from)} only with ${laneNeed(gate)} aboard.`
      : `Ships for ${nameOf(to)} leave from ${nameOf(from)}.`,
  };
};
export const laneFactText = (id) => {
  const [from, to] = id.startsWith("lane:") ? id.slice(5).split(">") : [];
  return from &&
    to &&
    laneEdges().some(([a, b]) => a === `sea:${from}` && b === `sea:${to}`)
    ? laneFact(from, to).text
    : null;
};

// A resident who keeps a ship's berth tells a traveller who knows no lane
// from it an open lane from that berth, so someone who walked to the quay
// can board once the ship comes.
export function tellBerthLane(s, speaker, listener, home) {
  const here = s.actors[speaker]?.place;
  if (!here || here !== home) return null;
  for (const [id, t] of Object.entries(transports)) {
    if (!t.docks.includes(here)) continue;
    const lanes = lanesFrom(t, here).filter((to) => entityActive(s, to));
    if (lanes.some((to) => knowsLane(s, listener, here, to))) continue;
    const to = lanes.find((to) => knowsLane(s, speaker, here, to) &&
      conditionsMet(s, t.packId, laneBetween(t, here, to).opensWith));
    if (to && learnLane(s, listener, here, to)) return laneFact(here, to);
  }
  return null;
}
