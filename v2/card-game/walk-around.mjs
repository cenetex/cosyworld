import { clamp } from "./math.mjs";

const stride = .1, lanes = 15, centre = lanes, wide = 2 * lanes + 1;
const body = .65, room = .9, near = 3, turn = .3;

function straighten(offsets, passes) {
  let from = offsets;
  for (let n = 0; n < passes; n++) {
    const to = from.slice();
    for (let i = 1; i < from.length - 1; i++) to[i] = (from[i - 1] + 2 * from[i] + from[i + 1]) / 4;
    from = to;
  }
  return from;
}

function detour(marks, figures, beside, open) {
  const count = marks.length;
  const spot = (i, d) => ({ x: marks[i].x + marks[i].nx * d, y: marks[i].y, z: marks[i].z + marks[i].nz * d });
  const close = marks.map((p, i) => {
    const list = figures.filter(f => Math.abs((f.y ?? p.y) - p.y) < 1.2 && Math.hypot(f.x - p.x, f.z - p.z) < near);
    return beside ? [...list, beside[i]] : list;
  });
  if (!close.some((list, i) => list.some(f => Math.hypot(f.x - marks[i].x, f.z - marks[i].z) < room))) return null;
  const toll = (i, lane) => {
    const d = (lane - centre) * stride;
    if (d && (marks[i].fixed || !open(marks[i], spot(i, d)))) return Infinity;
    const p = spot(i, d);
    return .12 * d * d + close[i].reduce((sum, f) => {
      const gap = Math.hypot(f.x - p.x, f.z - p.z);
      return sum + 12 * Math.max(0, room - gap) ** 2 + (gap < body ? 6 + 40 * (body - gap) : 0) +
        (f !== beside?.[i] && gap < 1.5 && p.z < f.z ? .04 : 0);
    }, 0);
  };
  let costs = new Float64Array(wide).fill(Infinity);
  costs[centre] = 0;
  const came = [];
  for (let i = 1; i < count; i++) {
    const next = new Float64Array(wide).fill(Infinity), back = new Int8Array(wide);
    const quiet = !close[i].length;
    for (let lane = 0; lane < wide; lane++) {
      let best = Infinity;
      for (const step of [0, -1, 1]) {
        const cost = (costs[lane + step] ?? Infinity) + .2 * step * step;
        if (cost < best) { best = cost; back[lane] = step; }
      }
      if (best < Infinity) next[lane] = best + (quiet && lane === centre ? 0 : toll(i, lane));
    }
    costs = next;
    came.push(back);
  }
  if (costs[centre] === Infinity) return null;
  const offsets = new Float64Array(count);
  for (let i = count - 1, lane = centre; i > 0; i--) {
    offsets[i] = (lane - centre) * stride;
    lane += came[i - 1][lane];
  }
  return straighten(offsets, 10);
}

export function stepAround(from, to, figures, beside) {
  const length = Math.hypot(to.x - from.x, to.z - from.z), heading = Math.atan2(to.x - from.x, to.z - from.z);
  const mark = (id, leg, u) => ({ x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u, z: from.z + (to.z - from.z) * u, length, heading });
  return length > .5 ? walkAround({ mark }, { leg: 0, figures, beside }) : null;
}

export function walkAround(path, { leg, close = 0, figures, companion = false, sight, beside }) {
  const length = path.mark("vale", leg, 0, close).length, count = Math.max(8, Math.ceil(length / stride));
  const level = p => sight ? sight.floor(p.x, p.z, p.y + .5, p.y - .5) : p.y;
  const open = (from, to) => !sight || level(to) != null &&
    !sight.blocks([from.x, from.y + .8, from.z], [to.x, to.y + .8, to.z], .5);
  function follow(id, beside) {
    const marks = Array.from({ length: count + 1 }, (_, i) => path.mark(id, leg, i / count, close));
    for (const [i, p] of marks.entries()) {
      const a = marks[Math.max(0, i - 3)], b = marks[Math.min(count, i + 3)], far = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.nx = -(b.z - a.z) / far;
      p.nz = (b.x - a.x) / far;
      p.fixed = !!p.climb || Math.abs(b.y - a.y) > .25 * far;
    }
    const offsets = detour(marks, figures, beside, open);
    const points = marks.map((p, i) => {
      const d = offsets?.[i] ?? 0, at = { x: p.x + p.nx * d, y: p.y, z: p.z + p.nz * d };
      if (d && sight) at.y += (level(at) ?? p.y) - (level(p) ?? p.y);
      return { ...at, dx: at.x - p.x, dy: at.y - p.y, dz: at.z - p.z };
    });
    let gone = 0;
    for (const [i, p] of points.entries()) {
      if (i) gone += Math.min(3 * stride, Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z));
      p.gone = gone;
    }
    return offsets && { points, gone };
  }
  const vale = follow("vale", beside && Array.from({ length: count + 1 }, (_, i) => beside(i / count)));
  const keeper = companion ? follow("keeper", vale?.points ?? Array.from({ length: count + 1 }, (_, i) => path.mark("vale", leg, i / count, close))) : null;
  if (!vale && !keeper) return null;
  const tracks = { vale, keeper };
  return {
    ...path,
    mark(id, at, u, wideness = 0, ...rest) {
      const point = path.mark(id, at, u, wideness, ...rest), track = at === leg && tracks[id];
      if (!track) return point;
      const k = clamp(u) * count, shift = q => {
        const j = clamp(q, 0, count), i = Math.min(count - 1, Math.floor(j)), a = track.points[i], b = track.points[i + 1], t = j - i;
        return ["dx", "dy", "dz", "gone"].map(key => a[key] + (b[key] - a[key]) * t);
      };
      const [dx, dy, dz, gone] = shift(k), reach = turn / stride;
      const a = shift(k - reach), b = shift(k + reach), c = Math.cos(point.heading), s = Math.sin(point.heading);
      const side = (b[0] - a[0]) * c - (b[2] - a[2]) * s;
      const heading = point.heading + Math.atan2(side, 2 * turn);
      return { ...point, x: point.x + dx, y: point.y + dy, z: point.z + dz, heading, gone, whole: track.gone };
    },
  };
}
