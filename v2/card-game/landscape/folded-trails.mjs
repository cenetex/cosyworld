import { approachVault, isVault } from "./portals.mjs";
import { spiral } from "./spiral.mjs";

const fans = {
  "greek-argos-tomb": {
    "greek-argos-palace": [0, 8.5, 2.1, 14],
  },
  "greek-scylla": {
    "greek-troy-beach": [-6, 1, -11, 10],
  },
  "greek-ajax-landing": {
    "greek-greek-camp": [-6, 2, -9, 11],
  },
  "greek-battlefield": {
    "greek-polynices-hollow": [1.5, -5, -1.5, -11.5],
  },
  clearing: {
    belfry: [-9, -2, -20, -1],
    pavilion: [-5, -7, -9, -11],
    theatre: [-6, 6, -10, 5],
    pond: [1, -7, 8, -16.98],
    loft: [13, -6, 35, -8],
    glasshouse: [12, 1, 20, 10],
    hill: [4, 8, 11, 9],
  },
  // Out of the shrine's back gate the walk runs straight on east between Mycenae and
  // the jury house, and past the front of the farm, to Corinth: no loop back south.
  "greek-argos-sanctuary": {
    "greek-road-argos-corinth": [13, -12, 20, -8],
  },
  "greek-argive-jury": {
    "greek-mycenae-palace": [5, -2, 11, -2],
    "greek-argive-farm": [6, 1, 12, -4],
      },
};

// Walks into the hand-built forest that keep to a lane laid by hand: the
// turns (world x, z) the walk passes, from the left end to the right one.
// `keep` holds the walk as surveyed up to the turn nearest it (from the left
// end), `rejoin` from the turn nearest it on (to the right end).
const lanes = {
  "greek-argos-sanctuary": {
    "greek-road-argos-mycenae": { turns: [[56.3, -13.4], [60.4, -16.6], [62.8, -21]] },
  },
  "greek-civic-avenue": {
    "greek-road-potters-lane": { turns: [[76.4, -53.4], [80, -57.6], [81, -65]] },
  },
  "greek-road-argos-corinth": {
    "greek-corinth": { turns: [[99, -23.6], [105, -25.6], [111, -27.2]] },
  },
  "greek-corinth": {
    "greek-road-isthmian-grove": { turns: [[118.4, -33], [114, -43], [109, -57], [110, -75]], rejoin: [118, -93] },
  },
  "greek-heracles-altar": {
    "greek-palace": { turns: [[-54.2, -80, 5.2], [-54, -73, 4.95], [-51.6, -68.9, 4.5]] },
  },
  "greek-palace": {
    "greek-road-theban-stair": { turns: [[-43, -68.6, 3.8], [-40.4, -74, 3.4]] },
  },
  "greek-road-theban-stair": {
    "greek-well": { turns: [[-42, -78, 3.42], [-41.8, -71, 3.36], [-39.4, -67.2, 2.64]] },
  },
  // Down from the harbour road past the end of the station yard's back wall,
  // then across the front of the yard to the pond: not through the yard.
  "greek-harbor": {
    pond: { keep: [-16.2, -25], turns: [[-18.2, -14], [-18.9, -8.4], [-18.1, -2], [-15.6, 2.9], [-11, 5], [-5.8, 6.3]] },
  },
  // Out along the pond bank south of the pine wood, round the wood's eastern
  // edge and up onto the Piraeus road.
  pond: {
    "greek-piraeus": { turns: [[4.6, 7.6], [11.5, 9.3], [19, 10.2], [26.8, 9.1], [32.6, 2.6], [35, -7], [36, -17.5]], rejoin: [36.7, -30.2] },
  },
  // Across the open sand of Willow Bank, clear of the willow hedge along its back.
  "willows-bank": {
    pavilion: { turns: [[-45.6, 16.6], [-38.5, 17.1], [-31, 16.5], [-24, 14.8]] },
  },
};

