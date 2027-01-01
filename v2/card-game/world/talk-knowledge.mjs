import forest from "../forest.json" with { type: "json" };
import { talkedDirectly } from "../conversation.mjs";
import { expressionOf } from "../expression.mjs";
import { trustCardBudget, hasRumour, shareWant, shareRumours, slots, recordRequest, recordReport } from "./card-exchange.mjs";
import { questFor } from "../talk-quest.mjs";
import { matchesQuestText } from "../quest-learn.mjs";
import { recallQuest } from "../quest-recall.mjs";
import { revealed } from "../want-talk.mjs";
import { copyQuote, quotedPayment, willingToGive } from "./social.mjs";
import { hostile } from "./factions.mjs";
import { resentment } from "../motives.mjs";
import { keepReason } from "../life.mjs";
import { awayAvatar, carriesCurse, controlledByHuman, humanAvatar, humanPresent } from "../human-cast.mjs";
import { witnessedQuestIdeas } from "../quest-ideas.mjs";
import {
  commitDisclosure,
  fateNews,
  knowsFact,
  protectedFact,
  recentOutcome,
  reserveQuest,
  reserveKnowledge as reserveFact,
  reserveLaneKnowledge,
  restoreTopic,
  witnessKnowledge,
} from "../knowledge.mjs";
import {
  applyPackChoice,
  conditionsMet,
  entityActive,
  packDefinitions,
  packTalkChoice,
  relayedTopics,
} from "../pack-registry.mjs";
import { learnLane } from "../pack-transport.mjs";
import { layItemCopies } from "../want.mjs";
import { nameOf, people, places, things } from "./catalog.mjs";
import { unbelieved, voiced } from "./forms.mjs";
import { itemPlace } from "./items.mjs";
import { atPort, laneToTell, scyllaDirections, scyllaGuide, shipmasterDirections } from "./lanes.mjs";

const presentAtEnd = (e, actor) => !e.fromLocationId || e.fromLocationId === e.locationId ||
  e.actorId === actor || (e.verb === "accompany" && e.accepted && e.targetId === actor);

function sighting(s, actor, subject, after = -1) {
  const person = s.actors[subject];
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i];
    if (e.seq <= after) break;
    if (e.generated || !e.witnesses?.includes(actor) || !places[e.locationId]) continue;
    const heard = e.exchanged?.find(x => x.to === actor)?.cards.find(c => c.kind === "rumour" && c.id === subject);
    if (heard && places[heard.at]) return { ...heard, seq: e.seq };
    if (person && e.witnesses.includes(subject))
      return { at: presentAtEnd(e, subject) ? e.locationId : e.fromLocationId ?? e.locationId, seq: e.seq };
    if (!person) {
      const item = e.items?.find(x => x.id === subject);
      if (!item) continue;
      const departing = (e.verb === "move" || e.verb === "accompany") &&
        e.witnesses.includes(subject) && item.holder === e.actorId;
      if (departing || presentAtEnd(e, actor)) return { at: e.locationId, holder: item.holder, seq: e.seq };
    }
  }
  if (after < 0) return s.actors[actor].rumours?.find(r =>
    r.subject === subject && r.kind !== "gone" && r.hops <= 1 && places[r.at]);
}

export function wantedPlace(s, actor, want, subject = want.target) {
  const here = s.actors[actor].place;
  const person = s.actors[subject];
  const actual = person ? person.place : itemPlace(s, subject);
  if (here === actual || humanAvatar(actor) || (person && (want.step?.verb === "bring" || carriesCurse(s, actor))) ||
      want.step?.verb === "attack" || people[actor]?.watchItem) return actual;
  const lead = sighting(s, actor, subject);
  const home = people[subject]?.home ?? things[subject]?.home ?? things[subject]?.holder ??
    forest.initialState.items[subject]?.holder;
  const holder = lead?.holder ?? home;
  const follow = !person && s.actors[holder] && holder !== actor;
  const seen = follow && (!lead || lead.seq) && sighting(s, actor, holder, lead?.seq);
  const clue = seen || lead;
  const fallback = follow ? people[humanAvatar(holder) ? actor : holder]?.home : home;
  if (clue && clue.at !== here && clue.at !== s.actors[actor].stay?.at && !s.log.some(e => e.seq > clue.seq && !e.generated &&
      e.locationId === clue.at && e.witnesses?.includes(actor) && presentAtEnd(e, actor))) return clue.at;
  return places[fallback] ? fallback : null;
}

export const authoredKnowledgeTopics = () =>
  packDefinitions.flatMap((pack) =>
    (pack.topics || []).map((topic) => ({ ...topic, packId: pack.id })),
  );

