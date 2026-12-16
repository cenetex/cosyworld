import { isLegacyElysiumLine } from "./elysium-models.mjs";
import { nativeDisclosure, safeId } from "./knowledge.mjs";
import { validLearning } from "./learning.mjs";
import { isArcanum } from "./world/arcana-record.mjs";
import baseProfiles from "./entity-profiles.json" with { type: "json" };
import { packProfiles } from "./pack-registry.mjs";

export const profiles = { ...baseProfiles, ...packProfiles };
export const newMemories = () =>
  Object.fromEntries(Object.keys(profiles).map((id) => [id, { text: null, turn: null }]));

export const PLACE_MEMORY_LIMIT = 24;
export const RECENT_PLACE_DEEDS = 8;
const PLACE_DIALOGUE_LIMIT = 16;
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

// A saved marker can name a clue only when the recorded fact supports it.
function disclosureOf(world, entry, audience) {
  const id = entry.disclosedFactId;
  const fact = safeId(id) && world.knowledge?.facts?.[id];
  if (!fact) return null;
  if (!entry.generated) return fact.text === entry.text ? id : null;
  return audience.some((actor) => {
    const memory = world.knowledge.known?.[actor]?.[id];
    return memory?.kind === "heard" && memory.teller === entry.actorId && memory.learnedTurn === entry.turn;
  }) ? id : null;
}

// Keep the audience at the time words were spoken. A disclosure can be
// private even when other characters appear in the room's cast.
function rememberDialogue(world, entry, places, recoverShared = false) {
  if (entry?.kind !== "dialogue" || entry.silent || entry.migration ||
    (!entry.generated && !nativeDisclosure(entry)) ||
    profiles[entry.locationId]?.kind !== "location" || isLegacyElysiumLine(entry) ||
    (entry.generated && dreamAt(world, entry.actorId, entry.turn)?.card)) return;
  const audience = entry.witnesses ?? entry.cast;
  if (!Array.isArray(audience)) return;
  let hearers = audience.filter((id) => profiles[id]?.kind === "avatar");
  if (recoverShared) {
    // A released seat can have old log lines but no lived memory of that
    // turn. Its surviving witness record confirms the avatar still knows it.
    const records = world.placeMemory?.[entry.locationId];
    if (!Array.isArray(records)) return;
    hearers = hearers.filter((id) => records.some((r) => r?.turn === entry.turn && Array.isArray(r.witnesses) && r.witnesses.includes(id)));
  }
  const line = {
    seq: entry.seq, turn: entry.turn, actorId: entry.actorId, text: entry.text,
    generated: !!entry.generated, witnesses: [...new Set(hearers)].slice(0, WITNESS_LIMIT),
  };
  const factId = disclosureOf(world, entry, line.witnesses);
  if (factId) line.disclosedFactId = factId;
  if (!validDialogue(world, line)) return;
  const records = (places[entry.locationId] ??= []);
  if (records.some((r) => r.seq === entry.seq)) return;
  records.push(line);
  if (records.length > PLACE_DIALOGUE_LIMIT) records.shift();
}

function dialogueFromLog(world) {
  const places = {};
  for (const entry of Array.isArray(world.log) ? world.log : [])
    rememberDialogue(world, entry, places, world.sharedVersion === 1);
  return places;
}

export function witnessedDialogue(world, actor) {
  // Older shared projections may still expose just the committed log.
  const places = world.placeDialogue ?? dialogueFromLog(world);
  return Object.entries(places).flatMap(([place, records]) =>
    records.filter((line) => line.witnesses.includes(actor))
      .map((line) => ({ ...line, place, kind: "dialogue", witnesses: [actor] })));
}

function validDialogue(world, line) {
  return line && typeof line === "object" &&
    Object.keys(line).length === (line.disclosedFactId === undefined ? 6 : 7) &&
    (line.disclosedFactId === undefined || safeId(line.disclosedFactId)) &&
    profiles[line.actorId]?.kind === "avatar" && typeof line.generated === "boolean" &&
    Number.isSafeInteger(line.seq) && line.seq > 0 && line.seq <= world.eventSeq &&
    Number.isSafeInteger(line.turn) && line.turn >= 0 && line.turn <= world.turn &&
    typeof line.text === "string" && !!line.text.trim() && line.text.length <= 600 &&
    !/[\u0000-\u001f\u007f]/u.test(line.text) && !/^(?:…|\.{3})$/u.test(line.text.trim()) &&
    Array.isArray(line.witnesses) && line.witnesses.length > 0 && line.witnesses.length <= WITNESS_LIMIT &&
    new Set(line.witnesses).size === line.witnesses.length &&
    line.witnesses.every((id) => profiles[id]?.kind === "avatar");
}

export function rememberEvent(world, entry) {
  if (entry.kind === "dialogue") rememberDialogue(world, entry, world.placeDialogue ??= {});
  rememberDeed(world, entry);
}

