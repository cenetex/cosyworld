import { validLearning } from "./learning.mjs";
import { isArcanum } from "./world/arcana-record.mjs";
import baseProfiles from "./entity-profiles.json" with { type: "json" };
import { packProfiles } from "./pack-registry.mjs";

export const profiles = { ...baseProfiles, ...packProfiles };
export const newMemories = () =>
  Object.fromEntries(Object.keys(profiles).map((id) => [id, { text: null, turn: null }]));

export const PLACE_MEMORY_LIMIT = 24;
export const RECENT_PLACE_DEEDS = 8;
export const RECALL_LIMIT = 6;
const MENTION_LIMIT = 24;
const WITNESS_LIMIT = 128;
const TEXT_LIMIT = 650;
const LANDMARK_VERBS = ["give", "trade", "threaten", "attack", "accompany", "choose", "want_met"];
const PLACE_MEMORY_KEYS = ["seq", "turn", "verb", "text", "mentions", "witnesses", "landmark", "private"];
const savedId = (id) => typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/.test(id);

const isDeed = (entry) =>
  !entry.generated && (entry.consequence || entry.verb === "want_met" ||
    (entry.kind === "action" && (entry.verb !== "wait" || !!entry.rest)));

function witnessesOf(world, entry) {
  const ids = entry.consequence
    ? entry.witnesses || []
    : [entry.actorId, entry.targetId, entry.receiveId, entry.entityId, ...(entry.witnesses || []), ...(entry.cast || [])];
  return [...new Set(ids)].filter((id) =>
    profiles[id]?.kind === "avatar" &&
    (entry.actorId === id || !world.controlledActors?.includes(id) || world.presentActors?.includes(id)),
  ).slice(0, WITNESS_LIMIT);
}

function mentionsOf(entry) {
  const ids = [entry.actorId, entry.targetId, entry.itemId, entry.receiveId, entry.ownerId, entry.entityId,
    entry.fromLocationId, entry.destinationId,
    ...(entry.consequence ? [] : [...(entry.cast || []), ...(entry.items || []).map((item) => item.id)])];
  return [...new Set(ids)].filter((id) => profiles[id] && id !== entry.locationId).slice(0, MENTION_LIMIT);
}

export function rememberEvent(world, entry) {
  const place = entry.locationId;
  if (!isDeed(entry) || profiles[place]?.kind !== "location" ||
    !Number.isSafeInteger(entry.seq) || entry.seq < 1) return;
  const witnesses = witnessesOf(world, entry);
  if (!witnesses.length) return;
  world.placeMemory ??= {};
  const records = (world.placeMemory[place] ??= []);
  if (records.some((r) => r.seq === entry.seq)) return;
  records.push({
    seq: entry.seq,
    turn: entry.turn,
    verb: savedId(entry.verb) ? entry.verb : null,
    text: `${entry.speaker}: ${entry.text}`.slice(0, TEXT_LIMIT),
    mentions: mentionsOf(entry),
    witnesses,
    landmark: !!entry.consequence || LANDMARK_VERBS.includes(entry.verb),
    private: !!entry.consequence,
  });
  trimPlace(records);
}

export const memoryWeight = (r) => (r.landmark ? 2 : r.verb === "move" ? 0 : 1);
export function trimPlace(records) {
  while (records.length > PLACE_MEMORY_LIMIT) {
    const older = records.slice(0, -RECENT_PLACE_DEEDS);
    const lightest = Math.min(...older.map(memoryWeight));
    records.splice(older.findIndex((r) => memoryWeight(r) === lightest), 1);
  }
  return records;
}

const placeRecords = (world) =>
  Object.entries(world.placeMemory || {}).flatMap(([place, records]) =>
    records.map((r) => ({ ...r, place })));
export const witnessedBy = (world, id) =>
  placeRecords(world).filter((r) => r.witnesses.includes(id));
export function memoryOf(world, id) {
  const kind = profiles[id]?.kind;
  if (kind === "avatar") return witnessedBy(world, id);
  const open = placeRecords(world).filter((r) => !r.private);
  if (kind === "location") return open.filter((r) => r.place === id || r.mentions.includes(id));
  return open.filter((r) => r.mentions.includes(id));
}

