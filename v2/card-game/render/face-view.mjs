import { panelEnds } from "./portrait-ink.mjs";

const right = [0.85208807, 0.03199454, -0.52241964];
const up = [-0.09994666, 0.98970905, -0.10240441];
const forward = [0.51376706, 0.13947167, 0.84651702];
const [r0, r1, r2] = right, [u0, u1, u2] = up, [f0, f1, f2] = forward;

function dot(axis, x, y, z) {
  return axis[0] * x + axis[1] * y + axis[2] * z;
}

export function portraitView(skin, turn, [rx, ry, inverseDepth] = [0, -0.058, 0]) {
  inverseDepth = inverseDepth > 0 ? Math.min(inverseDepth, 1.5) : 0;
  const sin = Math.sin(turn), cos = Math.cos(turn);
  const head = (k) => {
    const i = 7 * 16 + k;
    return skin[i + 12] - .0790465 * skin[i] + 1.6398259 * skin[i + 4] + .0022925 * skin[i + 8];
  };
  const x = -sin - rx * cos - inverseDepth * head(0),
    y = -ry - inverseDepth * head(1),
    z = cos - rx * sin - inverseDepth * head(2);
  const along = (k) => skin[k] * x + skin[k + 1] * y + skin[k + 2] * z;
  const a = along(7 * 16),
    b = along(7 * 16 + 4),
    c = along(7 * 16 + 8);
  const side = dot(right, a, b, c);
  const depth = dot(forward, a, b, c);
  return {
    yaw: Math.atan2(side, depth),
    pitch: Math.atan2(dot(up, a, b, c), Math.hypot(side, depth)),
  };
}

function smooth(a, b, value) {
  const t = (value - a) / (b - a);
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

function bell(u) {
  const v = 1 - u * u;
  return v <= 0 ? 0 : v * v;
}

export const portraitEnd = panelEnds.lids;

function lipCurve(position) {
  const seam = 3 * 2504;
  const offset = (axis, step) =>
    100 *
    dot(
      axis,
      position[seam + step] - position[seam],
      position[seam + step + 1] - position[seam + 1],
      position[seam + step + 2] - position[seam + 2],
    );
  const rise = 0.5 * (offset(up, -3) + offset(up, 3));
  const width = Math.max(0.2, offset(right, 3) - offset(right, -3));
  return {
    bend:
      Math.min(0.4, Math.max(0, (rise - 0.011) * 7.6)) *
      smooth(0.025, 0.16, rise / width),
    scale: 0.34 / width,
  };
}

const eyeParts = [0, 600].map((shift) => {
  const tail = shift && 603;
  return {
    white: 2784 + shift,
    iris: [2917 + shift, 3029 + shift],
    spark: 3106 + tail,
    disc: [2917 + shift, 3163 + tail],
    lash: [3163 + tail, 3212 + tail],
    rim: [3212 + tail, 3231 + tail],
    crease: [3231 + tail, 3250 + tail],
    lids: 3987 + (shift && 252),
  };
});

const margin = 0.35;

const views = [
  { turn: 0, drawn: 0, width: 1, far: 1, iris: 1, front: 0, sweep: 0 },
  { turn: 25, drawn: 1, width: 1.14, far: 0.91, iris: 0.98, front: 0, sweep: 0 },
  { turn: 42, drawn: 1, width: 0.88, far: 0.73, iris: 0.87, front: 0, sweep: 0 },
  { turn: 62, drawn: 1, width: 0.69, far: 0.52, iris: 0.7, front: 1, sweep: 0.16 },
  { turn: 90, drawn: 1, width: 0.64, far: 0.2, iris: 0.64, front: 1, sweep: 0.13 },
  { turn: 118, drawn: 0, width: 0.64, far: 0.2, iris: 0.64, front: 1, sweep: 0.13 },
];

function viewAt(angle) {
  const turn = Math.min(118, (180 / Math.PI) * angle);
  const next = Math.max(1, views.findIndex((view) => turn <= view.turn));
  const [a, b] = [views[next - 1], views[next]];
  const t = smooth(a.turn, b.turn, turn);
  return Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + t * (b[key] - a[key])]));
}

function sharedGaze(position) {
  const sides = eyeParts.map(({ white, iris }) => {
    const at = (i, axis) => dot(axis, position[3 * i] * 100 + 7.90465064, position[3 * i + 1] * 100 - 163.98259427, position[3 * i + 2] * 100 - 0.22925112);
    if (at(white + 66, forward) < 4.5) return null;
    const [a, b] = [at(white + 3, right), at(white + 129, right)];
    let low = Infinity, high = -Infinity;
    for (let i = iris[0]; i < iris[1]; i++) {
      low = Math.min(low, at(i, right));
      high = Math.max(high, at(i, right));
    }
    return (low + high - a - b) / (2 * Math.abs(b - a));
  }).filter((gaze) => gaze !== null);
  return sides.reduce((sum, gaze) => sum + gaze, 0) / sides.length;
}

const spot = new Float64Array(5), shove = new Float64Array(2);
const scratch = () => new Float64Array(1922);
const skinX = scratch(), skinS = scratch(), skinD = scratch(), skinY = scratch(), skinId = new Int32Array(1922);
const nearS = scratch(), nearD = scratch(), edgeX = new Float64Array(32), edgeY = new Float64Array(32);

