// A ship lies moored in the water behind its quay, so boarding is a few steps
// up a gangplank instead of a road over dry land. Each offset carries the
// dock's standing frame to the ship's: the ship's centre sits that far away,
// with its deck a little below the quay. quay is how far the quay's edge lies
// in front of where a traveller stands.
const berths = new Map([
  ["greek-piraeus", { offset: [0, -0.15, -6.6], quay: 2.55 }],
  ["greek-harbor", { offset: [2.3, -0.12, -4.4], quay: 1.25 }],
]);
const ships = new Set(["greek-ship"]);

// The berth between a ship and one of its docks, or null for any other pair.
export function berth(a, b) {
  const [ship, dock] = ships.has(a) ? [a, b] : [b, a];
  const moor = ships.has(ship) && berths.get(dock);
  return moor ? { ship, dock, ...moor } : null;
}

// Where the departing scene sits in the destination's frame.
export function berthShift(a, b) {
  const { ship, offset } = berth(a, b);
  return a === ship ? offset : offset.map((n) => -n);
}

const BEAM = 1.66;

// Footing from one standing point to the other: along the quay floor to its
// edge, up or down the plank, and across the deck. p and q share a frame.
export function gangplank(a, b, p, q) {
  const { ship, quay } = berth(a, b);
  const boarding = ship === b;
  const [dock, deck] = boarding ? [p, q] : [q, p];
  const edge = [dock[0], dock[1], dock[2] - quay];
  const side = [deck[0], deck[1], deck[2] + BEAM];
  const ends = [];
  for (let i = 1; i <= 3; i++) ends.push([dock[0], dock[1], dock[2] - quay * i / 3]);
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    ends.push(edge.map((n, k) => n + (side[k] - n) * t));
  }
  for (let i = 1; i <= 3; i++) ends.push([deck[0], deck[1], side[2] - BEAM * i / 3]);
  ends.pop();
  if (!boarding) ends.reverse();
  const decks = ends.slice(1).map((end, i) => ({ a: ends[i], b: end, stepped: false }));
  const plank = { a: edge, b: side };
  return {
    form: "gangway", sign: Math.sign(q[2] - p[2]) || 1, ends, decks, plank,
    center: (edge[0] + side[0]) / 2, y: (edge[1] + side[1]) / 2, z: (edge[2] + side[2]) / 2,
    halfSpan: 0, width: 0, rise: q[1] - p[1], depth: q[2] - p[2],
  };
}

const oak = "#613a32", plankwood = ["#ba754a", "#a86642", "#b36a4b"], rope = "#cfae7a", brass = "#ca8444";

// The plank itself: cleated boards between the quay edge and the ship's rail,
// with a rope hand line on each side.
export function drawGangplank({ quad, beam, cylinder }, { plank: { a, b } }) {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const length = Math.hypot(dx, dz) || 1;
  const across = [dz / length * 0.48, 0, -dx / length * 0.48];
  const at = (t, lane, lift = 0) => [
    a[0] + dx * t + across[0] * lane,
    a[1] + (b[1] - a[1]) * t + lift,
    a[2] + dz * t + across[2] * lane,
  ];
  const n = Math.max(4, Math.round(length / 0.32));
  for (let i = 0; i < n; i++) {
    const s = i / n, e = (i + 1) / n;
    quad(plankwood[i % 3], [at(s, -1), at(s, 1), at(e, 1), at(e, -1)]);
    quad(oak, [at(s, -1, -0.06), at(e, -1, -0.06), at(e, 1, -0.06), at(s, 1, -0.06)]);
    beam(i % 2 ? oak : "#8a4f35", at(s, -0.9, 0.006), at(s, 0.9, 0.006), 0.012);
  }
  for (const side of [-1, 1]) {
    beam(oak, at(0, side, -0.04), at(1, side, -0.04), 0.07);
    for (const t of [0, 1]) {
      cylinder(oak, at(t, side * 1.08, -0.05), 0.98, 0.05, 0.042, undefined, 1, 6);
      cylinder(brass, at(t, side * 1.08, 0.92), 0.06, 0.07, 0.06, undefined, 1, 6);
    }
    let previous = at(0, side * 1.08, 0.93);
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const next = at(t, side * 1.08, 0.93 - 0.22 * 4 * t * (1 - t));
      beam(rope, previous, next, 0.022);
      previous = next;
    }
  }
}