function exampleOf(e) {
  if (e.kind !== "action" || e.generated || !e.actorId) return;
  if (e.verb === "give" && e.targetId && e.accepted === true && !e.handover)
    return [e.actorId, e.targetId];
  if (e.verb === "eat" && (e.sharedWithIds?.length || (e.targetId && e.accepted === true)))
    return [e.actorId];
}

function rememberDeed(world, entry) {
  const place = entry.locationId;
  if (!isDeed(entry) || profiles[place]?.kind !== "location" ||
    !Number.isSafeInteger(entry.seq) || entry.seq < 1) return;
  const witnesses = witnessesOf(world, entry);
  if (!witnesses.length) return;
  world.placeMemory ??= {};
  const records = (world.placeMemory[place] ??= []);
  if (records.some((r) => r.seq === entry.seq)) return;
  const example = exampleOf(entry);
  records.push({
    ...(example && { example }),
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
  for (const places of [world.placeMemory, world.placeDialogue]) {
    for (const [place, records] of Object.entries(places || {})) {
      for (const r of records) r.witnesses = r.witnesses.filter((w) => w !== id);
      places[place] = records.filter((r) => r.witnesses.length);
      if (!places[place].length) delete places[place];
    }
  }
}

function validExample(world, record) {
  const { example, verb, seq, mentions } = record;
  if (example === undefined) return true;
  if (!Array.isArray(example) || !["give", "eat"].includes(verb) ||
      example.length !== (verb === "give" ? 2 : 1) ||
      !example.every((id, i) => profiles[id]?.kind === "avatar" && mentions[i] === id)) return false;
  const event = world.log.find(e => e.seq === seq);
  return !event || (event.verb === verb && exampleOf(event)?.join() === example.join());
}

const validRecord = (world, r) =>
  r && typeof r === "object" && !Array.isArray(r) &&
  Object.keys(r).length === PLACE_MEMORY_KEYS.length + Number(Object.hasOwn(r, "example")) && PLACE_MEMORY_KEYS.every((key) => Object.hasOwn(r, key)) &&
  Number.isSafeInteger(r.seq) && r.seq > 0 && r.seq <= world.eventSeq &&
  Number.isSafeInteger(r.turn) && r.turn >= 0 && r.turn <= world.turn &&
  typeof r.text === "string" && r.text.trim().length > 0 && r.text.length <= TEXT_LIMIT &&
  !/[\u0000-\u001f\u007f]/u.test(r.text) &&
  Array.isArray(r.mentions) && r.mentions.length <= MENTION_LIMIT && r.mentions.every(savedId) &&
  new Set(r.mentions).size === r.mentions.length && validExample(world, r) &&
  Array.isArray(r.witnesses) && r.witnesses.length > 0 && r.witnesses.length <= WITNESS_LIMIT &&
  r.witnesses.every(savedId) && new Set(r.witnesses).size === r.witnesses.length &&
  (r.verb === null || savedId(r.verb)) &&
  typeof r.landmark === "boolean" && typeof r.private === "boolean";

export function validPlaceMemory(world) {
  const spoken = world.placeDialogue;
  if (spoken !== undefined && (!spoken || typeof spoken !== "object" || Array.isArray(spoken) ||
    !Object.entries(spoken).every(([place, lines]) =>
      profiles[place]?.kind === "location" && Array.isArray(lines) && lines.length > 0 &&
      lines.length <= PLACE_DIALOGUE_LIMIT && lines.every((line, i) =>
        validDialogue(world, line) && (!i || lines[i - 1].seq < line.seq))))) return false;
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
  // Backfill once. A released seat must never regain its old memories from
  // the still-retained scene log on the next load.
  if (world.placeDialogue === undefined) world.placeDialogue = dialogueFromLog(world);
  else if (!world.placeDialogue || typeof world.placeDialogue !== "object" || Array.isArray(world.placeDialogue))
    world.placeDialogue = {};
  for (const [place, lines] of Object.entries(world.placeDialogue)) {
    const kept = (Array.isArray(lines) ? lines : []).filter((line) => validDialogue(world, line))
      .sort((a, b) => a.seq - b.seq).filter((line, i, all) => !i || line.seq !== all[i - 1].seq)
      .slice(-PLACE_DIALOGUE_LIMIT);
    if (profiles[place]?.kind === "location" && kept.length) world.placeDialogue[place] = kept;
    else delete world.placeDialogue[place];
  }
  if (legacy || world.placeMemory === undefined) {
    world.placeMemory = {};
    for (const entry of Array.isArray(world.log) ? world.log : [])
      if (entry && typeof entry === "object") rememberDeed(world, entry);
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
                (m.locked === undefined || (m.locked === true && isArcanum(m.card))) &&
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
