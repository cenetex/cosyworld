import {
  firstFoolProgress,
  LISTENER,
  recordOf,
  currentActor,
  legalActions,
  nameOf,
} from "./rules.mjs";
import { foolInscription, MAX_HELD, slotsUsed } from "./rules.mjs";

const reading = "The Listener is here for a reading.";
const canRead = (world, known) =>
  known(LISTENER) &&
  legalActions(world).some(
    (action) => action.kind === "talk" && action.target === LISTENER,
  );

export function firstFoolNote(world, known) {
  const actor = currentActor(world);
  const person = world.actors[actor],
    record = person.arcana;
  if (record?.foolAt === null) return foolInscription(actor, null);
  if (
    record?.foolAt &&
    !record.foolPath &&
    record.level === 1 &&
    !record.need &&
    !record.paid
  ) {
    if (slotsUsed(person) >= MAX_HELD)
      return "Finish or set down a quest to choose your path.";
    return record.sale
      ? "Visit the Listener for a reading, or check your avatar for a path."
      : "Select your avatar to choose your next tarot card.";
  }
  const progress = firstFoolProgress(world, actor);
  if (progress?.phase === "called" && canRead(world, known)) return reading;
  if (progress?.phase === "offered") {
    const { offer } = recordOf(world, actor);
    if (offer === world.actors[actor].place)
      return "The Listener has a card for you.";
    return known(offer)
      ? `The Listener has your card at ${nameOf(offer)}.`
      : "The Listener is keeping your card.";
  }
  return "";
}

export function firstFoolBeat(world, beat, known) {
  if (!beat || beat.pending || beat.dream) return beat;
  const progress = firstFoolProgress(world, currentActor(world));
  if (progress?.phase !== "called" || !canRead(world, known)) return beat;
  return {
    ...beat,
    actions: [...beat.actions, { kind: "want_met", icon: "✦", text: reading }],
  };
}