export function recordPublicKnowledge(world, event, settled, hands) {
  const actorId = event.actorId;
  const ideaIds = settled ? witnessedQuestIdeas(settled, event, layItemCopies, hands) : [];
  if (settled && !ideaIds.length) return;
  if (ideaIds.length && event.verb === "accompany" && event.accepted)
    event = { ...event, text: `${nameOf(actorId)} travels with ${nameOf(event.targetId)} to ${nameOf(event.locationId)}.` };
  else if (ideaIds.length && event.verb === "move")
    event = { ...event, text: `${nameOf(actorId)} goes to ${nameOf(event.locationId)}.` };
  witnessKnowledge(
    world, event,
    (id) => entityActive(world, id) && (!controlledByHuman(world, id) || humanPresent(world, id)),
    authoredKnowledgeTopics(), ideaIds,
  );
}

const ajaxEvidence = (topic) =>
  topic.packId === "greek-drama" && topic.choiceId?.startsWith("greek-ajax-");
const receipts = (world, topic) => world.packs?.[topic.packId]?.receipts ?? {};
const canSpeak = (world, who) =>
  expressionOf(voiced(world, who, people[who])) === "speech" && !unbelieved(world, who);
const canRetell = (world, speaker, listener, topic) =>
  knowsFact(world, speaker, topic.id) && !knowsFact(world, listener, topic.id) &&
  (listener !== topic.delivery.subject || Object.hasOwn(receipts(world, topic), topic.delivery.id));
const canHearSource = (world, speaker, listener, topic) =>
  speaker === topic.speaker && world.actors[speaker].place === topic.at &&
  Object.hasOwn(receipts(world, topic), topic.choiceId) && !knowsFact(world, listener, topic.id);

export function restoreRelayedTopics(world) {
  for (const topic of relayedTopics) {
    if (world.knowledge?.facts?.[topic.id]) continue;
    const turn = receipts(world, topic)[topic.choiceId];
    if (turn === undefined) continue;
    const hearing = (world.log || []).find((e) => e.turn === turn && e.kind === "action" &&
      e.verb === "talk" && !e.generated && e.targetId === topic.speaker &&
      e.locationId === topic.at && e.text === topic.source.text &&
      talkedDirectly(world, e.actorId, topic.speaker));
    if (hearing) restoreTopic(world, topic, hearing.actorId, hearing);
  }
}
export function relayTalkOpen(world, actor, target, incomingOnly = false) {
  const directions = incomingOnly ? [[target, actor]] : [[actor, target], [target, actor]];
  if (directions.some(([from, to]) =>
    trustCardBudget(world, from, to) && (nextRequest(world, from, to) ||
      (!incomingOnly && controlledByHuman(world, actor) && hasRumour(world, from, to))))) return true;
  if (controlledByHuman(world, actor) && shipmasterDirections(world, target, actor) &&
      canSpeak(world, target) && trustCardBudget(world, target, actor)) return true;
  return controlledByHuman(world, actor) && relayedTopics.some((topic) =>
    ((canHearSource(world, target, actor, topic) || canRetell(world, target, actor, topic)) &&
      canSpeak(world, target)) ||
    (!incomingOnly && canRetell(world, actor, target, topic) && canSpeak(world, actor)));
}

function tellAuthored(world, marker) {
  return marker && settleDisclosure(world, marker, marker.speaker, marker.locationId);
}

function relayTopic(world, action, event, choice, pairs, topic) {
  if (choice?.topicId === topic.id && canSpeak(world, action.target) && slots(world, event, action.target, action.actor) > 0) {
    return tellAuthored(world, reserveKnowledge(world, action.target, action.actor, event,
      [{ ...topic, said: true, commitChoice: true }]));
  }
  for (const [speaker, listener] of pairs) {
    if (slots(world, event, speaker, listener) <= 0) continue;
    const said = canHearSource(world, speaker, listener, topic);
    const memory = world.knowledge?.known?.[speaker]?.[topic.id];
    if ((!said && !(canRetell(world, speaker, listener, topic) &&
      (memory.kind === "witnessed" || memory.learnedTurn < world.turn))) ||
      !canSpeak(world, speaker)) continue;
    const marker = reserveKnowledge(world, speaker, listener, event, [{ ...topic, said }]);
    if (marker?.factId === topic.id && tellAuthored(world, marker)) return marker;
  }
  return false;
}

function currentRequest(world, fact, listener) {
  const owner = fact.source.actorId, want = world.actors[owner]?.want;
  return want && entityActive(world, owner) && revealed(world, owner, want, listener) &&
    matchesQuestText(world, owner, want, fact.text);
}

function knownRequests(world, actor) {
  const known = world.knowledge?.known?.[actor];
  if (!known) return [];
  return Object.keys(known).filter(id => id.startsWith("quest:")).sort()
    .map(id => world.knowledge.facts[id])
    .filter(f => f?.source.kind === "quest" && protectedFact(f, world) && currentRequest(world, f, actor));
}

