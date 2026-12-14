const radio = ["staff-kitchen", "dispatch-window", "listening-room", "broadcast-booth"].map(
  (room) => "ratiradio-" + room,
);
const levels = [0, 1.68, 3.6, 5.4];
const halfSpan = 3.35, landing = 0.66, run = 2.16;
const end = landing + run;

export function terrace(a, b) {
  const i = radio.indexOf(a), j = radio.indexOf(b);
  if (i < 0 || j < 0 || Math.abs(i - j) !== 1) return;
  const index = Math.min(i, j);
  return {
    index, halfSpan, width: 2 * (5.15 + halfSpan),
    rise: levels[j] - levels[i],
    depth: (j - i) * [-0.94, 0.72, -1.16][index],
  };
}

export function flights(link, center, y, z) {
  const height = Math.abs(link.rise) / 2;
  const depth = Math.sign(link.rise) * link.depth;
  const point = (u, v, d) => [center + u, y + height * v, z + depth * d];
  const ends = [
    point(-halfSpan, -1, -0.5), point(-end, -1, -0.5),
    point(-landing, 0, 0), point(landing, 0, 0),
    point(end, 1, 0.5), point(halfSpan, 1, 0.5),
  ];
  const decks = [];
  const steps = [];
  for (let k = 1; k < ends.length; k++) {
    const a = ends[k - 1], b = ends[k];
    const count = a[1] === b[1] ? 1 : 6;
    const pitch = (b[0] - a[0]) / count;
    decks.push([a, b]);
    for (let i = 0; i < count; i++) {
      const p = a.map((v, j) => v + ((i + 0.5) * (b[j] - v)) / count);
      steps.push({ p, pitch });
    }
  }
  return { center, y, z, ends, decks, steps };
}
