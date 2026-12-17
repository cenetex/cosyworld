import { controlledByHuman, currentActor, humanAvatar, humanAvatarIds } from "../human-cast.mjs";
import { crossings } from "../pack-registry.mjs";
import { crossingBetween } from "../pack-rules.mjs";
import { places } from "./catalog.mjs";
import { MINOR_ARCANA, minorCard, minorProgress } from "../minor-arcana.mjs";
import { drawMajor } from "./arcana-record.mjs";
import { accomplishments, playedEvent } from "./arc-memory.mjs";
import { talkContext } from "./aftermath.mjs";
import { memoryMinor, playMinor, receiptMinor } from "./minor-quests.mjs";
import { minorForWant } from "./minor-want.mjs";

const ids = new Set(MINOR_ARCANA.map(card => card.id));

export function validMinorChart(s, actor) {
  const { minorChart: chart, minorCounts: counts = {} } = s.actors[actor];
  return Boolean(humanAvatar(actor) && chart && typeof chart === "object" && !Array.isArray(chart) &&
    Object.entries(chart).every(([id, turn]) =>
      ids.has(id) && Number.isSafeInteger(turn) && turn > 0 && turn <= s.turn) &&
    counts && typeof counts === "object" && !Array.isArray(counts) &&
    Object.entries(counts).every(([id, count]) => Object.hasOwn(chart, id) &&
      Number.isSafeInteger(count) && count >= 2 && count <= s.turn - chart[id] + 1));
}

function mark(chart, card, turn) {
  if (card && turn > 0 && (chart[card.id] ?? Infinity) > turn) chart[card.id] = turn;
}

function addEvidence(s, actor, collect) {
  for (const { receipt, memory, turn } of accomplishments(s, actor)) {
    if (receipt) collect(receiptMinor(receipt), turn);
    if (memory) collect(memoryMinor(s, actor, memory), turn);
  }
}

export function minorChart(s, actor = currentActor(s)) {
  const chart = { ...s.actors[actor].minorChart };
  addEvidence(s, actor, (card, turn) => mark(chart, card, turn));
  return chart;
}

