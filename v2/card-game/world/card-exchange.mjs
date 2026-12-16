import { controlledByHuman } from "../human-cast.mjs";
import { activeGrievances, resentment } from "../motives.mjs";
import { questFactId } from "../knowledge.mjs";
import { ownerWant } from "../quest-call.mjs";
import { revealed } from "../want-talk.mjs";
import { hostile } from "./factions.mjs";
import { dayOf, hear, STALE_DAYS } from "./rumours.mjs";
import { requestToRelay } from "./talk-knowledge.mjs";

export function trustCardBudget(world, speaker, listener) {
  if (hostile(world, speaker, listener) || resentment(world, speaker, listener) > 0) return 0;
  const trust = world.actors[speaker]?.trust?.[listener] ?? 0;
  return trust <= 0 ? 1 : trust === 1 ? 2 : 3;
}

const compact = (card) => Object.fromEntries(Object.entries(card).filter(([, value]) => value != null));
export const cardForWant = (owner, want, factId = null, fresh = true) =>
  compact({ kind: "want", id: want.target, owner, targetKind: want.kind, factId, fresh });
export const cardForRumour = (rumour, fresh = true) =>
  compact({ kind: "rumour", id: rumour.subject, at: rumour.at, holder: rumour.holder, fresh });
export const cardForLane = (lane, factId = null, fresh = true) =>
  compact({ kind: "lane", id: lane.to, at: lane.from, factId, fresh });
export const cardForTopic = (topic, factId = null, fresh = true) =>
  compact({ kind: "topic", id: topic.subject || topic.id, owner: topic.speaker, factId, fresh });

export function collectTalkExchange(world, speaker, listener, extras = {}) {
  const budget = trustCardBudget(world, speaker, listener);
  if (!budget) {
    const grievance = activeGrievances(world, speaker).findLast(g => g.other === listener && g.item);
    return grievance ? [{ kind: "boundary", id: grievance.item, owner: speaker, fresh: false }] : [];
  }
  const cards = [];
  const add = (card) => {
    if (!card.id || cards.length >= budget || cards.some(c =>
      c.kind === card.kind && c.id === card.id && c.owner === card.owner)) return false;
    cards.push(card);
    return true;
  };
  for (const lane of extras.lanes ?? []) add(cardForLane(lane, lane.factId));
  for (const topic of extras.topics ?? []) add(cardForTopic({ ...topic, speaker }, topic.factId ?? topic.id));
  const want = ownerWant(world, speaker);
  if (revealed(world, speaker, want, listener)) {
    const id = questFactId(speaker, want);
    const known = world.knowledge?.known?.[listener]?.[id];
    add(cardForWant(speaker, want, id, !known || known.learnedTurn === world.turn));
  }
  if (cards.length < budget)
    for (const req of extras.requests ?? requestToRelay(world, speaker, listener))
      add(cardForWant(req.owner, req, req.factId));

  const day = dayOf(world);
  const rumours = [...(extras.rumours ?? world.actors[speaker].rumours ?? [])];
  if (budget >= 2) rumours.sort((a, b) => Number(!b.hops) - Number(!a.hops));
  for (const r of rumours) {
    if (cards.length === budget) break;
    if (r.holder === listener || r.subject === listener || day - r.day >= STALE_DAYS ||
        world.actors[listener].rumours?.some(q => q.subject === r.subject && q.kind === r.kind)) continue;
    if (!add(cardForRumour(r))) continue;
    const { fails, ...source } = r;
    hear(world, listener, { ...source, teller: speaker, hops: Math.min(3, r.hops + 1), day });
    r.day = day;
  }
  return { from: speaker, to: listener, cards };
}

export function talkExchanges(world, actor, target, shared) {
  const gossip = controlledByHuman(world, actor);
  const replies = gossip ? world.actors[target].rumours ?? [] : [];
  return [[actor, target], [target, actor]].flatMap(([from, to]) => {
    const rumours = from === target ? replies : gossip ? world.actors[actor].rumours ?? [] : [];
    const result = collectTalkExchange(world, from, to, { ...shared[from], rumours });
    const cards = Array.isArray(result) ? result : result.cards;
    return cards.length ? [{ from, to, cards }] : [];
  });
}