function trustsReport(world, actor, fact) {
  const teller = world.knowledge.known[actor][fact.id].teller;
  const owner = fact.source.actorId;
  return teller && teller !== owner && world.actors[actor].trust?.[teller] > 0 &&
    ![teller, owner].some(other => hostile(world, actor, other) || resentment(world, actor, other));
}

export function heardDelivery(world, actor) {
  if (controlledByHuman(world, actor) || awayAvatar(world, actor)) return null;
  for (const fact of knownRequests(world, actor)) {
    const owner = fact.source.actorId, want = world.actors[owner].want;
    if (want.kind !== "item" || want.step || !trustsReport(world, actor, fact)) continue;
    const item = world.items[want.target];
    if (item.holder !== actor && item.holder !== world.actors[actor].place) continue;
    if (keepReason(world, actor, want.target) ||
        (!quotedPayment(world, owner, actor) && !willingToGive(world, actor, want.target, owner))) continue;
    return { ...want, step: { verb: "give", to: owner } };
  }
  return null;
}

function nextRequest(world, speaker, listener, turn = world.turn + 1) {
  if (awayAvatar(world, speaker) || awayAvatar(world, listener) || !world.knowledge?.known?.[speaker] ||
      world.actors[speaker].place !== world.actors[listener].place || !canSpeak(world, speaker)) return null;
  const actor = world.actors[speaker], memories = world.knowledge.known[speaker];
  let best = null, priority = -1;
  for (const fact of knownRequests(world, speaker)) {
    const owner = fact.source.actorId, memory = memories[fact.id];
    if (owner === listener || memory.learnedTurn >= turn || knowsFact(world, listener, fact.id) ||
        !currentRequest(world, fact, listener)) continue;
    const want = world.actors[owner].want;
    const useful = want.target === listener || (want.kind === "item" && world.items[want.target]?.holder === listener);
    const score = 4 * Number(useful) + 2 * Number(actor.levelQuest?.assist?.source === owner) +
      Number(Boolean(memory.quote));
    if (score > priority || (score === priority && memory.eventSeq > memories[best.id].eventSeq)) {
      best = fact;
      priority = score;
    }
  }
  return best;
}

export function shareRequests(world, actor, target, event) {
  if (actor === target || !world.actors[target] || world.actors[actor].place !== world.actors[target].place ||
      awayAvatar(world, actor) || awayAvatar(world, target)) return;
  for (const [speaker, listener] of [[actor, target], [target, actor]]) {
    if (slots(world, event, speaker, listener) <= 0) continue;
    const want = world.actors[speaker].want;
    if (revealed(world, speaker, want, listener) &&
        (controlledByHuman(world, listener) ? questFor(world, speaker, want) : canSpeak(world, speaker)))
      shareWant(world, event, speaker, listener, want);
    if (slots(world, event, speaker, listener) <= 0) continue;
    const fact = nextRequest(world, speaker, listener, world.turn);
    if (!fact || !tellAuthored(world, reserveQuest(world, fact.id, speaker, listener, event))) continue;
    const owner = fact.source.actorId;
    recordRequest(event, speaker, listener, owner, world.actors[owner].want, fact.id);
    recallQuest(world, listener, fact.id);
    copyQuote(world, owner, speaker, listener);
  }
}

const reserveKnowledge = (world, speaker, listener, event, topics) =>
  reserveFact(world, speaker, listener, event, topics, fact => !world.actors[fact.source.actorId]);

export function talkKnowledge(world, action, event, choice) {
  const { actor, target } = action;
  const report = offerReport(world, action, event, choice);
  shareRequests(world, actor, target, event);
  const chart = controlledByHuman(world, actor) && talkedDirectly(world, actor, target, event.seq) &&
    slots(world, event, target, actor) > 0 && canSpeak(world, target) &&
    shipmasterDirections(world, target, actor);
  const heard = chart && tellAuthored(world, reserveLaneKnowledge(world, target, actor, event, chart));
  if (!report && !heard) offerReport(world, action, event, choice, true);
  if (controlledByHuman(world, actor)) {
    const replies = world.actors[target].rumours;
    shareRumours(world, event, actor, target, world.actors[actor].rumours);
    shareRumours(world, event, target, actor, replies);
  } else if (!controlledByHuman(world, target)) {
    for (const [from, to] of [[actor, target], [target, actor]]) {
      const want = world.actors[to].want;
      const goal = want?.step?.verb === "give" && world.items[want.target]?.holder === to ? want.step.to : want?.target;
      const news = world.actors[from].rumours?.filter(r => r.subject === goal);
      if (news?.length && canSpeak(world, from)) shareRumours(world, event, from, to, news);
    }
  }
}