function roundEye(position, parts, yaw, need, gaze) {
  const view = viewAt(Math.abs(yaw));
  const amount = view.drawn;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const read = (i) => {
    const a = position[3 * i] * 100 + 7.90465064;
    const b = position[3 * i + 1] * 100 - 163.98259427;
    const c = position[3 * i + 2] * 100 - 0.22925112;
    const x = r0 * a + r1 * b + r2 * c, z = f0 * a + f1 * b + f2 * c;
    spot[0] = x;
    spot[1] = x * cos - z * sin;
    spot[2] = x * sin + z * cos;
    spot[3] = u0 * a + u1 * b + u2 * c;
    spot[4] = z;
  };
  const height = (i) => {
    read(i);
    return spot[3];
  };
  const level = height(parts.white + 66);
  if (spot[4] < 4.5) return;
  const ends = [3, 129].map((k) => {
    read(parts.white + k);
    return [spot[0], spot[1]];
  });
  if (ends[0][0] * ends[1][0] < 0 && (ends[1][0] - ends[0][0]) * yaw < 0) ends.reverse();
  const [inner, outer] = ends, root = inner[0];
  let gone = 0;
  const side = Math.sign(outer[0] - root), wide = Math.abs(outer[0] - root);
  const far = side * yaw < 0;
  const front = far ? 0 : view.front;
  let count = 0;
  for (let i = 0; i < 1922; i++) {
    read(i);
    if (!(Math.abs(spot[3] - level) < 2.6 && spot[4] > 0)) continue;
    skinX[count] = spot[0];
    skinS[count] = spot[1];
    skinD[count] = spot[2];
    skinY[count] = spot[3];
    skinId[count++] = i;
  }
  const natural = [side * inner[1], side * outer[1]];
  const bridge = (away) => {
    let most = -Infinity;
    for (let n = 0; n < count; n++) most = Math.max(most,
      away * skinS[n] - 4 * Math.max(0, Math.abs(skinY[n] - level) - 0.65) - 4 * Math.max(0, Math.abs(skinX[n]) - 0.6));
    return most;
  };
  let from = natural[0] - 0.1 * front * wide;
  const rim = margin - bridge(-side);
  from = Math.max(rim, from + front * Math.max(0, rim + view.sweep * wide - from));
  let to = from + view.width * wide;
  if (far) {
    let end = Infinity;
    for (let k = 0; k < 3; k++) {
      let edge = -Infinity;
      for (let n = 0; n < count; n++)
        edge = Math.max(edge, side * skinS[n] - 4 * Math.max(0, Math.abs(skinY[n] - level - 0.8 * (k - 1)) - 0.65));
      end = Math.min(end, edge);
    }
    end = Math.max(end - margin, natural[1] - 0.2);
    const start = bridge(side) + 0.3 * margin;
    const full = view.far * wide;
    gone = +(end - start < need * full);
    const size = Math.max(0.56 * full, Math.min(full, end - start));
    to = Math.min(end, (natural[0] + natural[1] + size) / 2);
    from = Math.min(Math.max(start, to - size), end - size);
    to = from + size;
  }
  const scale = (to - from) / wide;
  const flat = (x) => {
    let along = side * (x - root);
    if (along > 0 && along < wide) {
      const t = (along / wide) ** (1 + 1.2 * front);
      along = wide * (t + 0.35 * (1 - t - (1 - t) ** 1.5));
    }
    return side * (from + scale * (along - 0.5 * Math.max(0, along - wide)));
  };
  let near = 0, meanS = 0, meanD = 0;
  for (let n = 0; n < count; n++) {
    const x = side * skinX[n];
    if (!(x > 2 && x < 6 && Math.abs(skinY[n] - level) < 1.4)) continue;
    meanS += nearS[near] = skinS[n];
    meanD += nearD[near++] = skinD[n];
  }
  if (near < 3) return;
  meanS /= near;
  meanD /= near;
  let spread = 0, lean = 0;
  for (let n = 0; n < near; n++) {
    spread += (nearS[n] - meanS) ** 2;
    lean += (nearS[n] - meanS) * (nearD[n] - meanD);
  }
  const slope = Math.max(-2, Math.min(2, lean / spread));
  const top = ([start, end]) => {
    let high = 0;
    for (let i = start; i < end; i++) high = Math.max(high, height(i) - level);
    return high;
  };
  const lashTop = top(parts.lash), creaseTop = top(parts.crease);
  const reach = (n, height) => {
    const rise = skinY[n] - level;
    return Math.hypot((2 * side * skinS[n] - from - to) / (to - from), rise / (rise > 0 ? height : 1));
  };
  let base = -Infinity, under = 0;
  for (let n = 0; n < near; n++) base = Math.max(base, nearD[n] - slope * nearS[n]);
  for (let n = 0; n < count; n++) {
    const lift = skinD[n] - slope * skinS[n] - base;
    if (lift > under && reach(n, lashTop) < 1.05) under = lift;
  }
  const rest = base + (1 - gone) * under - 2.5 * gone;
  for (let n = 0; n < count; n++) {
    const over = Math.max(0, skinD[n] - rest - slope * skinS[n] + 0.15);
    if (!over) continue;
    const sink = 0.01 * amount * (1 - gone) ** 2 * smooth(1.7, 1.25, reach(n, creaseTop)) * over;
    for (let k = 0; k < 3; k++) position[3 * skinId[n] + k] -= sink * (right[k] * sin + forward[k] * cos);
  }
  const hidden = 6 * gone * amount;
  const place = (i, layer, find, share = 1, cover = 1, rise = 0, back = 0) => {
    read(i);
    const s = spot[1], d = spot[2];
    const across = s + share * (find(spot[0]) - back - s);
    const ds = amount * (across - s);
    const dd = amount * cover * (rest + slope * across + layer - d) + (1 - cover) * slope * ds - hidden;
    const dx = cos * ds + sin * dd, dz = cos * dd - sin * ds;
    for (let k = 0; k < 3; k++) position[3 * i + k] += (right[k] * dx + forward[k] * dz + up[k] * amount * rise) * 0.01;
  };
  let low = Infinity, high = -Infinity;
  for (let i = parts.iris[0]; i < parts.iris[1]; i++) {
    read(i);
    low = Math.min(low, spot[0]);
    high = Math.max(high, spot[0]);
  }
  const middle = (low + high) / 2;
  const circle = far ? Math.min(view.iris, (0.72 * (to - from)) / (high - low)) : view.iris;
  const drift = 0.5 - (0.5 * (high - low) * view.iris + 0.025 * wide) / (view.width * wide);
  const lead = side * gaze * (1 - 0.5 * view.front) + (far ? 1 : -1) * view.front * drift;
  const centre = side * ((from + to) / 2 + lead * (to - from));
  const ring = (x) => centre + (x - middle) * circle;
  const opening = height(parts.lids + 60) - height(parts.lids + 186);
  const shut = 1.6 * smooth(0.12, 0.02, opening / wide);
  const draw = (start, end, layer, find) => {
    for (let i = start; i < end; i++) place(i, layer, find);
  };
  draw(parts.white, parts.white + 133, -shut, flat);
  draw(parts.iris[0], parts.iris[1], 0.12 - shut, ring);
  draw(parts.iris[1], parts.spark, 0.19 - shut, ring);
  draw(parts.spark, parts.disc[1], 0.26 - shut, ring);
  for (let i = 0; i < 252; i++) {
    const fold = i % 6;
    place(parts.lids + i, 0.33, flat, 1 - 0.2 * fold * gone, fold < 5 ? 1 : 0);
  }
  const sweep = ([start, end], layer, reach) => {
    const rows = (end - start) >> 1, bend = 0.3 * wide;
    let least = Infinity, top = 0;
    for (let k = 0; k < rows; k++) {
      read(start + 2 * k);
      edgeX[k] = spot[0];
      edgeY[k] = spot[3];
      const off = Math.abs(side * (edgeX[k] - root) - bend);
      if (off < least) [least, top] = [off, edgeY[k]];
    }
    for (let i = start; i < end; i++) {
      read(i);
      const free = Math.max(0, 1 - (side * (spot[0] - root)) / bend);
      const stem = edgeY[Math.min(rows - 1, (i - start) >> 1)];
      const rise = front * smooth(0, 0.3, free) * (top - stem - free * (spot[3] - stem));
      place(i, layer, flat, 1, 1, rise, side * reach * wide * free);
    }
  };
  sweep(parts.crease, 0.42, 0);
  draw(parts.rim[0], parts.rim[1], 0.48, flat);
  sweep(parts.lash, 0.8, far ? 0 : view.sweep);
  const thin = far ? amount * (1 - scale) : 0;
  for (let i = parts.lash[0]; i < parts.lash[1] - 1; i += 2)
    for (let k = 3 * i; k < 3 * i + 3; k++) position[k + 3] += thin * (position[k] - position[k + 3]);
  const eye = (root + outer[0]) / 2;
  const outside = far ? (from + to) / 2 + 3.1 * scale : Infinity;
  const frame = (x, z, back, bridge, rim) => {
    const tuck = far && !bridge ? 3 * gone : 0;
    const lift = far ? (rim ? 2 : -2) : 1.1;
    const s = x * cos - z * sin, d = x * sin + z * cos;
    const across = side * ((from + to) / 2 - tuck) + scale * (x - eye);
    const shift = back * (across - s);
    shove[0] = amount * (shift - side * Math.max(0, side * (s + shift) - outside));
    shove[1] = back * (amount * (rest + slope * across + lift - d) - 2 * hidden);
  };
  return { gone, side, frame };
}

