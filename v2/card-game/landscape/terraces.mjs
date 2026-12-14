const districts = [
  {
    name: "radio",
    sites: {
      "ratiradio-staff-kitchen": [0, 0],
      "ratiradio-dispatch-window": [1.68, -0.94],
      "ratiradio-listening-room": [3.6, -0.22],
      "ratiradio-broadcast-booth": [5.4, -1.38],
    },
  },
  {
    name: "campus",
    sites: {
      "ruby-high-courtyard": [0, 0],
      "ruby-high-cafeteria": [0, 0],
      "ruby-high-homeroom": [1.8, -0.81],
      "ruby-high-library": [1.8, -0.81],
      "ruby-high-greenhouse": [1.8, -1.06],
      "ruby-high-science-lab": [3.6, -0.13],
    },
  },
];
const halfSpan = 3.35, landing = 0.66, run = 2.16;
const end = landing + run;

export function terrace(a, b) {
  for (const { name, sites } of districts) {
    if (!Object.hasOwn(sites, a) || !Object.hasOwn(sites, b)) continue;
    const [y, z] = sites[a], [v, d] = sites[b];
    const rise = v - y;
    if (!rise || Math.abs(rise) > 2) return;
    return {
      district: name, index: Object.keys(sites).indexOf(rise > 0 ? a : b),
      halfSpan, width: 2 * (5.15 + halfSpan), rise, depth: d - z,
    };
  }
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