function layLane(points, { keep, turns, rejoin }) {
  const nearest = ([x, z]) => points.reduce((best, p, i) =>
    Math.hypot(p[0] - x, p[2] - z) < Math.hypot(points[best][0] - x, points[best][2] - z) ? i : best, 0);
  const head = keep ? nearest(keep) : 0, tail = rejoin ? nearest(rejoin) : points.length - 1;
  const from = points[head], to = points[tail];
  const knots = [[from[0], from[2]], ...turns, [to[0], to[2]]];
  const before = points[Math.max(0, head - 3)], after = points[Math.min(points.length - 1, tail + 3)];
  const lead = head ? [before[0], before[2]] : knots[0].map((v, k) => 2 * v - knots[1][k]);
  const trail = tail < points.length - 1 ? [after[0], after[2]] : knots.at(-1).map((v, k) => 2 * v - knots.at(-2)[k]);
  const ring = [lead, ...knots, trail];
  // Centripetal Catmull-Rom through the turns, so the lane never loops.
  const dense = [];
  for (let i = 1; i < ring.length - 2; i++) {
    const [p0, p1, p2, p3] = ring.slice(i - 1, i + 3);
    const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) ** .5 || 1e-4;
    const t1 = gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3);
    const lerp = (a, b, ta, tb, t) => a.map((v, k) => (tb - t) / (tb - ta) * v + (t - ta) / (tb - ta) * b[k]);
    for (let s = 0; s < 24; s++) {
      const t = t1 + (t2 - t1) * s / 24;
      const a1 = lerp(p0, p1, 0, t1, t), a2 = lerp(p1, p2, t1, t2, t), a3 = lerp(p2, p3, t2, t3, t);
      const b1 = lerp(a1, a2, 0, t2, t), b2 = lerp(a2, a3, t1, t3, t);
      dense.push(lerp(b1, b2, t1, t2, t));
    }
  }
  dense.push(knots.at(-1));
  const along = [0];
  for (let i = 1; i < dense.length; i++) along.push(along[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = along.at(-1), n = Math.max(12, Math.round(total * 1.55));
  const height = f => {
    const at = head + f * (tail - head), i = Math.min(tail - 1, Math.floor(at)), w = at - i;
    return points[i][1] * (1 - w) + points[i + 1][1] * w;
  };
  const levels = turns.every(turn => turn.length > 2) && [from[1], ...turns.map(turn => turn[2]), to[1]];
  const level = at => levels[Math.floor(at)] + (at % 1) * ((levels[Math.floor(at) + 1] ?? to[1]) - levels[Math.floor(at)]);
  const lane = [];
  for (let k = 1, j = 0; k < n; k++) {
    const s = total * k / n;
    while (along[j + 1] < s) j++;
    const w = (s - along[j]) / (along[j + 1] - along[j] || 1);
    lane.push([dense[j][0] * (1 - w) + dense[j + 1][0] * w, levels ? level((j + w) / 24) : height(k / n), dense[j][1] * (1 - w) + dense[j + 1][1] * w]);
  }
  points.splice(head + 1, tail - head - 1, ...lane);
}

export const handLaid = (a, b) => Boolean(lanes[a]?.[b] ?? lanes[b]?.[a]);

export function foldTrail(points, left, right, kind) {
  bend(points, left, right, kind);
  const lane = lanes[left]?.[right];
  if (lane) layLane(points, lane);
}

function bend(points, left, right, kind) {
  const forward = fans[left]?.[right], controls = forward ?? fans[right]?.[left];
  if (!controls && (isVault(left) || isVault(right))) return approachVault(points, isVault(right));
  const a = points[0], b = points.at(-1);
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const size = Math.hypot(dx, dz);
  if (size < 12 || left === "greek-cithaeron-shrine" || left === "ruby-high-courtyard") return;
  const handed = Math.sign(dz || 1) * (left === "greek-corinth" ? -1 : 1);
  const reach = Math.min(8, size * .075);
  const vertical = Math.abs(dz) > Math.max(21, dx);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], t = i / (points.length - 1), u = 1 - t;
    const [x, z] = spiral(t);
    const envelope = 16 * t * t * u * u;
    if (controls) {
      const [start, end, v, w] = forward ? [a, b, t, u] : [b, a, u, t];
      const cubic = (axis, j) => start[axis] + v * (3 * w * (w * controls[j] + v * controls[j + 2]) +
        v * v * (end[axis] - start[axis]));
      p[0] = cubic(0, 0) + .28 * reach * envelope * (x - u);
      p[2] = cubic(2, 1) + .45 * reach * envelope * z;
    } else if (kind === "gangway" || vertical) {
      p[2] += Math.atan2(dz, dx) * t * u * (1 - 2 * t) * Math.min(5, size / 10);
      if (kind === "gangway") continue;
      p[0] += handed * reach * envelope * (x - u - .85);
    } else {
      const gate = Math.max(0, Math.min(1, 2 - size / 34));
      p[2] += handed * reach * ((4 * t * u * gate + envelope * (1 - gate)) *
        (1 - 2 * t) + envelope * (.68 * (x - u) + z));
    }
  }
}