function wearFrames(eyes, yaw) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return (points, side, front) => {
    for (let i = 0; i < points.length; i += 3) {
      const a = points[i] * 100 + 7.90465064, b = points[i + 1] * 100 - 163.98259427, c = points[i + 2] * 100 - 0.22925112;
      const x = dot(right, a, b, c), z = dot(forward, a, b, c);
      const back = Math.max(0, Math.min(1, z / 9.7));
      let ds = 0, dd = 0;
      for (const eye of eyes) {
        const share = side ? +(eye.side === side) : Math.max(0, Math.min(1, 0.5 + (eye.side * x) / 1.5));
        eye.frame(x, z, back, !side, front);
        ds += share * shove[0];
        dd += share * shove[1];
      }
      const dx = cos * ds + sin * dd, dz = cos * dd - sin * ds;
      for (let k = 0; k < 3; k++) points[i + k] += 0.01 * (right[k] * dx + forward[k] * dz);
    }
  };
}

function farFrame(position, yaw) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw), side = yaw < 0 ? 1 : -1;
  const local = (i, points = position) => {
    const a = points[3 * i] * 100 + 7.90465064;
    const b = points[3 * i + 1] * 100 - 163.98259427;
    const c = points[3 * i + 2] * 100 - 0.22925112;
    const x = r0 * a + r1 * b + r2 * c, z = f0 * a + f1 * b + f2 * c;
    spot[0] = side * x;
    spot[1] = u0 * a + u1 * b + u2 * c;
    spot[2] = z;
    spot[3] = side * (x * cos - z * sin);
    return spot;
  };
  const move = (points, i, across, dd) => {
    const ds = side * across;
    const dx = cos * ds + sin * dd, dz = cos * dd - sin * ds;
    for (let n = 0; n < 3; n++) points[3 * i + n] += (right[n] * dx + forward[n] * dz) * 0.01;
  };
  return { side, sin: Math.abs(sin), cos, local, move };
}

