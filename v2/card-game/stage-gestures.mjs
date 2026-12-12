// Display only a witnessed, committed change. Catch-up, review and a first
// render have no previous hand on screen from which to start the motion.
export function visibleGift(world, previous, place, viewer, closed) {
  if (!previous || previous.place !== place || previous.viewer !== viewer ||
      previous.seed !== world.run.seed || previous.turn + 1 !== world.turn) return;
  return world.log.findLast(e =>
    e.seq > previous.seq && e.turn === world.turn && e.locationId === place &&
    e.kind === "action" && !e.generated && e.verb === "give" && e.accepted === true &&
    e.witnesses?.includes(viewer) && e.actorId !== e.targetId &&
    world.items[e.itemId]?.holder === e.targetId &&
    ![e.actorId, e.targetId, e.itemId].some(closed));
}
