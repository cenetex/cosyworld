import { talkedDirectly } from "../conversation.mjs";
import { expressionOf } from "../expression.mjs";
import { controlledByHuman } from "../human-cast.mjs";
import {
  commitDisclosure,
  knowsFact,
  reserveKnowledge,
  reserveLaneKnowledge,
  restoreTopic,
} from "../knowledge.mjs";
import {
  applyPackChoice,
  conditionsMet,
  packDefinition,
  packDefinitions,
  packTalkChoice,
  TAURIS_DELIVERY,
  TAURIS_LETTER,
  TAURIS_RECIPIENT,
} from "../pack-registry.mjs";
import { learnLane } from "../pack-transport.mjs";
import { people } from "./catalog.mjs";
import { unbelieved, voiced } from "./forms.mjs";
import { atPort, laneToTell, scyllaDirections, scyllaGuide } from "./lanes.mjs";

export const authoredKnowledgeTopics = () =>
  packDefinitions.flatMap((pack) =>
    (pack.topics || []).map((topic) => ({ ...topic, packId: pack.id })),
  );

const ajaxEvidence = (topic) =>
  topic.packId === "greek-drama" && topic.choiceId?.startsWith("greek-ajax-");
const taurisLetter = () => packDefinition("greek-drama")?.topics?.find((t) => t.id === TAURIS_LETTER);
const receipts = (world) => world.packs?.["greek-drama"]?.receipts ?? {};
const canSpeak = (world, who) =>
  expressionOf(voiced(world, who, people[who])) === "speech" && !unbelieved(world, who);
const canRetell = (world, speaker, listener, topic) =>
  knowsFact(world, speaker, topic.id) && !knowsFact(world, listener, topic.id) &&
  (listener !== TAURIS_RECIPIENT || Object.hasOwn(receipts(world), TAURIS_DELIVERY));
const canHearSource = (world, speaker, listener, topic) =>
  speaker === topic.speaker && world.actors[speaker].place === topic.at &&
  Object.hasOwn(receipts(world), topic.choiceId) && !knowsFact(world, listener, topic.id);
export function restoreTaurisLetter(world) {
  if (world.knowledge?.facts?.[TAURIS_LETTER]) return;
  const pack = packDefinition("greek-drama");
  const topic = taurisLetter();
  const turn = topic && receipts(world)[topic.choiceId];
  if (turn === undefined) return;
  const oldText = pack.choices.find((c) => c.id === topic.choiceId)?.text;
  const hearing = (world.log || []).find((e) => e.turn === turn && e.kind === "action" &&
    e.verb === "talk" && !e.generated && e.targetId === topic.speaker &&
    e.locationId === topic.at && e.text === oldText && talkedDirectly(world, e.actorId, topic.speaker));
  if (hearing) restoreTopic(world, { ...topic, packId: pack.id }, hearing.actorId, hearing);
}
export function letterTalkOpen(world, actor, target) {
  const topic = taurisLetter();
  return topic && controlledByHuman(world, actor) && (
    (canSpeak(world, target) && (canHearSource(world, target, actor, topic) ||
      canRetell(world, target, actor, topic))) ||
    (canSpeak(world, actor) && canRetell(world, actor, target, topic))
  );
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
  addLog(world, people[speaker].name, world.knowledge.facts[marker.factId].text, line);
  return true;
}

function relayLetter(world, action, event, choice, pairs, addLog) {
  const authored = taurisLetter();
  if (!authored || !controlledByHuman(world, action.actor)) return false;
  const topic = { ...authored, packId: "greek-drama" };
  if (choice?.topicId === topic.id && canSpeak(world, action.target)) {
    return tellAuthored(world, event, reserveKnowledge(world, action.target, action.actor, event,
      [{ ...topic, said: true, commitChoice: true }]), addLog);
  }
  for (const [speaker, listener] of pairs) {
    if (!canSpeak(world, speaker)) continue;
    const said = canHearSource(world, speaker, listener, topic);
    const memory = world.knowledge?.known?.[speaker]?.[topic.id];
    if (!said && !(canRetell(world, speaker, listener, topic) &&
      (memory.kind === "witnessed" || memory.learnedTurn < world.turn))) continue;
    const marker = reserveKnowledge(world, speaker, listener, event, [{ ...topic, said }]);
    if (marker?.factId === topic.id && tellAuthored(world, event, marker, addLog)) return true;
  }
  return false;
}

export function talkKnowledge(world, action, event, choice, addLog) {
  const pairs = [
    [action.actor, action.target],
    [action.target, action.actor],
  ];
  const traveler = controlledByHuman(world, action.actor);
  if (traveler) pairs.reverse();
  if ((!choice?.topicId || choice.topicId === TAURIS_LETTER) &&
    relayLetter(world, action, event, choice, pairs, addLog)) return;
  for (const [speaker, listener] of pairs) {
    if (!canSpeak(world, speaker)) continue;
    const topics = authoredKnowledgeTopics().flatMap((topic) => {
      const selected =
        topic.id === choice?.topicId &&
        speaker === action.target &&
        listener === action.actor;
      if (selected) return [{ ...topic, said: true, commitChoice: true }];
      return topic.id !== TAURIS_LETTER && conditionsMet(world, topic.packId, topic.requires, listener)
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
    if (reserveKnowledge(world, speaker, listener, event, topics)) break;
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
