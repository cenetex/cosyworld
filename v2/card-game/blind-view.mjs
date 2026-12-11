import { currentActor, fateTraits, heldItem, nameOf, places } from "./rules.mjs";

export const unknownSight = { path: "Unknown path", person: "Unknown person", item: "Unknown item" };
const substitute = { path: "an unknown place", person: "someone", item: "something" };
const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clearSight = { kind: () => null, text: (text) => text, key: "" };

function talkPartner(world, actor, here) {
  let incoming = null;
  for (let index = world.log.length - 1; index >= 0; index--) {
    const entry = world.log[index];
    if (entry.turn < world.turn) break;
    if (entry.generated || entry.kind !== "action" || entry.verb !== "talk" || entry.locationId !== here) continue;
    if (entry.actorId === actor && world.actors[entry.targetId]?.place === here) return entry.targetId;
    if (entry.targetId === actor && world.actors[entry.actorId]?.place === here) incoming = entry.actorId;
  }
  return incoming;
}

function anonymousText(world, kind, displayName) {
  const aliases = new Map(), recognized = new Set();
  for (const ids of [Object.keys(world.actors), Object.keys(world.items), Object.keys(places)]) {
    for (const id of ids) {
      const type = kind(id);
      for (const raw of new Set([nameOf(id), displayName(id)])) {
        const label = raw?.trim().replace(/^the /i, "").toLowerCase();
        if (!label) continue;
        if (type) aliases.set(label, substitute[type]);
        else recognized.add(label);
      }
    }
  }
  for (const label of recognized) aliases.delete(label);
  if (!aliases.size) return clearSight.text;
  const names = [...aliases.keys()].sort((a, b) => b.length - a.length).map(escape);
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:(?:the|an?) +)??(${names.join("|")})(?![\\p{L}\\p{N}_])`,
    "giu",
  );
  return (text) => text?.replace(pattern, (match, label, index) => {
    const word = aliases.get(label.toLowerCase());
    return /(?:^|[.!?])\s*$/u.test(text.slice(0, index)) && /^[A-Z]/.test(match)
      ? word[0].toUpperCase() + word.slice(1) : word;
  }) ?? text;
}

export function blindSight(world, actor = currentActor(world), displayName = nameOf) {
  if (!fateTraits(world, actor).senses?.includes("blind")) return clearSight;
  const here = world.actors[actor].place;
  const held = heldItem(world, actor);
  const partner = talkPartner(world, actor, here);
  function kind(id) {
    if (!id || id === actor || id === here || id === held || id === partner) return null;
    if (Object.hasOwn(world.actors, id)) return "person";
    if (Object.hasOwn(world.items, id)) return "item";
    return Object.hasOwn(places, id) ? "path" : null;
  }
  let read;
  return {
    kind,
    text: (text) => (read ??= anonymousText(world, kind, displayName))(text),
    key: [actor, here, partner, held].join(":"),
  };
}

export function createBlindView(getWorld, displayName) {
  let previous, revision, picked, actor, view;
  function read() {
    const world = getWorld(), viewer = currentActor(world);
    const hand = world.actors[viewer]?.heldItem;
    if (world !== previous || world.revision !== revision || viewer !== actor || hand !== picked) {
      view = blindSight(world, viewer, displayName);
      previous = world;
      revision = world.revision;
      picked = hand;
      actor = viewer;
    }
    return view;
  }
  return {
    sightKind: (id) => read().kind(id),
    sightText: (text) => read().text(text),
    sightKey: () => read().key,
  };
}
