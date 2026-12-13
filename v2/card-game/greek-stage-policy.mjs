export function stageModelAllowed(actor, portrait, state) {
  return Boolean(
    state.locationId?.startsWith("greek-") &&
      !state.obscured &&
      !state.reviewing &&
      !state.drawn &&
      !state.held &&
      !state.shade &&
      !state.combat &&
      actor.presence === "present" &&
      ["listen", "speak", "walk"].includes(actor.pose) &&
      actor.movement?.kind !== "leave" &&
      portrait &&
      actor.cutout === "./" + portrait,
  );
}
