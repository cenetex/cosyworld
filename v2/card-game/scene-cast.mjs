// Who is in a scene and who speaks after a committed play. These are rules,
// not presentation: the shared speech reducer checks committed reflections
// against this cast, so it belongs to the shared engine while scene staging
// and dialogue wording stay outside it.
import { aetherShade } from "./world/aether.mjs";
import { currentActor, itemPlace } from "./world.mjs";
import { entityActive } from "./pack-registry.mjs";
import { knownActors } from "./want.mjs";
import { heldByHuman } from "./human-cast.mjs";
import { hasTemperament } from "./pack-rules.mjs";
import { restAccomplishment } from "./world/minor-quests.mjs";
import { listenerDeal } from "./world/arcana.mjs";
import { ELYSIUM_MODEL_IDS, isLegacyElysiumSpeech } from "./elysium-models.mjs";
import { memoryOf, memoryWeight, profiles, RECALL_LIMIT } from "./memory.mjs";

const elysiumSpeakers = new Map(ELYSIUM_MODEL_IDS.flatMap((id) =>
  profiles[id] ? [[profiles[id].name, id]] : [],
));

// Residents who arrived at or left the player's place this turn.
export function sceneChanges(world) {
  const here = world.actors[currentActor(world)].place;
  return world.log
    .filter(
      (entry) =>
        entry.turn === world.turn &&
        !entry.generated &&
        entry.actorId &&
        entry.actorId !== currentActor(world) &&
        entityActive(world, entry.actorId) &&
        entry.fromLocationId &&
        entry.locationId !== entry.fromLocationId &&
        (entry.locationId === here || entry.fromLocationId === here) &&
        world.actors[entry.actorId].place === entry.locationId,
    )
    .map((entry) => ({
      actorId: entry.actorId,
      from: entry.fromLocationId,
      to: entry.locationId,
      leaving: entry.fromLocationId === here,
    }));
}

export function recall(world, id, limit = RECALL_LIMIT) {
  let chosen = memoryOf(world, id);
  if (profiles[id]?.kind === "avatar" && world.actors?.[id]) {
    const here = world.actors[id].place;
    const keys = new Set([
      here,
      ...knownActors(world, here),
      ...Object.keys(world.items || {}).filter((item) => itemPlace(world, item) === here),
      world.actors[id].want?.target,
    ].filter((key) => key && key !== id));
    chosen = chosen.filter((r) => keys.has(r.place) || r.mentions.some((m) => keys.has(m)));
  }
  return chosen
    .sort((a, b) => memoryWeight(b) - memoryWeight(a) || b.seq - a.seq)
    .slice(0, limit)
    .sort((a, b) => a.seq - b.seq);
}

export function speechMemories(world, id, { expressions = true } = {}) {
  const selected = recall(world, id);
  const wake = id === currentActor(world) && restingWake(world.log, id, world.turn);
  if (wake?.rest === "long") {
    const deed = restAccomplishment(world, id, wake.turn)?.deed;
    if (deed && !selected.some(entry => entry.seq === deed.seq)) {
      if (selected.length === RECALL_LIMIT) selected.shift();
      selected.push(deed);
    }
  }
  const deeds = selected.map(({ seq, turn, text }) => ({ seq, turn, kind: "event", text }));
  const said = expressions
    ? (world.log || []).filter((e) => e.generated && e.entityId === id && typeof e.text === "string" &&
        !isLegacyElysiumSpeech(elysiumSpeakers.get(e.speaker), e.text)).slice(-2)
      .map((e) => ({ seq: e.seq, turn: e.turn, kind: "expression", text: `${e.speaker}: ${e.text}`.slice(0, 650) }))
    : [];
  return [...deeds, ...said].sort((a, b) => a.seq - b.seq);
}

// The resident who beat the player this turn, when the player came to here.
export function defeatedBy(world, location) {
  const actor = currentActor(world);
  const moved = world.log.findLast(
    (e) =>
      e.turn === world.turn &&
      !e.generated &&
      e.actorId === actor &&
      e.locationId === location &&
      e.fromLocationId &&
      e.fromLocationId !== location &&
      (["retreat", "sent-home"].includes(e.verb) ||
        (!e.verb && /after yielding to/u.test(e.text || ""))),
  );
  const blow =
    moved &&
    world.log.findLast(
      (e) =>
        e.turn === world.turn &&
        e.verb === "attack" &&
        e.targetId === actor &&
        e.seq < moved.seq,
    );
  return blow ? blow.actorId : null;
}

// The log is long; a Wait is recorded among this turn's newest entries.
function waitedThisTurn(world) {
  const actor = currentActor(world);
  for (let i = world.log.length - 1; i >= 0; i--) {
    const entry = world.log[i];
    if (entry.turn !== world.turn) return false;
    if (entry.verb === "wait" && entry.actorId === actor) return entry;
  }
  return false;
}