function curve(values, floor) {
  return (y) => {
    const at = Math.max(0, Math.min(values.length - 1.001, (y - floor) * 2)), k = Math.floor(at);
    return values[k] + (at - k) * (values[k + 1] - values[k]);
  };
}

function rests(i, x) {
  return i >= 1922 && i < panelEnds.skin && x > 5;
}

const reachOut = (y, s, k) => s - 1.5 * Math.max(0, Math.abs(y - 0.5 * k + 10) - 0.35);

function soften(line, passes) {
  for (; passes; passes--)
    line = line.map((v, k) => (line[Math.max(0, k - 1)] + 2 * v + line[Math.min(line.length - 1, k + 1)]) / 4);
  return line;
}

function liftBrow(position, start, { sin, cos, local, move }, share) {
  const now = Array.from({ length: 81 }, (_, k) => local(start + k).slice(0, 4));
  const depth = (point) => point[2] * cos - point[0] * sin;
  let low = Infinity, high = -Infinity, lift = 0;
  for (const point of now) {
    low = Math.min(low, point[1]);
    high = Math.max(high, point[1]);
  }
  for (let i = 0; i < 1922; i++) {
    const point = local(i), y = point[1], s = point[3];
    if (point[2] < 0 || y < low - 0.6 || y > high + 0.6) continue;
    let near = 0, gap = Infinity;
    for (let k = 0; k < 27; k++) {
      const off = Math.abs(now[3 * k + 1][3] - s);
      if (off < gap) {
        gap = off;
        near = k;
      }
    }
    if (gap > 0.5) continue;
    const a = now[3 * near], b = now[3 * near + 2];
    const t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1)));
    const off = Math.max(0, gap - 0.1) + Math.max(0, a[1] - y, y - b[1]);
    lift = Math.max(lift, depth(point) + 0.18 - depth(a) - t * (depth(b) - depth(a)) - 0.6 * off);
  }
  if (lift < 1.5) for (let k = 0; k < 81; k++) move(position, start + k, 0, share * lift);
}

function easeBrow(position, { side, sin, cos, local, move }, rim, amount) {
  const start = side > 0 ? 3906 : 3303;
  const row = Array.from({ length: 27 }, (_, k) => local(start + 3 * k + 1).slice(0, 4));
  const [inner, outer] = [row[0], row[26]], wide = outer[0] - inner[0];
  const span = Math.max(0, Math.min(rim(outer[1]) - inner[3], cos * wide));
  const flat = 1 - span / wide;
  const arch = row.map(([x, y]) => y - inner[1] - ((outer[1] - inner[1]) * (x - inner[0])) / wide);
  const mean = arch.reduce((sum, h) => sum + h, 0) / 27;
  const depth = ([x, , z]) => z * cos - x * sin;
  const thick = row.map((_, k) => local(start + 3 * k + 2)[1] - local(start + 3 * k)[1]);
  const heights = Array.from({ length: 81 }, (_, k) => local(start + k)[1]);
  const heavy = Math.max(...thick.map(Math.abs));
  const full = Math.min(heavy, 0.3 * span + 0.36 * heavy);
  const slim = amount * smooth(0.25, 0.6, flat);
  row.forEach((point, k) => {
    const t = k / 26, s = inner[3] + span * t * (1.5 - 0.5 * t);
    let n = row.findIndex((other) => other[3] >= s);
    if (n < 0) n = row.reduce((best, other, i) => (other[3] > row[best][3] ? i : best), 0);
    const drop = amount * flat * (0.75 * (arch[k] - mean) + 0.6 * (outer[1] - inner[1]) * (t - 0.5));
    const stroke = full * Math.sqrt(1 - Math.max(0, 1 - t / 0.16) ** 2) * (1 - t) ** 0.8;
    const thin = slim * (1 - stroke / Math.max(0.01, Math.abs(thick[k])));
    for (let i = start + 3 * k; i < start + 3 * k + 3; i++) {
      const from = slim ? local(i) : point;
      move(position, i, amount * (s - point[3] - slim * (from[3] - point[3])),
        amount * (depth(row[n]) + 1.2 * flat * flat - depth(point) - slim * (depth(from) - depth(point))));
      const fall = 0.01 * (drop + thin * (heights[i - start] - point[1]));
      for (let a = 0; a < 3; a++) position[3 * i + a] -= up[a] * fall;
    }
  });
}