function linkedCard(before, actor, event, chart, shared) {
  const { verb, targetId: target, itemId: item, locationId: place } = event;
  const me = before.actors[actor], here = me.place;
  if (!["move", "accompany", "talk", "give", "wait", "drop"].includes(verb)) return null;
  const plays = before.log.filter(e => e.kind === "action" && !e.generated &&
    e.actorId === actor && e.witnesses?.includes(actor));
  const previous = plays.at(-1);
  const moving = e => e.verb === "move" || (e.verb === "accompany" && e.accepted);
  const walks = plays.filter(moving), last = walks.at(-1);
  const talks = plays.filter(e => e.verb === "talk" && e.locationId === here);
  const contacts = new Set(talks.map(e => e.targetId));
  const first = (...cards) => cards.find(card => card && !Object.hasOwn(chart, card.id)) ?? cards.find(Boolean);
  const moth = rank => minorCard("Moth", rank), scarf = rank => minorCard("Scarf", rank);
  const lamp = rank => minorCard("Lamp", rank), bell = rank => minorCard("Bell", rank);
  const afterChoice = e => e.turn === chart["two-of-bells"] && e.verb === "give";
  if (verb === "move" || verb === "accompany") {
    const together = verb === "accompany", crossing = crossingBetween(here, place, before);
    const backtracked = last?.locationId === here && walks.at(-2)?.fromLocationId === here &&
      walks.at(-2).locationId === last.fromLocationId;
    return first(
      together && crossing && walks.some(e => e.verb === "accompany" &&
        e.fromLocationId !== here && crossingBetween(e.fromLocationId, e.locationId, before)) && moth("King"),
      together && crossing && moth("Knight"),
      together && places[place]?.sanctuary && moth("Queen"),
      together && contacts.has(target) && moth("Two"),
      together && me.visited.includes(place) && scarf("Knight"),
      together && talks.some(e => e.targetId !== target && event.witnesses?.includes(e.targetId)) && scarf("King"),
      !together && previous?.verb === "accompany" && previous.accepted === false && scarf("Five"),
      plays.some(e => afterChoice(e) && e.locationId === place) && bell("Six"),
      backtracked && place !== last.fromLocationId && moth("Five"),
      before.items.lamp.holder === actor && before.items.lamp.lit && moth("Eight"),
      !me.visited.includes(place) && last && me.visited.includes(last.fromLocationId) && moth("Seven"),
      crossing && moth("Ten"));
  }
  if (verb === "talk") {
    const refusal = plays.findLast(e => e.verb === "ask" && e.accepted === false && e.locationId === here);
    const goal = me.levelQuest?.personal?.want ?? me.levelQuest?.assist?.want;
    return first(
      refusal && talks.some(e => e.seq > refusal.seq && e.targetId !== target &&
        (target === refusal.targetId || e.targetId === refusal.targetId)) && bell("Queen"),
      refusal?.targetId === target && bell("Ace"),
      plays.some(e => afterChoice(e) && e.locationId === here && e.targetId !== target) && bell("Page"),
      goal?.kind === "person" && goal.target !== target && scarf("Seven"),
      contacts.size >= 2 && !contacts.has(target) && scarf("Ten"),
      places[here]?.sanctuary && scarf("Four"),
      previous && moving(previous) && previous.locationId === here && moth("Page"),
      contacts.has(target) && scarf("Eight"));
  }
  if (verb === "wait" && !event.sleep) return first(
    event.witnesses?.some(id => id !== actor && me.talked?.includes(id) && before.actors[id]?.sleeping) && scarf("Nine"),
    crossings.some(c => c.from === here && before.crossings[c.id]?.discovered) && moth("Nine"));
  if (verb === "give") return first(
    plays.some(e => e.verb === "ask" && e.targetId === target && e.accepted === false) && scarf("Queen"),
    plays.some(e => e.verb === "give" && e.accepted && e.targetId !== target && e.locationId === here) && lamp("King"),
    plays.some(e => e.verb === "take" && e.itemId === item) && lamp("Page"),
    plays.some(e => e.verb === "give" && e.targetId === target && e.itemId !== item && e.accepted === false) && lamp("Five"));
  if (verb === "drop" && shared && contacts.size >= 2 && chart["two-of-bells"])
    return bell("King");
  return null;
}

export function recordMinors(before, s, actor, action) {
  for (const id of humanAvatarIds) {
    const a = s.actors[id];
    if (!a || (id !== actor && !controlledByHuman(s, id))) continue;
    const chart = a.minorChart ?? minorChart(before, id);
    const earned = new Set();
    const collect = (card, turn) => {
      if (card && turn === s.turn) earned.add(card.id);
      mark(chart, card, turn);
    };
    const event = actor === id && !before.actors[id].sleeping && playedEvent(before, s, actor, action);
    if (event && (event.accepted !== false || action.kind === "ask")) {
      const context = action.kind === "talk" ? talkContext(before, id, action.target) : null;
      const played = playMinor(before, id, action, context);
      const sharing = action.kind === "drop" && played === minorCard("Lamp", "Three");
      if (!played || chart[played.id] !== undefined || sharing)
        collect(linkedCard(before, id, event, chart, sharing), s.turn);
      collect(played, s.turn);
    }
    const old = before.actors[id].levelQuest;
    if (old?.phase === "personal" && old.personal && a.levelQuest?.metRevision === s.revision)
      collect(minorForWant(old.personal.want, { phase: "personal" }), s.turn);
    addEvidence(s, id, collect);
    for (const key of earned) {
      if (chart[key] === s.turn) continue;
      const counts = a.minorCounts ??= {};
      counts[key] = (counts[key] ?? 1) + 1;
    }
    if (Object.keys(chart).length) a.minorChart = chart;
    if (!earned.size || !event || event.accepted === false || event.handover) continue;
    if (action.kind === "move" && before.actors[id].visited.includes(action.target)) {
      const quest = a.levelQuest;
      const completed = quest?.metRevision === s.revision || quest?.receipts?.at(-1)?.revision === s.revision;
      const advanced = [...earned].some(key => {
        const copies = a.minorCounts?.[key] ?? 1;
        return minorProgress(copies).level > minorProgress(copies - 1).level;
      });
      if (!completed && !advanced) continue;
    }
    drawMajor(before, s, id);
  }
}
