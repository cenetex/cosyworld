export function inkRegion(id, pack) {
  if (id?.startsWith("greek-")) return "greek";
  if (id?.startsWith("elysium-")) return "void";
  if (
    ["pond", "attic", "station", "behind-station"].includes(id) ||
    pack === "shared-homes"
  )
    return "pond";
  return pack ? "world" : null;
}

export function stageModelAllowed(actor, portrait, state) {
  return Boolean(
    inkRegion(state.locationId, state.pack) &&
      actor.id &&
      !state.obscured &&
      !state.reviewing &&
      !state.drawn &&
      (!state.held || state.prop === state.held) &&
      !state.shade &&
      !state.combat &&
      actor.presence === "present" &&
      (actor.rest || ["listen", "speak", "walk"].includes(actor.pose)) &&
      actor.movement?.kind !== "leave" &&
      (actor.rest || (portrait && actor.cutout === "./" + portrait)),
  );
}