function easeOutline(position, yaw, amount, bearded) {
  const frame = farFrame(position, yaw), { local, move } = frame;
  const edge = new Array(31).fill(-Infinity);
  for (let i = 0; i < 1922; i++) {
    const at = local(i), y = at[1], s = at[3];
    if (at[0] < 2 || at[2] < -3) continue;
    for (let k = 0; k < 31; k++) if (s > edge[k]) edge[k] = Math.max(edge[k], reachOut(y, s, k));
  }
  const brow = edge[26];
  const lean = edge.map((value, k) =>
    value - 0.6 * smooth(-0.5, -2, 0.5 * k - 10) * Math.max(0, value - brow - 0.1));
  const line = lean.map((value, k) => {
    let hull = value;
    for (let i = Math.max(0, k - 13); i < k; i++)
      for (let j = k + 1; j < 28 && j < k + 14; j++)
        hull = Math.max(hull, lean[i] + ((lean[j] - lean[i]) * (k - i)) / (j - i));
    const level = 0.5 * k - 10, dip = 0.75 * bell((level + 6.3) / 2.8);
    return hull - Math.min(hull - value, 0.35 * bell(level / 2.6) + dip * (hull - value));
  });
  const [from, to] = [curve(edge, -10), curve(soften(line.map((value, k) =>
    (k < 5 ? value - 0.7 * Math.max(0, value - line[5] + 0.07 * (5 - k) ** 2) : value)), 2), -10)];
  const ear = [];
  let peek = 0;
  for (let i = 0; i < panelEnds.lids; i++) {
    const at = local(i), x = at[0], y = at[1], z = at[2], s = at[3];
    if (x < 0 || z < -4) continue;
    if (rests(i, x)) {
      ear.push([i, s, y]);
      peek = Math.max(peek, s - from(y) - amount * (to(y) - from(y)));
      continue;
    }
    let share = amount * smooth(1, 2.4, x) * smooth(-4, -1, z);
    if (!share || y >= 5) continue;
    const old = from(y);
    share = share * smooth(-3.5, -0.5, s - old) *
      (bearded ? smooth(-4.4, -2.4, y) : smooth(-11.5, -10, y)) * smooth(5, 3.5, y);
    if (share) move(position, i, share * (to(y) - old), 0);
  }
  const tuck = amount * smooth(1.4, 0.4, peek);
  const rim = (y) => from(y) + amount * (to(y) - from(y)) - 0.15;
  easeBrow(position, frame, rim, amount);
  for (const start of [3303, 3906]) liftBrow(position, start, frame, smooth(0, 0.25, amount));
  if (tuck) for (const [i, s, y] of ear) move(position, i, -tuck * Math.max(0, s - rim(y)), 0);
  return { tuck, rim };
}

function lipLine(local, profile, sin, cos) {
  const at = local(2504), seam = at[1], root = profile(seam), level = at[2] * cos - at[0] * sin - 0.1;
  const edges = [[2600, 2669], [2669, 2735]].map(([start, end], k) => {
    const pick = k ? Math.min : Math.max, close = seam + (k ? 0.05 : -0.05);
    let rim = k ? Infinity : -Infinity, out = -Infinity;
    for (let i = start; i < end; i++) {
      const { 0: x, 1: y, 3: s } = local(i);
      if (!(Math.abs(x) < 1)) continue;
      rim = pick(rim, y);
      out = Math.max(out, s - Math.min(profile(y), root));
    }
    return (y) => {
      const u = Math.max(0, Math.min(1, (y - rim) / (close - rim))), on = rim + u * (close - rim);
      const swell = Math.sin(Math.PI * (0.8 * u) ** (k ? 0.8 : 1.1));
      return [Math.min(profile(on), root) - 0.15 * (1 - u) ** 3 + 0.85 * out * swell, on - y, level];
    };
  });
  const [upper, lower] = edges, inside = [Math.min(upper(seam)[0], lower(seam)[0]) - 0.05, 0, level - 0.1];
  return (i, y) => {
    if (i < 2600) return inside;
    if (i < 2669) return upper(y);
    const edge = lower(y);
    if (i >= 2735) edge[0] -= 0.12;
    return edge;
  };
}

function pressFarSide(position, { side, sin, cos, local, move }, amount, bearded) {
  let count = 0;
  for (let i = 0; i < 1922; i++) {
    const point = local(i);
    if (!(point[2] > 2 && Math.abs(point[0]) < 1.6)) continue;
    skinX[count] = point[0];
    skinY[count] = point[1];
    skinS[count] = point[3];
    skinD[count++] = bell((point[0] - 0.3) / 1.3);
  }
  const jaw = soften(Array.from({ length: 15 }, (_, k) => {
    let most = -Infinity;
    for (let n = 0; n < count; n++)
      most = Math.max(most, reachOut(skinY[n], skinS[n], k) - Math.max(0, Math.abs(skinX[n]) - 0.8));
    return most;
  }), 1);
  const line = Array.from({ length: 42 }, (_, k) => {
    const level = 0.5 * k - 10, reach = 1 + 0.6 * smooth(-2, 1, level);
    const lower = smooth(-3.2, -5.4, level);
    if (lower === 1) return jaw[k];
    let n = 0, u = 0, v = 0, uu = 0, uv = 0, vv = 0, s = 0, us = 0, vs = 0;
    for (let i = 0; i < count; i++) {
      const y = skinY[i] - level, w = skinD[i] * bell(y / reach);
      if (!w) continue;
      const x = skinX[i] - 0.3, out = skinS[i];
      n += w;
      u += w * x;
      v += w * y;
      uu += w * (x * x);
      uv += w * (x * y);
      vv += w * (y * y);
      s += w * out;
      us += w * (x * out);
      vs += w * (y * out);
    }
    const a = uu * vv - uv * uv, b = uv * v - u * vv, c = u * uv - uu * v;
    const fit = (a * s + b * us + c * vs) / (a * n + b * u + c * v);
    return lower ? fit + lower * (jaw[k] - fit) : fit;
  });
  const profile = curve(line, -10);
  const sunk = smooth(0.6, 0.75, amount);
  const lip = lipLine(local, profile, sin, cos);
  const brow = side > 0 ? 3906 : 3303;
  for (let i = 0; i < panelEnds.lids; i++) {
    const at = local(i), x = at[0], y = at[1], z = at[2], s = at[3];
    if (i >= panelEnds.skin && i < panelEnds.lips) {
      const [edge, rise, level] = lip(i, y), far = smooth(0.1, 0.4, x);
      move(position, i, amount * (Math.min(0, edge - s) + far * Math.max(0, edge - s)),
        amount * far * (level - z * cos + x * sin));
      for (let k = 0; k < 3; k++) position[3 * i + k] += 0.01 * amount * far * rise * up[k];
      continue;
    }
    if (i >= brow && i < brow + 81) {
      move(position, i, -amount * Math.max(0, s - profile(y) + 2), -3 * amount);
      continue;
    }
    if (x < 0 || z < -2) continue;
    const share = amount * (bearded ? smooth(-5.6, -4.4, y) : smooth(-10.6, -9.4, y)) * smooth(9.6, 8.2, y);
    if (!share) continue;
    const limit = profile(y) - 0.2 * Math.max(0, (rests(i, x) ? 4 : x) - 0.4);
    move(position, i, -share * smooth(0, 0.5, x) * Math.max(0, s - limit),
      -3 * (share * smooth(0.4, 1.4, x) + (i < panelEnds.lips ? 0 : sunk)));
  }
  return profile;
}

