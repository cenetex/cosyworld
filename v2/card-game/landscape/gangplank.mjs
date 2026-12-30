// A ship lies moored in the water behind its quay, so boarding is a few steps
// up a gangplank instead of a road over dry land. Each offset carries the
// dock's standing frame to the ship's: the ship's centre sits that far away,
// with its deck a little below the quay. quay lists the turns a traveller
// takes from where they stand to the plank's foot; deck is where the plank
// lands, from where they stand aboard; fairway is the ship's open water.
const astern = [0, 1.66];
const berths = new Map([
  ["greek-piraeus", { fairway: [-9, -0.8], offset: [0, -0.15, -5.56], quay: [[0, -2.55]], deck: astern }],
  ["greek-harbor", { fairway: [10, 0.9], offset: [2, -0.28, 1.25], quay: [[0, -1.35], [1.1, -1.65], [1.1, -2.35]], deck: astern }],
  // The Scylla's docks: each berth is clear of the dock's own rocks, sheds and boats.
  ["greek-pagasae", { fairway: [-7.4, -4.2], offset: [-4, -0.15, -6], quay: [[-4, -1], [-4, -2.55]], deck: astern }],
  ["greek-thrace", { fairway: [7.6, -4.4], offset: [4, -0.15, -6], quay: [[4, -1], [4, -2.55]], deck: astern }],
  ["greek-tauris", { fairway: [-3.7, -8], offset: [-4.5, -0.15, -8.8], quay: [[-3.9, -1], [-3.9, -2.55]], deck: astern }],
  ["greek-ajax-landing", { fairway: [4.4, 0], beside: 0, offset: [4, -0.15, -6], quay: [[4, -1], [4, -2.55]], deck: astern }],
  ["greek-troy-beach", { fairway: [12, 1], offset: [-4.2, -0.15, -6], quay: [[-4.2, -1], [-4.2, -2.55]], deck: astern }],
  // Aulis: the ship lies behind the waiting tents' quay, clear of their pennant posts.
  ["greek-aulis", { fairway: [-6, -1.6], beside: 0, offset: [2, -0.15, -5.35], quay: [[2, -1], [2, -2.55]], deck: astern }],
  // An island cave or a shore tomb opens onto the water with no quay of its
  // own: a timber jetty runs straight out of its mouth, and the ship lies
  // beside the jetty's end, bow or stern to it, the plank over her end.
  // The jetty turns at its end to meet the plank square, so the plank's posts
  // stand clear of the walk out along it.
  ["greek-lemnos", { fairway: [10, 0.9], offset: [5.5, -0.15, 6.4], quay: [[0, 3.4], [0, 6.4], [0.9, 6.4]], deck: [-3.4, 0], pier: true }],
  ["greek-sicily", { fairway: [-9.9, 2.6], offset: [-7.3, -0.15, 6.4], quay: [[0, 3.4], [0, 6.4], [-0.9, 6.4]], deck: [5.2, 0], pier: true }],
  ["greek-egypt-tomb", { fairway: [-7.3, -4.2], offset: [-7.3, -0.15, 6.4], quay: [[0, 3.4], [0, 6.4], [-0.9, 6.4]], deck: [5.2, 0], pier: true }],
  // Black Pond: the ship lies in the open water just off the bank.
  ["pond", { fairway: [13, 0], beside: .85, offset: [3.65, -0.39, 2.48], quay: [[0.6, -0.4]], deck: astern }],
  // Willow Landing: out of the river mist the ship lies in the backwater
  // behind the canoe, its stern to the sandy island.
  ["willows-landing", { fairway: [9, 0], beside: 0, offset: [1.8, 0.2, -10.5], quay: [[1.4, -1.5]], deck: astern }],
  // Sail loft: its deck runs out over the water at the back, and the ship lies
  // off the deck's far edge, so the loft is boarded over the stern like a quay.
  ["loft", { fairway: [9, 0], beside: 0, offset: [0.9, 0.2, -11.3], quay: [[0.9, -1.4], [0.9, -7.35]], deck: astern }],
  // Out along the Signal Jetty's pier, then across to the bow of the ship lying off it.
  ["hoppycat-signal-jetty", { fairway: [-13, 0], offset: [-6.3, -0.15, -9.7], quay: [[0.9, -2.5], [0.9, -9.7], [0.3, -9.7]], deck: [5.2, 0] }],
]);
const ships = new Set(["greek-ship", "greek-scylla"]);

// The berth between a ship and one of its docks, or null for any other pair.
export function berth(a, b) {
  const [ship, dock] = ships.has(a) ? [a, b] : [b, a];
  const moor = ships.has(ship) && berths.get(dock);
  return moor ? { ship, dock, ...moor } : null;
}

export function onFairway(originOf, u, v) {
  for (const [dock, { offset, fairway }] of berths) {
    const [x, , z] = originOf(dock);
    for (let s = 0; s <= 1; s += .25) {
      const east = u - x - offset[0] - fairway[0] * s, south = v - z - offset[2] - fairway[1] * s;
      if (Math.abs(east) < 10.5 && south > -6 && south < 12) return true;
    }
  }
  return false;
}