export function forgetWitness(world, id) {
  for (const records of Object.values(world.placeMemory || {}))
    for (const r of records) r.witnesses = r.witnesses.filter((w) => w !== id);
  for (const [place, records] of Object.entries(world.placeMemory || {})) {
    world.placeMemory[place] = records.filter((r) => r.witnesses.length);
    if (!world.placeMemory[place].length) delete world.placeMemory[place];
  }
}

const validRecord = (world, r) =>
  r && typeof r === "object" && !Array.isArray(r) &&
  Object.keys(r).length === PLACE_MEMORY_KEYS.length && PLACE_MEMORY_KEYS.every((key) => Object.hasOwn(r, key)) &&
  Number.isSafeInteger(r.seq) && r.seq > 0 && r.seq <= world.eventSeq &&
  Number.isSafeInteger(r.turn) && r.turn >= 0 && r.turn <= world.turn &&
  typeof r.text === "string" && r.text.trim().length > 0 && r.text.length <= TEXT_LIMIT &&
  !/[\u0000-\u001f\u007f]/u.test(r.text) &&
  Array.isArray(r.mentions) && r.mentions.length <= MENTION_LIMIT && r.mentions.every(savedId) &&
  new Set(r.mentions).size === r.mentions.length &&
  Array.isArray(r.witnesses) && r.witnesses.length > 0 && r.witnesses.length <= WITNESS_LIMIT &&
  r.witnesses.every(savedId) && new Set(r.witnesses).size === r.witnesses.length &&
  (r.verb === null || savedId(r.verb)) &&
  typeof r.landmark === "boolean" && typeof r.private === "boolean";

export function validPlaceMemory(world) {
  const memory = world.placeMemory;
  if (memory === undefined) return true;
  return memory !== null && typeof memory === "object" && !Array.isArray(memory) &&
    Object.entries(memory).every(([place, records]) =>
      savedId(place) && Array.isArray(records) && records.length > 0 &&
      records.length <= PLACE_MEMORY_LIMIT &&
      records.every((r, i) => validRecord(world, r) && (!i || records[i - 1].seq < r.seq)));
}

const LEGACY_MEMORY_KEYS = ["events", "landmarks", "seen", "subjects"];
export function upgradePlaceMemory(world) {
  if (!world?.memories || typeof world.memories !== "object") return;
  const legacy = Object.values(world.memories).some((m) =>
    m && LEGACY_MEMORY_KEYS.some((key) => Object.hasOwn(m, key)));
  for (const memory of Object.values(world.memories))
    if (memory && typeof memory === "object")
      for (const key of LEGACY_MEMORY_KEYS) delete memory[key];
  if (legacy || world.placeMemory === undefined) {
    world.placeMemory = {};
    for (const entry of Array.isArray(world.log) ? world.log : [])
      if (entry && typeof entry === "object") rememberEvent(world, entry);
  }
  if (!world.placeMemory || typeof world.placeMemory !== "object" || Array.isArray(world.placeMemory))
    world.placeMemory = {};
  for (const [place, records] of Object.entries(world.placeMemory)) {
    const kept = (Array.isArray(records) ? records : [])
      .filter((r) => validRecord(world, r))
      .sort((a, b) => a.seq - b.seq)
      .filter((r, i, all) => !i || all[i - 1].seq !== r.seq);
    trimPlace(kept);
    if (savedId(place) && kept.length) world.placeMemory[place] = kept;
    else delete world.placeMemory[place];
  }
}

export const dreamAt = (world, id, turn) =>
  world?.memories?.[id]?.innerLife?.dreams?.find((dream) => dream.turn === turn);

export function storeDream(world, id, turn, dream) {
  const memory = world.memories[id];
  memory.innerLife ??= { persona: null, thoughts: [], dreams: [] };
  const dreams = memory.innerLife.dreams;
  memory.innerLife.dreams = [
    ...dreams.filter((entry) => entry.turn !== turn),
    { turn, ...dreamAt(world, id, turn), ...dream },
  ].sort((a, b) => a.turn - b.turn).slice(-4);
}

