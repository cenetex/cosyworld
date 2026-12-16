import { talkedDirectly } from "../conversation.mjs";
import { expressionOf } from "../expression.mjs";
import { learnTold, questText } from "../quest-learn.mjs";
import { recallQuest } from "../quest-recall.mjs";
import { revealed } from "../want-talk.mjs";
import { copyQuote, quotedPayment, willingToGive } from "./social.mjs";
import { hostile } from "./factions.mjs";
import { resentment } from "../motives.mjs";
import { keepReason } from "../life.mjs";
import { awayAvatar, controlledByHuman, humanAvatar, humanPresent } from "../human-cast.mjs";
import { witnessedQuestIdeas } from "../quest-ideas.mjs";
import {
  commitDisclosure,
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
import { nameOf, people } from "./catalog.mjs";
import { unbelieved, voiced } from "./forms.mjs";
import { atPort, laneToTell, scyllaDirections, scyllaGuide } from "./lanes.mjs";

export const authoredKnowledgeTopics = () =>
  packDefinitions.flatMap((pack) =>
    (pack.topics || []).map((topic) => ({ ...topic, packId: pack.id })),
  );

export function recordPublicKnowledge(world, event, settled, hands) {
  const actorId = event.actorId, assist = world.actors[actorId]?.levelQuest?.assist;
  if (settled && assist?.kind === "item" && assist.want.step?.verb === "bring" &&
      assist.source === assist.want.target && world.items[assist.source]?.holder === actorId)
    settled = [...settled, { actorId, want: assist.want }];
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
export function relayTalkOpen(world, actor, target) {
  if (nextRequest(world, actor, target) || nextRequest(world, target, actor)) return true;
  return controlledByHuman(world, actor) && relayedTopics.some((topic) =>
    ((canHearSource(world, target, actor, topic) || canRetell(world, target, actor, topic)) &&
      canSpeak(world, target)) ||
    (canRetell(world, actor, target, topic) && canSpeak(world, actor)));
}

function tellAuthored(world, event, marker, addLog) {
  if (!marker) return false;
  const { speaker, listener, locationId } = marker;
  const witnesses = [speaker, listener];
  const line = {
    kind: "dialogue",
    actorId: speaker,
    targetId: listener,
    locationId,
    cast: witnesses,
    witnesses,
    sourceSeq: event.seq,
  };
  if (!applyTalkDisclosure(world, marker, line)) return false;
  addLog?.(world, people[speaker].name, world.knowledge.facts[marker.factId].text, line);
  return true;
}

function relayTopic(world, action, event, choice, pairs, topic, addLog) {
  if (choice?.topicId === topic.id && canSpeak(world, action.target)) {
    return tellAuthored(world, event, reserveKnowledge(world, action.target, action.actor, event,
      [{ ...topic, said: true, commitChoice: true }]), addLog);
  }
  for (const [speaker, listener] of pairs) {
    const said = canHearSource(world, speaker, listener, topic);
    const memory = world.knowledge?.known?.[speaker]?.[topic.id];
    if ((!said && !(canRetell(world, speaker, listener, topic) &&
      (memory.kind === "witnessed" || memory.learnedTurn < world.turn))) ||
      !canSpeak(world, speaker)) continue;
    const marker = reserveKnowledge(world, speaker, listener, event, [{ ...topic, said }]);
    if (marker?.factId === topic.id && tellAuthored(world, event, marker, addLog)) return true;
  }
  return false;
}

function currentRequest(world, fact, listener) {
  const owner = fact.source.actorId, want = world.actors[owner]?.want;
  return want && entityActive(world, owner) && revealed(world, owner, want, listener) &&
    fact.text === questText(world, owner, want);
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

export function shareRequests(world, actor, target, event, addLog) {
  if (actor === target || !world.actors[target] || world.actors[actor].place !== world.actors[target].place ||
      awayAvatar(world, actor) || awayAvatar(world, target)) return;
  for (const [speaker, listener] of [[actor, target], [target, actor]]) {
    const fact = nextRequest(world, speaker, listener, world.turn);
    if (fact && tellAuthored(world, event, reserveQuest(world, fact.id, speaker, listener, event), addLog)) {
      recallQuest(world, listener, fact.id);
      copyQuote(world, fact.source.actorId, speaker, listener);
    }
    const want = world.actors[speaker].want;
    if (want && !humanAvatar(speaker) && !controlledByHuman(world, listener) &&
        canSpeak(world, speaker) && revealed(world, speaker, want, listener))
      learnTold(world, speaker, listener, want);
  }
}

const reserveKnowledge = (world, speaker, listener, event, topics) =>
  reserveFact(world, speaker, listener, event, topics, fact => !world.actors[fact.source.actorId]);

export function talkKnowledge(world, action, event, choice, addLog) {
  const visible = humanPresent(world, action.actor) || humanPresent(world, action.target);
  shareRequests(world, action.actor, action.target, event, visible ? addLog : null);
  const pairs = [
    [action.actor, action.target],
    [action.target, action.actor],
  ];
  const traveler = controlledByHuman(world, action.actor);
  if (traveler) pairs.reverse();
  if (traveler)
    for (const topic of relayedTopics)
      if ((!choice?.topicId || choice.topicId === topic.id) &&
        relayTopic(world, action, event, choice, pairs, topic, addLog)) return;
  for (const [speaker, listener] of pairs) {
    if (!canSpeak(world, speaker)) continue;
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
    if (traveler && speaker === action.target) {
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
      if (tellAuthored(world, event, marker, addLog)) break;
    }
    const lane = scyllaGuide(speaker) ? null : laneToTell(world, speaker, listener);
    const port = lane && atPort(world, speaker) && !topics.some((t) => t.said);
    if (port && reserveLaneKnowledge(world, speaker, listener, event, lane))
      break;
    const marker = reserveKnowledge(world, speaker, listener, event, topics);
    if (marker) {
      if (recentOutcome(world, world.knowledge.facts[marker.factId]))
        tellAuthored(world, event, marker, visible ? addLog : null);
      break;
    }
    if (
      lane &&
      !port &&
      reserveLaneKnowledge(world, speaker, listener, event, lane)
    )
      break;
  }
}

export function applyTalkDisclosure(world, marker, line) {
  const { actorId: speaker, locationId: location } = line;
  const heard = commitDisclosure(world, marker, speaker, location);
  if (!heard) return null;
  const { factId, listener, turn } = heard;
  line.disclosedFactId = factId;
  // Generated words may already have been published by the streaming path.
  // Native lines receive their marker here before addLog records them.
  const remembered = world.placeDialogue?.[location]?.find((r) => r.seq === line.seq);
  if (remembered) remembered.disclosedFactId = factId;
  const { kind, topic } = world.knowledge.facts[factId].source;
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