function foldFarSide(position, yaw, amount, { tuck, rim }, bearded) {
  const frame = farFrame(position, yaw), { side, sin, cos, local, move } = frame;
  const profile = amount ? pressFarSide(position, frame, amount, bearded) : rim;
  return (points, level, front, ear) => {
    if (ear) {
      if (ear.side !== side) return;
      let limit = Infinity;
      for (let y = ear.low; y <= ear.high; y += 0.5)
        limit = Math.min(limit, rim(y) - amount * Math.max(0, rim(y) - profile(y) + 0.8));
      const across = -smooth(3.6, 2.4, ear.high - ear.low) * Math.max(tuck, amount) * Math.max(0, ear.x * cos + ear.z * sin - limit);
      for (let i = 0; i < points.length / 3; i++) move(points, i, across, 0);
      return;
    }
    const edge = profile(level) - (front ? 0 : 0.5);
    for (let i = 0; i < points.length / 3; i++) {
      const { 0: x, 3: s } = local(i, points);
      const share = amount * smooth(0, 0.6, x);
      move(points, i, -share * (front ? 0.7 : 1) * Math.max(0, s - edge), front ? 0 : -3 * share);
    }
  };
}

export function faceWear(positions, spans) {
  const worn = [], ears = [];
  for (const { start, size, material = 0 } of spans) {
    if (start < portraitEnd) continue;
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < start + size; i++) {
      const a = positions[3 * i] * 100 + 7.90465064;
      const b = positions[3 * i + 1] * 100 - 163.98259427;
      const c = positions[3 * i + 2] * 100 - 0.22925112;
      [dot(up, a, b, c), dot(forward, a, b, c), dot(right, a, b, c)].forEach((v, k) => {
        low[k] = Math.min(low[k], v);
        high[k] = Math.max(high[k], v);
      });
    }
    const side = Math.sign(low[2]), out = Math.max(high[2], -low[2]);
    if (!material && side * high[2] > 0 && Math.min(Math.abs(low[2]), Math.abs(high[2])) > 5 && out < 12 &&
        low[0] > -13 && high[0] < -2.5 && low[1] > -2 && high[1] < 3.5) {
      let ear = ears.find((item) => item.side === side);
      if (!ear) ears.push((ear = { side, low: Infinity, high: -Infinity, x: 0, z: -Infinity }));
      ear.low = Math.min(ear.low, low[0]);
      ear.high = Math.max(ear.high, high[0]);
      ear.x = Math.max(ear.x, out);
      ear.z = Math.max(ear.z, high[1]);
      const last = worn.at(-1);
      if (last?.ear === ear && start - last.start - last.size < 4) last.size = start + size - last.start;
      else worn.push({ start, size, ear });
      continue;
    }
    if (size < 9 || low[0] < -4.2 || high[0] > 4.2 || high[1] < 8.5) continue;
    worn.push({ start, size, level: (low[0] + high[0]) / 2, front: low[1] > 8, side: low[2] * high[2] > 0 ? Math.sign(low[2]) : 0 });
  }
  const rims = worn.filter((item) => !item.ear);
  const level = rims.reduce((sum, item) => sum + item.level, 0) / rims.length;
  const framed = rims.some((item) => item.front);
  return worn.map((item) => (item.ear ? item : { ...item, level, framed }));
}

const nostrils = [[2042, 2055], [2300, 2313]];

function hideFarNostril(position, yaw, amount) {
  const hidden = amount * smooth(0.12, 0.42, Math.abs(yaw));
  if (!hidden) return;
  for (const [start, end] of nostrils) {
    const middle = [0, 1, 2].map((k) => {
      let sum = 0;
      for (let i = start; i < end; i++) sum += position[3 * i + k];
      return sum / (end - start);
    });
    const x = dot(right, middle[0] * 100 + 7.90465064, middle[1] * 100 - 163.98259427, middle[2] * 100 - 0.22925112);
    if (x * yaw > 0) continue;
    for (let i = start; i < end; i++)
      for (let k = 0; k < 3; k++)
        position[3 * i + k] += hidden * (middle[k] - position[3 * i + k] - 0.01 * forward[k]);
  }
}

export const noseRows = 10;

function noseTip(position) {
  const i = 3 * 665;
  return dot(up, position[i] * 100 + 7.90465064, position[i + 1] * 100 - 163.98259427, position[i + 2] * 100 - 0.22925112);
}

