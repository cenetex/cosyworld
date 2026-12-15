export const sites = [
  ["sanctuary", -45, 5.62, -17.85, "sanctuary-dawn", "sanctuary-night"],
  ["palace", -33, 4.34, -14.92, "palace-day", "palace-night"],
  ["well", -21, 2.46, -13.21, "market-well-day", "market-well-night"],
  ["courtyard", -8, 1.3584, -11.46, "courtyard-day", "courtyard-night"],
  ["gate", 0, 1.3584, -11.46, "city-gate-closed-day", "city-gate-closed-night", "city-gate-day", "city-gate-night"],
  ["battlefield", 10, 0.51, -10.54, "burial-ground-dusk", "burial-ground-night"],
  ["cithaeron", 21, 2.38, -14.39, "bacchae-cithaeron-day", "bacchae-cithaeron-night"],
  ["cithaeron-shrine", 33, 4.94, -18.1, "repertoire-greek-cithaeron-shrine"],
  ["seven-gates", 44, 3.14, -15.47, "repertoire-greek-seven-gates-closed-day",
    "repertoire-greek-seven-gates-closed-night", "repertoire-greek-seven-gates", "repertoire-greek-seven-gates-night"],
  ["cadmea-street", 54, 3.81, -12.33, "repertoire-greek-cadmea-street"],
  ["oedipus-court", 65, 5.18, -15.76, "repertoire-greek-oedipus-court"],
].map(([name, x, y, z, ...files]) => ({
  id: "greek-" + name, x, y, z,
  art: files.map(file => "./assets/greek-drama/" + file + ".webp"),
}));

export const paths = sites.slice(1).map((b, i) => {
  const a = sites[i];
  const left = a.x + (a.id === "greek-courtyard" ? 6 : 2);
  const right = b.x - (b.id === "greek-courtyard" ? 6 : 2);
  const points = [[a.x, a.y, a.z]];
  const bend = [.78, -.63, .25, 0, -.59, 1.28, -1.12, -.87, .81, 1.04][i];
  if (left < right) {
    for (let step = 0; step <= 8; step++) {
      const u = step / 8;
      const turn = u * u * (3 - 2 * u);
      points.push([
        left + u * (right - left),
        a.y + (b.y - a.y) * turn,
        a.z + (b.z - a.z) * turn + bend * Math.sin(Math.PI * u) ** 2,
      ]);
    }
  } else points.push([left, a.y, a.z]);
  points.push([b.x, b.y, b.z]);
  return { from: a.id, to: b.id, departureX: .31, arrivalX: .31, follow: true, points };
});

const road = [paths[0].points[0], ...paths.flatMap(path => path.points.slice(1))];
function profile(x, axis) {
  const i = road.findIndex(point => point[0] > x);
  if (i <= 0) return (i === 0 ? road[0] : road.at(-1))[axis];
  const a = road[i - 1], b = road[i];
  return a[axis] + (b[axis] - a[axis]) * (x - a[0]) / (b[0] - a[0]);
}
export const roadHeight = x => profile(x, 1);
export const roadDepth = x => profile(x, 2);

export function conversationTarget(previous, world, place, viewer) {
  if (previous?.traveler !== viewer ||
      previous.id !== place || previous.seed !== world.run?.seed) return;
  if (world.turn !== previous.turn + 1) return;
  return world.log.findLast(e => e.turn === world.turn && e.kind === "action" &&
    e.verb === "talk" && e.locationId === place && e.actorId === viewer &&
    e.witnesses?.includes(viewer))?.targetId;
}