export function validInnerLife(life, turn) {
  if (life === undefined || life === null) return true;
  const text = (value, limit) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= limit &&
    !/[\u0000-\u001f\u007f]/u.test(value);
  return (
    typeof life === "object" &&
    !Array.isArray(life) &&
    Object.keys(life).every((key) =>
      ["persona", "thoughts", "dreams"].includes(key),
    ) &&
    (life.persona === null || text(life.persona, 600)) &&
    [life.thoughts, life.dreams].every(
      (moments) =>
        Array.isArray(moments) &&
        moments.length <= 4 &&
        moments.every(
          (m, index) =>
            m &&
            Number.isSafeInteger(m.turn) &&
            m.turn >= 0 &&
            m.turn <= turn &&
            (moments === life.dreams
              ? (m.card === undefined || isArcanum(m.card)) &&
                (text(m.text, 400) || (m.card !== undefined && m.text === null))
              : text(m.text, 400)) &&
            (index === 0 || moments[index - 1].turn < m.turn),
        ),
    )
  );
}

// Fixed at load; validation runs on every play, so these are built once.
const profileKeys = Object.keys(profiles).sort().join();
export function validMemories(world) {
  if (
    !world.memories ||
    Object.keys(world.memories).sort().join() !== profileKeys ||
    !validPlaceMemory(world)
  )
    return false;
  return Object.entries(world.memories).every(([id, memory]) =>
    memory && typeof memory === "object" && !Array.isArray(memory) &&
    validInnerLife(memory.innerLife, world.turn) &&
    validLearning(world, id, memory.learning, profiles) &&
    validReflections(world, id, memory.reflections) &&
    (profiles[id].kind === "avatar" || memory.innerLife == null) &&
    (memory.text === null ||
      (typeof memory.text === "string" && memory.text.trim() && memory.text.length <= 400)) &&
    (memory.turn === null ||
      (Number.isSafeInteger(memory.turn) && memory.turn >= 0 && memory.turn <= world.turn)) &&
    (memory.model === undefined ||
      (typeof memory.model === "string" && memory.model.length <= 160)));
}

// Keep the evidence and earlier persona beside each accepted revision.
function validReflections(world, id, history) {
  if (history === undefined) return true;
  const text = (s, max) =>
    typeof s === "string" &&
    s.trim() &&
    s.length <= max &&
    !/[\u0000-\u001f\u007f]/u.test(s);
  return (
    profiles[id].kind === "avatar" &&
    Array.isArray(history) &&
    history.length <= 4 &&
    (!history.length ||
      (world.memories[id].innerLife?.persona === history.at(-1).persona &&
        world.memories[id].innerLife?.thoughts.at(-1)?.text ===
          history.at(-1).thought)) &&
    history.every(
      (r, i) =>
        r &&
        Number.isSafeInteger(r.turn) &&
        r.turn > 0 &&
        r.turn <= world.turn &&
        (!i || history[i - 1].turn < r.turn) &&
        (r.previousPersona === null || text(r.previousPersona, 600)) &&
        text(r.persona, 600) &&
        text(r.thought, 400) &&
        (r.dream === null || text(r.dream, 400)) &&
        Array.isArray(r.sources) &&
        r.sources.length > 0 &&
        r.sources.length <= 6 &&
        r.sources.every(
          (e, j) =>
            Number.isSafeInteger(e.seq) &&
            e.seq > 0 &&
            e.seq <= world.eventSeq &&
            (!j || r.sources[j - 1].seq < e.seq) &&
            Number.isSafeInteger(e.turn) &&
            e.turn >= 0 &&
            e.turn <= r.turn &&
            text(e.text, 650) &&
            witnessedBy(world, id)
              .filter((saved) => saved.seq === e.seq)
              .every((saved) => saved.turn === e.turn && saved.text === e.text),
        ) &&
        r.models &&
        ["thought", "persona"].every((k) => text(r.models[k], 160)) &&
        Object.entries(r.models).every(
          ([k, v]) =>
            ["thought", "persona", "dream"].includes(k) && text(v, 160),
        ),
    )
  );
}