function noseContour(position, yaw, amount) {
  const edge = new Float32Array(2 * noseRows);
  const angle = Math.abs(yaw), sin = Math.sin(angle), cos = Math.cos(angle), side = yaw < 0 ? 1 : -1;
  const strength = amount * smooth(0.25, 0.6, angle);
  if (!strength) return edge;
  const local = (i) => {
    const a = position[3 * i] * 100 + 7.90465064;
    const b = position[3 * i + 1] * 100 - 163.98259427;
    const c = position[3 * i + 2] * 100 - 0.22925112;
    spot[0] = side * dot(right, a, b, c);
    spot[1] = dot(up, a, b, c);
    spot[2] = dot(forward, a, b, c);
    return spot;
  };
  const tip = noseTip(position);
  const across = Math.min(cos, 0.9 * sin);
  let count = 0;
  for (let i = 0; i < 1922; i++) {
    const { 0: x, 1: y, 2: z } = local(i);
    if (!(z > 6 && x > -0.6 && x < 2.6)) continue;
    skinX[count] = x;
    skinY[count] = y;
    skinD[count++] = z;
  }
  const rows = Array.from({ length: noseRows }, (_, k) => {
    const y = tip - 1.1 + (3.6 * k) / (noseRows - 1);
    let best = -Infinity, sum = 0, total = 0;
    for (let n = 0; n < count; n++) {
      skinS[n] = across * skinX[n] + sin * skinD[n] - 2 * Math.max(0, Math.abs(skinY[n] - y) - 0.15) - 0.8 * Math.max(0, skinX[n] - 1.2 + 0.12 * (y - tip));
      best = Math.max(best, skinS[n]);
    }
    for (let n = 0; n < count; n++) {
      const w = Math.exp((skinS[n] - best) / 0.06);
      sum += w * skinX[n];
      total += w;
    }
    return sum / total;
  });
  const top = tip + 1.3 + 0.9 * smooth(0.4, 0.9, angle);
  for (let pass = 0; pass < 2; pass++) {
    const last = rows.slice();
    for (let k = 1; k < noseRows - 1; k++) rows[k] = (last[k - 1] + 2 * last[k] + last[k + 1]) / 4;
  }
  rows.forEach((x, k) => {
    const y = tip - 1.1 + (3.6 * k) / (noseRows - 1);
    edge[2 * k] = side * (x + (Math.min(x, 0.55) - x) * smooth(tip - 0.1, tip - 0.85, y));
    edge[2 * k + 1] = strength * smooth(tip - 1.1, tip - 0.7, y) * smooth(top, tip - 0.3, y);
  });
  return edge;
}

const midline = [502, 473, 437, 428, 2634, 2767, 2727, 238, 224, 193, 165, 132];

function calmOutline(points, amount) {
  const [base, lip, chin] = [points[0], points[4], points.at(-1)];
  const knots = points.map((point, i) => {
    if (i === 4 || i === 5) return [point.b, 0];
    const above = point.y > lip.y, [from, to] = above ? [base, lip] : [lip, chin];
    const chord = from.z + (to.z - from.z) * Math.max(0, Math.min(1, (point.y - from.y) / (to.y - from.y)));
    const goal = above ? chord : Math.min(chord, Math.max(point.z, chin.z + 0.08));
    return [point.b, 0.62 * amount * (goal - point.z)];
  }).sort((a, b) => b[0] - a[0]);
  const at = Float64Array.from(knots, ([b]) => b), pull = Float64Array.from(knots, ([, by]) => by);
  return (b) => {
    for (let k = 1; k < at.length; k++)
      if (b <= at[k - 1] && b > at[k]) return pull[k - 1] + (pull[k] - pull[k - 1]) * smooth(at[k - 1], at[k], b);
    return 0;
  };
}

