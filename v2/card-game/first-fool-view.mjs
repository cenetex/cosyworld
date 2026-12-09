import {
  firstFoolProgress,
  LISTENER,
  currentActor,
  legalActions,
} from "./rules.mjs";

const reading = "The Listener is here for a reading.";
const canRead = (world, known) =>
  known(LISTENER) &&
  legalActions(world).some(
    (action) => action.kind === "talk" && action.target === LISTENER,
  );

export function firstFoolBeat(world, beat, known) {
  if (!beat || beat.pending || beat.dream) return beat;
  const progress = firstFoolProgress(world, currentActor(world));
  if (progress?.phase !== "called" || !canRead(world, known)) return beat;
  return {
    ...beat,
    actions: [...beat.actions, { kind: "want_met", icon: "✦", text: reading }],
  };
}
