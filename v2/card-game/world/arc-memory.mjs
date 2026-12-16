import stories from "../arc-stories.json" with { type: "json" };
import { grievanceMemories } from "./grievance-response.mjs";
import { currentActor, humanAvatar } from "../human-cast.mjs";
import { matchesChoiceWitness, packDefinition } from "../pack-registry.mjs";
import { owedPondLamp } from "../pond-lamp-loan.mjs";
import { nameOf, places } from "./catalog.mjs";

const beats = stories ?? {};
const byVerb = new Map();
for (const [id, beat] of Object.entries(beats)) {
  if (!byVerb.has(beat.verb)) byVerb.set(beat.verb, []);
  byVerb.get(beat.verb).push(id);
}

function sourceOf(beat, place, first) {
  if (beat.source === "place") return place;
  if (beat.source === "other") return beats[first.id].other;
  return beat.source;
}

export function arcMemories(s, actor = currentActor(s)) {
  const origins = new Map(), memories = [];
  for (const entry of s.actors[actor]?.arcMemory ?? []) {
    const beat = beats[entry.id];
    if (!beat) continue;
    const { arc } = beat, first = origins.get(arc);
    const source = entry.recipient ?? (beat.witnessedTalk ? entry.speaker : sourceOf(beat, entry.place, first));
    const callback = beat.callbacks?.find(line =>
      beats[first?.id]?.verb === line.from && memories.some(m => m.id === line.after));
    const caption = (entry.reprise ? beat.recall.text : beat.text) + (callback ? " " + callback.text : "");
    const text = caption.replace(/\{(source|place|first)\}/g, (_, key) =>
      nameOf({ source, place: entry.place, first: first?.source }[key]));
    if (!first && !entry.recipient) origins.set(arc, { id: entry.id, source, seq: entry.seq });
    memories.push({ ...entry, arc, source, text, ...(first && { origin: first.seq }) });
  }
  return memories;
}

export function receiptMemory(receipt, stories) {
  if (receipt.seq) return stories.find(m => m.seq === receipt.seq);
  // Pre-sequence receipts can match only one unambiguous authored beat.
  const matches = stories.filter(m => m.turn === receipt.turn && m.place === receipt.place &&
    (m.source === receipt.source || beats[m.id]?.helps?.includes(receipt.source)));
  return matches.length === 1 ? matches[0] : undefined;
}

export function accomplishments(s, actor = currentActor(s)) {
  const traveler = s.actors[actor];
  if (!traveler || !humanAvatar(actor)) return [];
  const events = new Map(), stories = arcMemories(s, actor);
  for (const memory of [...stories, ...grievanceMemories(s, actor)]) {
    const { seq, turn, place } = memory;
    events.set(seq, { seq, turn, place, memory });
  }
  for (const arc of [...(traveler.pastArcs ?? []), traveler.lastArc, traveler.levelQuest]) {
    for (const receipt of arc?.receipts ?? []) {
      const { turn, place } = receipt;
      const seq = receipt.seq ?? receiptMemory(receipt, stories)?.seq;
      const id = seq ?? receipt.eventId ?? receipt;
      const entry = events.get(id) ?? { seq, turn, place };
      events.set(id, { ...entry, level: arc.level, receipt });
    }
  }
  return [...events.values()].sort((a, b) => a.turn - b.turn || (a.seq ?? Infinity) - (b.seq ?? Infinity));
}

function eligible(prior, { id, place, reprise, speaker, recipient, item }) {
  const beat = beats[id];
  if (!Object.hasOwn(beats, id) || !Object.hasOwn(places, place)) return false;
  if (id === "amends") return typeof recipient === "string" && typeof item === "string" && reprise === undefined && speaker === undefined;
  if (recipient !== undefined || item !== undefined) return false;
  if (beat.place && place !== beat.place) return false;
  const has = key => prior.some(e => e.id === key);
  if (has(id) || (beat.before && has(beat.before))) return false;
  if (beat.after && !beat.after.some(has)) return false;
  if (beat.witnessedTalk) {
    const gift = beats[prior.find(e => beat.after.includes(e.id)).id];
    if (speaker !== gift.source && speaker !== gift.other) return false;
  } else if (speaker !== undefined) return false;
  if (beat.exclusive && prior.some(e => beats[e.id].exclusive === beat.exclusive)) return false;
  if (beat.returnToOrigin && prior.find(e => beats[e.id].arc === beat.arc)?.place !== place) return false;
  if (reprise !== undefined && !(reprise === true && beat.recall && has(beat.recall.after))) return false;
  return true;
}

function committed(s, event, beat) {
  if (s.packs?.[beat.pack]?.receipts?.[beat.choice] !== event.turn) return false;
  const choice = packDefinition(beat.pack)?.choices.find(c => c.id === beat.choice);
  return choice && choice.on === event.verb && choice.at === event.locationId &&
    matchesChoiceWitness(choice, event.actorId, event.text);
}