function offerReport(world, action, event, choice, ordinary = false) {
  const pairs = [
    [action.actor, action.target],
    [action.target, action.actor],
  ];
  const traveler = controlledByHuman(world, action.actor);
  if (traveler) pairs.reverse();
  if (traveler && !ordinary)
    for (const topic of relayedTopics) {
      if (choice?.topicId && choice.topicId !== topic.id) continue;
      const heard = relayTopic(world, action, event, choice, pairs, topic);
      if (!heard) continue;
      return true;
    }
  for (const [speaker, listener] of pairs) {
    if (!canSpeak(world, speaker) || slots(world, event, speaker, listener) <= 0) continue;
    const topics = authoredKnowledgeTopics().flatMap((topic) => {
      const selected =
        topic.id === choice?.topicId &&
        speaker === action.target &&
        listener === action.actor;
      if (selected) return [{ ...topic, said: true, commitChoice: true }];
      return !topic.relay && conditionsMet(world, topic.packId, topic.requires, listener)
        ? [topic]
        : [];
    });
    if (!ordinary && traveler && speaker === action.target) {
      const offered = topics.filter((t) => ajaxEvidence(t) && t.speaker === speaker);
      const topic = offered.find((t) => t.commitChoice) ?? offered.find((t) =>
        Object.hasOwn(world.packs[t.packId].receipts, t.choiceId) &&
        !knowsFact(world, listener, t.id),
      );
      const marker = topic
        ? reserveKnowledge(world, speaker, listener, event, [{ ...topic, said: true }])
        : scyllaGuide(speaker)
          ? reserveLaneKnowledge(world, speaker, listener, event, scyllaDirections(world, speaker, listener))
          : null;
      if (tellAuthored(world, marker)) return true;
    }
    const lane = scyllaGuide(speaker) ? null : laneToTell(world, speaker, listener);
    const port = lane && atPort(world, speaker) && !topics.some((t) => t.said);
    const priority = !traveler || topics.some(t => t.said) ||
      (port && speaker !== action.requestOwner && !talkedDirectly(world, speaker, listener, event.seq));
    if (priority === ordinary) continue;
    if (port && reserveLaneKnowledge(world, speaker, listener, event, lane))
      return true;
    const marker = reserveKnowledge(world, speaker, listener, event, topics);
    if (marker) {
      const fact = world.knowledge.facts[marker.factId];
      if (recentOutcome(world, fact) || fateNews(world, fact))
        tellAuthored(world, marker);
      return true;
    }
    if (
      lane &&
      !port &&
      reserveLaneKnowledge(world, speaker, listener, event, lane)
    )
      return true;
  }
  return false;
}

export function applyTalkDisclosure(world, marker, line) {
  const { actorId: speaker, locationId: location } = line;
  const heard = settleDisclosure(world, marker, speaker, location);
  if (!heard) return null;
  line.disclosedFactId = heard.factId;
  // Generated words may already have been published by the streaming path.
  const remembered = world.placeDialogue?.[location]?.find((r) => r.seq === line.seq);
  if (remembered) remembered.disclosedFactId = heard.factId;
  return heard;
}

function settleDisclosure(world, marker, speaker, location) {
  const known = marker && knowsFact(world, marker.listener, marker.factId);
  const heard = commitDisclosure(world, marker, speaker, location);
  if (!heard) return null;
  const { factId, listener, turn } = heard;
  const { source } = world.knowledge.facts[factId];
  const { kind, topic } = source;
  if (!known && (kind !== "quest" || !world.actors[source.actorId])) {
    const event = world.log.findLast(e => e.seq === heard.eventSeq && e.verb === "talk");
    const subject = topic && authoredKnowledgeTopics().find(t => t.id === factId)?.subject;
    if (event && kind === "quest") {
      const item = factId.split(":")[2];
      recordRequest(event, speaker, listener, source.actorId, { kind: "item", target: item }, factId);
      recallQuest(world, listener, factId);
    } else if (event) recordReport(event, heard, source, subject ?? source.fate?.subject);
  }
  if (kind === "lane")
    learnLane(world, listener, ...factId.slice(5).split(">"));
  if (kind === "topic" && heard.commitChoice) {
    // Recheck the reserved choice against the clock of the original play.
    const playedAt = turn - 1;
    const choice = packTalkChoice(
      world,
      { actor: listener, target: speaker },
      { turn: playedAt, topicId: factId },
    );
    if (
      choice?.topicId === topic.id &&
      choice.packId === topic.packId &&
      choice.choiceId === topic.choiceId
    )
      applyPackChoice(world, choice, { mode: "talk", turn: playedAt });
  }
  return heard;
}