export function shapePortrait(position, normal, { yaw, pitch }, face = [1, 1], bearded = false, folded = null) {
  const angle = Math.abs(yaw);
  const visible = 1 - smooth(1.66, 2.15, angle);
  if (!visible) return;
  const side = yaw < 0 ? -1 : 1;
  const turn = visible * smooth(0.06, 1.54, angle);
  const profile = visible * smooth(0.78, 1.48, angle);
  const narrow = visible * smooth(0.8, 1.2, angle);
  const muzzle = bearded ? 0 : visible * smooth(0.6, 0.95, angle);
  const low = visible * Math.max(-1, Math.min(1, -pitch / 0.48));
  const [width, height, jawWidth = 1] = Array.isArray(face) ? face : [1, 1];
  const square = smooth(0.87, 1.17, jawWidth);
  const jawTaper = 0.12 - 0.04 * square;
  const cheekDepth = 0.16 + 0.06 * smooth(1.16, 0.89, height);

  const { bend, scale } = lipCurve(position);
  const [seam, foot] = [2504, 0].map((i) =>
    dot(up, position[3 * i] * 100 + 7.90465064, position[3 * i + 1] * 100 - 163.98259427, position[3 * i + 2] * 100 - 0.22925112));
  const tip = noseTip(position) / height;

  let calm = null;

  const at = new Float64Array(3);
  function warp(out) {
    const a = at[0], b = at[1], c = at[2];
    const front = smooth(2, 5.6, c);
    if (!front) {
      out[0] = a;
      out[1] = b;
      out[2] = c;
      return;
    }
    const x = (side * a) / width,
      y = b / height;
    const radius = Math.abs(x);
    const cheek = bell((radius - 4.1) / 4) * bell((y + 2.9) / 3.9);
    const nearCheek = x > 0 ? cheek : 0;
    let dx = side * (turn - profile) * 0.22 * nearCheek;
    let dy = turn * 0.14 * nearCheek;
    let dz = visible * cheekDepth * (1 - profile) * cheek + (turn - profile) * 0.28 * nearCheek;
    if (radius < 1.95) {
      const nose = bell(x / 1.95) * bell((y + 2.55) / 2.7);
      dz += (0.05 * turn + 0.06 * visible) * nose;
      dy -= 0.19 * low * nose;
    }
    dz -= 0.6 * turn * smooth(0.5, 1.5, -x) * bell((x + 1.5) / 2.2) * bell((y - tip - 0.3) / 2.2);
    if (y < -2.7) {
      const chin = bell((y + 9.6) / 4.6);
      const jaw = smooth(-4.7, -9.9, y);
      const taper = smooth(0.55, 4.9, radius);
      const center = bell(x / 4.8);
      const mouth = center * bell((y + 5.55) / 2.05);
      const corner =
        x * smooth(-1, 1, x) * bell(x / 6) * bell((y + 5.55) / 2.85);
      const lip = bell((y + 5.55) / 2.15) * bell(x / 5.6);
      const smileArc = 0.14 * smooth(0.07, 1.86, radius);
      const below = (seam - b) / (seam - foot);
      const lipX = Math.abs(a) * scale;
      const round = bend * (0.87 - lipX) * bell(lipX / 3.35);
      const dip = center * bell((y + 6.95) / 1.1);
      dx +=
        side * turn * 0.85 * (1 - narrow) * mouth -
        a * 0.27 * narrow * bell(x / 4.6) * smooth(2.7, 0.9, Math.abs(b - seam)) -
        a * (jawTaper * visible + 0.04 * turn) * chin;
      dy +=
        visible *
          (lip * (0.04 + round - smileArc - 0.13 * (y + 5.5)) +
            jaw * ((0.66 - 0.42 * square) * taper + 0.05 + 0.18 * square)) +
        turn * 0.21 * mouth +
        low * (0.31 * mouth - 0.22 * chin);
      dz +=
        turn * (-0.04 * dip - 0.59 * (1 - 0.75 * narrow) * corner - 0.06 * mouth) +
        profile * (0.2 * jaw - 0.07 * chin) +
        muzzle * bell(x / 3.4) * (0.3 * bell(below / 0.46) - 0.16 * bell((below - 0.37) / 0.27) + 0.24 * bell((below - 0.76) / 0.42)) +
        visible * (0.08 * lip - 0.05 * dip + 0.18 * jaw);
      if (calm) dz += bell(x / 2.5) * calm(b);
    }
    out[0] = a + front * dx;
    out[1] = b + front * dy;
    out[2] = c + front * dz;
  }

  const p = new Float64Array(3), u = new Float64Array(3), v = new Float64Array(3);
  if (muzzle) {
    calm = calmOutline(midline.map((i) => {
      const raw = [position[3 * i] * 100 + 7.90465064, position[3 * i + 1] * 100 - 163.98259427, position[3 * i + 2] * 100 - 0.22925112];
      const b = dot(up, ...raw);
      at.set([dot(right, ...raw), b, dot(forward, ...raw)]);
      warp(p);
      return { b, y: p[1], z: p[2] };
    }), muzzle);
  }
  const step = 0.001;
  for (let i = 0; i < position.length; i += 3) {
    const a = position[i] * 100 + 7.90465064;
    const b = position[i + 1] * 100 - 163.98259427;
    const c = position[i + 2] * 100 - 0.22925112;
    const z = dot(forward, a, b, c);
    const y = dot(up, a, b, c);
    if (z <= 2 || y > 3.6 * height) continue;
    const x = dot(right, a, b, c);
    at[0] = x;
    at[1] = y;
    at[2] = z;
    warp(p);
    if (p[0] === x && p[1] === y && p[2] === z) continue;
    for (let k = 0; k < 3; k++)
      position[i + k] +=
        (right[k] * (p[0] - x) + up[k] * (p[1] - y) + forward[k] * (p[2] - z)) *
        0.01;
    if (i >= 3 * panelEnds.lips && i < 3 * panelEnds.eyes) continue;
    const nx = normal[i],
      ny = normal[i + 1],
      nz = normal[i + 2];
    const l = dot(right, nx, ny, nz),
      m = dot(up, nx, ny, nz),
      n = dot(forward, nx, ny, nz);
    const tx = Math.abs(n) > Math.abs(m) ? n : m;
    const ty = Math.abs(n) > Math.abs(m) ? 0 : -l;
    const tz = Math.abs(n) > Math.abs(m) ? -l : 0;
    at[0] = x + step * tx;
    at[1] = y + step * ty;
    at[2] = z + step * tz;
    warp(u);
    at[0] = x + step * (m * tz - n * ty);
    at[1] = y + step * (n * tx - l * tz);
    at[2] = z + step * (l * ty - m * tx);
    warp(v);
    for (let k = 0; k < 3; k++) {
      u[k] -= p[k];
      v[k] -= p[k];
    }
    const dx = u[1] * v[2] - u[2] * v[1],
      dy = u[2] * v[0] - u[0] * v[2],
      dz = u[0] * v[1] - u[1] * v[0];
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length > 1e-12)
      for (let k = 0; k < 3; k++)
        normal[i + k] = (right[k] * dx + up[k] * dy + forward[k] * dz) / length;
  }
  const outline = easeOutline(position, yaw, visible * smooth(0.2, 0.5, angle), bearded);
  const need = folded == null ? 0.5 : folded ? 0.75 : 0.3 + 0.2 * smooth(0.92, 0.99, angle);
  const gaze = sharedGaze(position);
  const eyes = eyeParts.map((parts) => roundEye(position, parts, yaw, need, gaze)).filter(Boolean);
  const gone = Math.max(0, ...eyes.map((eye) => eye.gone));
  const fold = gone || outline.tuck ? foldFarSide(position, yaw, gone * visible ** 2, outline, bearded) : null;
  hideFarNostril(position, yaw, visible);
  return { fold, frame: wearFrames(eyes, yaw), folded: gone > 0, nose: noseContour(position, yaw, visible) };
}