function witnessed(s, actor, event, beat, prior, entry) {
  if (event.kind !== "action" || event.generated || event.verb !== beat.verb ||
      !event.witnesses?.includes(actor)) return false;
  if (beat.helps?.some(id => !event.witnesses.includes(id))) return false;
  const first = (beat.witnessedTalk || beat.source === "other") && prior.find(e => beats[e.id].arc === beat.arc);
  if (beat.witnessedTalk) {
    const { source, other } = beats[first.id];
    return (event.actorId === source && event.targetId === other) ||
      (event.actorId === other && event.targetId === source);
  }
  const source = entry.recipient ?? sourceOf(beat, event.locationId, first);
  if (entry.recipient && (event.repaired !== true || event.itemId !== entry.item || !event.witnesses.includes(source))) return false;
  if (event.actorId !== actor || (beat.item && event.itemId !== beat.item)) return false;
  if (beat.lesson && (event.reason || event.accepted === false ||
      !beat.lesson.every(id => event.sharedWithIds?.includes(id) && event.witnesses.includes(id)))) return false;
  if (["give", "accompany"].includes(event.verb) && (!event.accepted || event.handover)) return false;
  if (["give", "talk", "accompany"].includes(event.verb) && event.targetId !== source) return false;
  if (event.verb === "move" && event.fromLocationId === event.locationId) return false;
  return !beat.choice || committed(s, event, beat);
}

export function validArcMemory(s, actor) {
  const entries = s.actors[actor]?.arcMemory;
  if (entries === undefined) return true;
  if (!humanAvatar(actor) || !Array.isArray(entries) || !entries.length ||
      entries.length > s.eventSeq) return false;
  const prior = [];
  let seq = 0, turn = 1, index = 0;
  for (const e of entries) {
    if (!e || typeof e.id !== "string" || typeof e.place !== "string" ||
        !Number.isSafeInteger(e.seq) || e.seq <= seq || e.seq > (s.eventSeq ?? 0) ||
        !Number.isSafeInteger(e.turn) || e.turn < turn || e.turn > s.turn ||
        Object.keys(e).some(k => !["id", "place", "turn", "seq", "reprise", "speaker", "recipient", "item"].includes(k)) ||
        !eligible(prior, e)) return false;
    if (e.id === "amends") {
      const repair = s.knowledge?.facts?.[`repair:${e.seq}`];
      if (e.recipient === actor || !Object.hasOwn(s.actors, e.recipient) || !Object.hasOwn(s.items, e.item) ||
          (repair && (repair.source.actorId !== actor || repair.source.answers?.recipient !== e.recipient ||
            repair.source.turn !== e.turn || repair.source.locationId !== e.place))) return false;
    }
    while (index < s.log.length && (s.log[index].seq ?? 0) < e.seq) index++;
    const event = s.log[index];
    if (event?.seq === e.seq && (event.turn !== e.turn || event.locationId !== e.place ||
        (e.speaker && e.speaker !== event.actorId) ||
        !witnessed(s, actor, event, beats[e.id], prior, e))) return false;
    seq = e.seq;
    turn = e.turn;
    prior.push(e);
  }
  return true;
}

function signalMatches(s, actor, beat) {
  if (s.pondLampLoan?.borrower !== actor) return false;
  const resident = s.actors[beat.source];
  if (beat.signal === "call") return s.crossings[beat.crossing]?.method === beat.method &&
    resident.completedQuest?.turn === s.turn && resident.completedQuest.by === actor;
  if (resident.place !== beat.place) return false;
  const holder = s.items.lamp.holder;
  return beat.signal === "waiting"
    ? owedPondLamp(s) && [actor, beat.place].includes(holder)
    : !owedPondLamp(s) && holder === beat.source;
}

export function playedEvent(before, s, actor, action) {
  return s.log.find(e => e.seq > (before.eventSeq ?? 0) && e.turn === s.turn &&
    e.actorId === actor && e.kind === "action" && e.verb === action.kind && !e.generated);
}

export function rememberArcs(before, s, actor, action) {
  if (!byVerb.size || !humanAvatar(actor) || action.sleep) return;
  const traveler = s.actors[actor], entries = traveler.arcMemory ?? [];
  const events = s.log.filter(e => !e.generated && e.turn === s.turn && e.seq > (before.eventSeq ?? 0));
  for (const event of events) {
    const { verb, actorId, targetId, locationId: place, turn, seq } = event;
    if (event.kind !== "action" || seq <= (entries.at(-1)?.seq ?? 0)) continue;
    const met = (resident, goal) => events.some(e => e.seq > seq && e.actorId === resident &&
      e.verb === "want_met" && e.wantMet?.target === goal && e.locationId === place);
    for (const id of byVerb.get(verb) ?? []) {
      const beat = beats[id];
      if (!beat.witnessedTalk && verb !== action.kind) continue;
      const fact = { id, place, turn, seq, ...(beat.witnessedTalk && { speaker: actorId }) };
      if (id === "amends") {
        const repair = s.knowledge?.facts?.[`repair:${seq}`];
        if (repair?.source.answers?.recipient !== targetId) continue;
        Object.assign(fact, { recipient: targetId, item: event.itemId });
      }
      if (!eligible(entries, fact) || !witnessed(s, actor, event, beat, entries, fact)) continue;
      if (beat.lesson) {
        const lesson = s.firstLoaf?.taught;
        if (lesson?.seq !== seq || lesson.by !== actor || lesson.kind !== "welcome" || !lesson.seen.includes(beat.source)) continue;
      }
      if (beat.helps?.some(person => !met(person, verb === "give" ? beat.item : place))) continue;
      if (beat.firstUse && (action.decision?.other !== beat.other || action.decision.authored)) continue;
      if (beat.answer && (before.actors[targetId].want?.step?.verb !== "talk" || !met(targetId, actor))) continue;
      if (beat.signal && !signalMatches(s, actor, beat)) continue;
      if (beat.recall && entries.some(e => e.id === beat.recall.after) &&
          event.items.some(item => item.id === beat.recall.item && item.holder === place))
        fact.reprise = true;
      entries.push(fact);
      traveler.arcMemory = entries;
      break;
    }
  }
}