// A sleeper's waking belongs to its own first scene at or after it: the
// play it woke in, or, when another seat's play woke it, its next play.
export function restingWake(log, actor, turn) {
  const woke = log.findLast(
    (e) => e.actorId === actor && e.woke !== undefined && e.turn <= turn,
  );
  if (
    !woke ||
    (woke.turn < turn &&
      log.some(
        (e) =>
          e.actorId === actor &&
          e.kind === "action" &&
          !e.generated &&
          e.woke === undefined &&
          e.turn >= woke.turn &&
          e.turn < turn,
      ))
  )
    return null;
  return woke;
}

// The scene's place, audience, speakers and the entities it describes.
export function dialogueCast(world, action = null) {
  const location = world.actors[currentActor(world)].place;
  // Earlier opening text could include the authored solution. Keep those lines
  // in the save while grounding this unrevealed scene in observations.
  const beforeFirstLight = Boolean(
    world.opening?.version === 1 && !world.locations.attic.anchored,
  );
  const known = knownActors(world);
  const reader = listenerDeal(world, currentActor(world))?.actorId;
  if (reader) known.push(reader);
  const present = Object.keys(world.actors).filter(
    (id) =>
      known.includes(id) &&
      (id === reader || entityActive(world, id)) &&
      world.actors[id].place === location &&
      (!world.controlledActors?.includes(id) ||
        world.presentActors?.includes(id)),
  );
  const shade = aetherShade(world, currentActor(world));
  if (shade && !present.includes(shade)) present.push(shade);
  const localItems = Object.keys(world.items).filter(
    (id) => entityActive(world, id) && itemPlace(world, id) === location,
  );
  const changes = sceneChanges(world);
  const departing = changes
    .filter((change) => change.leaving)
    .map((change) => change.actorId);
  const awake = (id) => !hasTemperament(id) || world.actors[id].awake;
  const introductions = present.filter(
    (id) =>
      id !== currentActor(world) &&
      awake(id) &&
      world.opening?.met[id] === world.turn,
  );
  const audience = [...new Set([...present, ...departing])];
  const played = world.log.findLast(
    (entry) =>
      entry.turn === world.turn &&
      entry.kind === "action" &&
      entry.actorId === currentActor(world),
  );
  const item = played?.itemId ?? action?.item;
  const focus = localItems.includes(item) ? item : null;
  const target = action?.target || played?.targetId;
  const directPartner =
    audience.includes(target) &&
    target !== currentActor(world) &&
    awake(target);
  const partner = directPartner
    ? target
    : introductions[0] ||
      departing[0] ||
      present.find((id) => id !== currentActor(world) && awake(id));
  const movers = changes.map((change) => change.actorId);
  const chosen = new Set(
    [currentActor(world), partner, ...introductions, ...movers].filter(
      (id) => id && awake(id),
    ),
  );
  // After a defeat only one voice speaks: a resident here, or else the avatar.
  const defeat = defeatedBy(world, location);
  const host =
    defeat && present.find((id) => id !== currentActor(world) && awake(id));
  // Vale responds to every play. Other travellers keep their movement order.
  const speakers = defeat
    ? [host || currentActor(world)]
    : [
        currentActor(world),
        ...[...chosen].filter(
          (id) => id !== currentActor(world) && !movers.includes(id),
        ),
        ...movers.filter((id) => id !== currentActor(world) && chosen.has(id)),
      ].slice(0, 3);
  // Model requests stay bounded as the pack catalog grows. The actual chosen
  // card and every speaker take priority over incidental objects in a room.
  const ids = [
    ...new Set([
      location,
      ...speakers,
      focus,
      target,
      ...audience,
      ...localItems,
    ]),
  ]
    .filter(
      (id) =>
        id &&
        (id === location || audience.includes(id) || localItems.includes(id)),
    )
    .slice(0, 8);
  // Only the avatar who chose to wait turns inward this turn.
  const waited =
    speakers[0] === currentActor(world) &&
    (played?.verb === "wait" ? played : !played && waitedThisTurn(world));
  // Waking from a long rest at a sanctuary brings a dream, in the waking
  // play or the sleeper's own next one.
  const rested =
    speakers[0] === currentActor(world) &&
    restingWake(world.log, currentActor(world), world.turn)?.rest === "long";
  const resting = waited || rested ? currentActor(world) : null;
  const residents = present.filter(
    (id) =>
      id !== currentActor(world) &&
      profiles[id]?.kind === "avatar" &&
      (world.actors[id].sleeping || (hasTemperament(id) && !world.actors[id].awake)) &&
      !heldByHuman(world, id),
  );
  const rest = waited?.rest === "long" || rested ? "long" : null;
  const wake = rest && (waited?.rest === "long"
    ? waited
    : restingWake(world.log, currentActor(world), world.turn));
  return {
    location,
    beforeFirstLight,
    known,
    present,
    localItems,
    changes,
    audience,
    focus,
    played,
    target,
    defeat,
    speakers,
    ids,
    resting,
    residents,
    rest,
    dream: wake?.dream ?? null,
    dreamTurn: wake?.dream ? wake.turn : null,
  };
}
