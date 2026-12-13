// The old courtyard is the junction with the waterfront. Y is height in metres.
export const sites = [
  ["sanctuary", 2.31, -13.08, "sanctuary-dawn", "sanctuary-night"],
  ["palace", 1.72, -12.12, "palace-day", "palace-night"],
  ["well", 1.3584, -11.46, "market-well-day", "market-well-night"],
  ["courtyard", 1.3584, -11.46, "courtyard-day", "courtyard-night"],
  ["gate", 1.3584, -11.46, "city-gate-closed-day", "city-gate-closed-night", "city-gate-day", "city-gate-night"],
  ["battlefield", 1.08, -12.13, "burial-ground-dusk", "burial-ground-night"],
  ["cithaeron", 1.72, -13.9, "bacchae-cithaeron-day", "bacchae-cithaeron-night"],
  ["cithaeron-shrine", 2.49, -15.3, "repertoire-greek-cithaeron-shrine"],
  ["seven-gates", 2.23, -14.4, "repertoire-greek-seven-gates-closed-day",
    "repertoire-greek-seven-gates-closed-night", "repertoire-greek-seven-gates", "repertoire-greek-seven-gates-night"],
  ["cadmea-street", 2.45, -13.3, "repertoire-greek-cadmea-street"],
  ["oedipus-court", 2.85, -14, "repertoire-greek-oedipus-court"],
].map(([name, y, z, ...files], i) => ({
  id: "greek-" + name, x: (i - 4) * 8, y, z,
  art: files.map(file => "./assets/greek-drama/" + file + ".webp"),
}));

// The flat landings leave room for the pair to turn. The builder and the
// walkers use exactly the same slopes between them.
export const paths = sites.slice(1).map((b, i) => {
  const a = sites[i];
  return {
    from: a.id, to: b.id, departureX: 0.31, arrivalX: 0.31, follow: true,
    points: [
      [a.x, a.y, a.z], [a.x + 2, a.y, a.z],
      [b.x - 2, b.y, b.z], [b.x, b.y, b.z],
    ],
  };
});

export function roadHeight(x) {
  const i = Math.floor(x / 8) + 4;
  const a = sites[i], b = sites[i + 1];
  if (!a || !b) return (i < 0 ? sites[0] : sites.at(-1)).y;
  return a.y + (b.y - a.y) * Math.max(0, Math.min(1, (x - a.x - 2) / 4));
}

// Only a new, witnessed conversation cues the pair. Repainting the same
// turn must not repeat the approach, even if more dialogue arrives.
export function conversationStart(previous, world, place, viewer, now) {
  if (viewer !== "vale" || previous?.traveler !== viewer ||
      previous.id !== place || previous.seed !== world.run.seed) return;
  if (world.turn === previous.turn) return previous.talk;
  if (world.turn !== previous.turn + 1) return;
  const heard = world.log.some(e => e.turn === world.turn && e.kind === "action" &&
    e.verb === "talk" && e.locationId === place && e.actorId === viewer &&
    e.targetId === "greek-ismene" && e.witnesses?.includes(viewer));
  if (heard) return now;
}
