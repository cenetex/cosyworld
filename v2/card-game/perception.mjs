// Select what this speaker notices from the committed scene. The server supplies the wording.
import { exits, itemPlace, entityActive, fateTraits, packPeople, knownActors, placeLightSource } from "./rules.mjs";
import { waySaid } from "./branch-ways.mjs";
import { found } from "./world/found.mjs";

// The play itself is the conversation, or nothing happened.
const QUIET = new Set(["wait", "talk"]);

// Who a speaker addresses, as the server reads it: the actor answers the
// first other speaker; everyone else answers the actor.
export function listenerOf(speakers, id, actor) {
  if (!speakers.includes(id)) return null;
  if (id !== actor && speakers.includes(actor)) return actor;
  return speakers.find((other) => other !== id) || null;
}

function involvement(entry, id, listener, wanted) {
  if (QUIET.has(entry.verb)) return 0;
  // My own trip is said as my arrival or leaving.
  if (
    entry.actorId === id &&
    entry.fromLocationId &&
    entry.fromLocationId !== entry.locationId
  )
    return 0;
  if ([entry.actorId, entry.targetId].includes(id)) return 4;
  if (listener && [entry.actorId, entry.targetId].includes(listener)) return 3;
  if (wanted.includes(entry.itemId)) return 2;
  return 1;
}

// The two of this moment's events that most involve me, best first.
function changes(entries, id, listener, wanted) {
  return entries
    .map((entry, index) => ({
      index,
      score: involvement(entry, id, listener, wanted),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, 2)
    .map(({ index }) => index);
}

// My latest arrival here, until I first speak here, compared with the
// time before: the first visit, or one person or thing that has come or
// gone since. A trimmed log cannot tell a first visit.
function arrival(world, id, present, here) {
  if (world.actors[id].place !== here) return null;
  const arrived = world.log.findLast(
    (e) =>
      !e.generated &&
      e.locationId === here &&
      e.fromLocationId &&
      e.fromLocationId !== here &&
      (e.actorId === id ||
        (e.verb === "accompany" && e.accepted && e.targetId === id)),
  );
  if (
    !arrived ||
    world.log.some(
      (e) =>
        e.seq > arrived.seq &&
        e.generated &&
        e.actorId === id &&
        e.locationId === here,
    )
  )
    return null;
  const last = world.log.findLast(
    (e) => e.seq < arrived.seq && e.locationId === here && e.cast?.includes(id),
  );
  if (!last) {
    return arrived.turn === world.turn && world.log[0]?.seq === 1 ? { first: true } : null;
  }
  const ground = (items) =>
    items.filter((item) => item.holder === here).map((item) => item.id);
  const then = [...last.cast, ...ground(last.items || [])];
  const now = [
    ...present,
    ...Object.keys(world.items).filter(
      (item) => world.items[item].holder === here && entityActive(world, item),
    ),
  ];
  const others = (ids) => ids.filter((other) => other !== id);
  const gone = others(then).find(
    (other) =>
      !now.includes(other) && (world.actors[other] || world.items[other]),
  );
  const came = others(now).find((other) => !then.includes(other));
  return gone ? { gone } : came ? { came } : {};
}

export function portalGlimpse(world, speaker, here = world.actors[speaker]?.place, covered) {
  const observer = world.actors[speaker];
  if (!observer || observer.place !== here || observer.sleeping || observer.awake === false ||
      (fateTraits(world, speaker).senses ?? packPeople[speaker]?.senses)?.includes("blind")) return [];
  const rooms = placeLightSource.openDoorways(world, here, speaker, covered);
  if (!rooms.length) return [];
  return knownActors(world).filter(id => {
    const actor = world.actors[id];
    return rooms.includes(actor.place) && !actor.sleeping && actor.awake !== false &&
      !actor.fate && !covered?.(id) && found(world, speaker, id);
  });
}

function sighting(world, id, of) {
  const seen = world.log.findLast((e) => e.locationId && e.witnesses?.includes(id) &&
    (e.witnesses.includes(of) || e.items?.some((item) => item.id === of)));
  return seen && (seen.fromLocationId || seen.locationId);
}

export function perception(world, id, cast) {
  const { speakers, entries, actor, present, desire, location } = cast;
  const listener = listenerOf(speakers, id, actor);
  const here = world.actors[id].place;
  const glimpse = !desire?.location && desire?.avatars?.length &&
    portalGlimpse(world, id, here, cast.isCovered).find(other => desire.avatars.includes(other));
  const toward = desire?.location || (glimpse && world.actors[glimpse].place);
  const pull =
    toward && exits(world, here, id).includes(toward) && waySaid(world, id, toward)
      ? toward
      : null;
  const wanted = (desire?.items || []).filter(
    (item) => itemPlace(world, item) === here,
  );
  const of = desire?.avatars?.[0] ?? desire?.items?.[0];
  const there = of && (world.actors[of]?.place ?? itemPlace(world, of));
  const at = there && there !== here && sighting(world, id, of);
  return {
    changes: changes(entries, id, listener, wanted),
    arrival: arrival(world, id, present, location),
    ...(pull ? { pull } : {}),
    ...(at && at !== here && at !== pull ? { seen: { of, at } } : {}),
  };
}