// Where the departing scene sits in the destination's frame.
export function berthShift(a, b) {
  const { ship, offset } = berth(a, b);
  return a === ship ? offset : offset.map((n) => -n);
}

// Footing from one standing point to the other: along the quay floor to the
// plank's foot, up or down the plank, and across the deck. p and q share a frame.
export function gangplank(a, b, p, q) {
  const { ship, quay, deck: landing, pier } = berth(a, b);
  const boarding = ship === b;
  const [dock, deck] = boarding ? [p, q] : [q, p];
  const turns = quay.map(([x, z]) => [dock[0] + x, dock[1], dock[2] + z]);
  const edge = turns.at(-1);
  const side = [deck[0] + landing[0], deck[1], deck[2] + landing[1]];
  const ends = [];
  const walk = (from, to, n) => {
    for (let i = 1; i <= n; i++) ends.push(from.map((v, k) => v + (to[k] - v) * i / n));
  };
  const steps = (from, to) => Math.max(2, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.85));
  let at = dock;
  for (const turn of turns) {
    walk(at, turn, steps(at, turn));
    at = turn;
  }
  walk(edge, side, 8);
  walk(side, deck, steps(side, deck));
  ends.pop();
  if (!boarding) ends.reverse();
  const decks = ends.slice(1).map((end, i) => ({ a: ends[i], b: end, stepped: false }));
  const plank = { a: edge, b: side };
  return {
    form: "gangway", sign: Math.sign(q[2] - p[2]) || 1, ends, decks, plank,
    ...(pier && { pier: [dock, ...turns] }),
    center: (edge[0] + side[0]) / 2, y: (edge[1] + side[1]) / 2, z: (edge[2] + side[2]) / 2,
    halfSpan: 0, width: 0, rise: q[1] - p[1], depth: q[2] - p[2],
  };
}

const oak = "#613a32", plankwood = ["#ba754a", "#a86642", "#b36a4b"], rope = "#cfae7a", brass = "#ca8444";

// A timber jetty along the walk from a dock's mouth to the plank's foot: a
// planked deck on cross beams, piles down into the water, a low rail of posts.
// It starts where the dock's own floor ends, so the two never fight.
const floorEdge = 3.2, pierHalf = 0.68;
function drawPier({ quad, beam, cylinder }, points) {
  const [start] = points;
  const runs = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const from = i === 1 ? [a[0], a[1], start[2] + floorEdge] : a;
    // Each run reaches past its corner by half the jetty's width, so the corners close.
    const length = Math.hypot(b[0] - from[0], b[2] - from[2]);
    if (length < 0.05) continue;
    const ux = (b[0] - from[0]) / length, uz = (b[2] - from[2]) / length;
    const tail = i < points.length - 1 ? pierHalf : 0.5;
    runs.push({ a: from, b: [b[0] + ux * tail, b[1], b[2] + uz * tail], ux, uz });
  }
  for (const { a, b, ux, uz } of runs) {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const nx = uz * pierHalf, nz = -ux * pierHalf;
    const at = (t, side, lift = 0) => [a[0] + (b[0] - a[0]) * t + nx * side, a[1] - 0.012 + lift, a[2] + (b[2] - a[2]) * t + nz * side];
    const n = Math.max(2, Math.round(length / 0.34));
    for (let i = 0; i < n; i++) {
      const s = i / n, e = (i + 1) / n;
      quad(plankwood[i % 3], [at(s, -1), at(s, 1), at(e, 1), at(e, -1)]);
      quad(oak, [at(s, -1, -0.09), at(e, -1, -0.09), at(e, 1, -0.09), at(s, 1, -0.09)]);
      for (const side of [-1, 1]) quad(oak, side < 0
        ? [at(s, -1), at(e, -1), at(e, -1, -0.09), at(s, -1, -0.09)]
        : [at(e, 1), at(s, 1), at(s, 1, -0.09), at(e, 1, -0.09)]);
    }
    for (let k = 0, piles = Math.max(2, Math.ceil(length / 1.3)); k <= piles; k++) {
      const t = k / piles;
      beam(oak, at(t, -1.02, -0.1), at(t, 1.02, -0.1), 0.06);
      for (const side of [-1, 1]) {
        const foot = at(t, side * 1.05, -1.1);
        cylinder(oak, foot, 1.32, 0.075, 0.065, undefined, 0.9, 6);
      }
    }
  }
}

// The plank itself: cleated boards between the quay edge and the ship's rail,
// with a rope hand line on each side.
export function drawGangplank(kit, link) {
  if (link.pier) drawPier(kit, link.pier);
  plankway(kit, link);
}
export function plankSpan({ a, b }) {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const length = Math.hypot(dx, dz) || 1;
  const across = [dz / length * 0.48, 0, -dx / length * 0.48];
  return { dx, dz, length, across };
}

function plankway({ quad, beam, cylinder }, { plank: { a, b } }) {
  const { dx, dz, length, across } = plankSpan({ a, b });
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
