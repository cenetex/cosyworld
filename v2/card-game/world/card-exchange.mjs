import { resentment } from "../motives.mjs";
import { knowsFact, questFactId } from "../knowledge.mjs";
import { learnTold } from "../quest-learn.mjs";
import { hostile } from "./factions.mjs";
import { dayOf, withRumour, STALE_DAYS } from "./rumours.mjs";

export function trustCardBudget(world, speaker, listener) {
  if (hostile(world, speaker, listener) || resentment(world, speaker, listener) > 0) return 0;
  const trust = world.actors[speaker]?.trust?.[listener] ?? 0;
  return trust <= 0 ? 1 : trust === 1 ? 2 : 3;
}

const direction = (event, from, to) => event.exchanged?.find(e => e.from === from && e.to === to);

export function slots(world, event, from, to) {
  const reserved = world.knowledge?.pending?.filter(p =>
    p.eventSeq === event.seq && p.speaker === from && p.listener === to).length ?? 0;
  return trustCardBudget(world, from, to) - (direction(event, from, to)?.cards.length ?? 0) - reserved;
}

function record(event, from, to, card) {
  const exchange = direction(event, from, to);
  const cards = exchange?.cards ?? [];
  if (!exchange) (event.exchanged ??= []).push({ from, to, cards });
  cards.push({ ...card, fresh: true });
}

export function recordRequest(event, from, to, owner, want, factId) {
  record(event, from, to, { kind: "want", id: want.target, owner, targetKind: want.kind, factId });
}

export function shareWant(world, event, from, to, want) {
  const id = questFactId(from, want);
  if (knowsFact(world, to, id)) return true;
  if (slots(world, event, from, to) <= 0) return false;
  if (!learnTold(world, from, to, want, event) || !knowsFact(world, to, id)) return false;
  recordRequest(event, from, to, from, want, id);
  return true;
}

export function recordReport(event, { speaker, listener, factId }, source, subject) {
  if (source.kind === "lane") {
    const [at, id] = factId.slice(5).split(">");
    record(event, speaker, listener, { kind: "lane", id, at, factId });
  } else {
    record(event, speaker, listener, { kind: "topic", id: subject || source.actorId || source.locationId, owner: speaker, factId });
  }
}

function offeredRumour(world, from, to, r, day) {
  if (day - r.day >= STALE_DAYS || world.actors[to].rumours?.some(q =>
    q.subject === r.subject && q.kind === r.kind &&
    !(r.hops === 0 && q.hops > 0 && r.day >= q.day && (r.at !== q.at || r.holder !== q.holder)))) return null;
  const { fails, ...source } = r;
  const told = { ...source, teller: from, hops: Math.min(3, r.hops + 1), day };
  const kept = withRumour(world, to, told);
  return kept?.includes(told) ? { kept, told } : null;
}

export const hasRumour = (world, from, to) =>
  world.actors[from].rumours?.some(r => offeredRumour(world, from, to, r, dayOf(world)));

export function shareRumours(world, event, from, to, rumours) {
  const budget = slots(world, event, from, to);
  if (budget <= 0 || !rumours?.length) return;
  const day = dayOf(world), listener = world.actors[to], added = new Map();
  const ordered = [...rumours];
  if (trustCardBudget(world, from, to) >= 2) ordered.sort((a, b) => Number(!b.hops) - Number(!a.hops));
  for (const r of ordered) {
    if (added.size === budget) break;
    const next = offeredRumour(world, from, to, r, day);
    if (!next) continue;
    const { told, kept } = next;
    listener.rumours = kept;
    added.set(told, r);
    for (const candidate of added.keys()) if (!listener.rumours.includes(candidate)) added.delete(candidate);
  }
  for (const r of added.values()) {
    r.day = day;
    const card = { kind: "rumour", id: r.subject };
    if (r.at != null) card.at = r.at;
    if (r.holder != null) card.holder = r.holder;
    record(event, from, to, card);
  }
}
