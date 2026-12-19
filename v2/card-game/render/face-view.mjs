import { fields, panelEnds } from "./portrait-ink.mjs";

const right = [0.85208807, 0.03199454, -0.52241964];
const up = [-0.09994666, 0.98970905, -0.10240441];
const forward = [0.51376706, 0.13947167, 0.84651702];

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
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function bell(u) {
  const v = Math.max(0, 1 - u * u);
  return v * v;
}

export const portraitEnd = panelEnds.lids;
const pupils = fields.filter(([name]) => name === "pupil");
const tails = fields.filter(
  ([name, lo]) => name === "lash" && lo > 3250 && (lo < 3350 || lo > 3850),
);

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

export function shapePortrait(position, normal, { yaw, pitch }, face = [1, 1], lid = 1) {
  const angle = Math.abs(yaw);
  const visible = 1 - smooth(1.66, 2.15, angle);
  if (!visible) return;
  const side = yaw < 0 ? -1 : 1;
  const turn = visible * smooth(0.06, 1.54, angle);
  const profile = visible * smooth(0.78, 1.48, angle);
  const occlude = visible * smooth(0.88, 1.17, angle);
  const low = visible * Math.max(-1, Math.min(1, -pitch / 0.48));
  const [width, height, jawWidth = 1, , tilt = 0] = Array.isArray(face) ? face : [1, 1];
  const square = smooth(0.87, 1.17, jawWidth);
  const jawTaper = 0.12 - 0.04 * square;
  const cheekDepth = 0.16 + 0.18 * smooth(1.16, 0.89, height);
  const narrow = Math.max(0, 0.86 - lid);
  const eyeLift = 0.22 + 0.07 * smooth(0.16, -0.18, tilt) + 0.26 * narrow;
  const slant = 0.145 + 0.56 * Math.max(0, tilt) + 0.42 * Math.min(0, tilt);

  const { bend, scale } = lipCurve(position);

  function warp(a, b, c, out) {
    const x = (side * a) / width,
      y = b / height;
    const radius = Math.abs(x);
    const front = smooth(2, 5.6, c);
    const cheek = bell((radius - 4.1) / 4) * bell((y + 2.9) / 3.9);
    const nearCheek = x > 0 ? cheek : 0;
    let dx = side * turn * 0.22 * nearCheek;
    let dy = turn * 0.14 * nearCheek;
    let dz = visible * cheekDepth * cheek + turn * 0.28 * nearCheek;
    if (y > -3.1) {
      const eye = bell((y - 0.25) / 3.35);
      const socket =
        eye * smooth(0.22, 1.45, radius) * smooth(7.6, 5.8, radius);
      const wing = smooth(5.15, 6.3, radius);
      const near = smooth(0.4, 2, x) * eye;
      const far = smooth(-0.3, -2.4, x) * eye;
      const opening =
        socket * (visible * 0.12 + turn * 0.07 * smooth(0, 1.8, x));
      const arch = bell((radius - 2.95) / 2.25);
      const outerDrop = smooth(3.4, 5.9, radius);
      const innerLift = smooth(3.0, 1.3, radius);
      const upperDome = bell((radius - 2.95) / 2.1) * smooth(-0.15, 0.95, y);
      const lowerRound = bell((radius - 3.25) / 2.1) * smooth(0.1, -0.85, y);
      dx += opening * Math.sign(a) * (1.22 * (radius - 3.35) + 0.16 * wing);
      dy +=
        visible *
          socket *
          (-slant * (radius - 3.15) -
            0.2 * outerDrop +
            0.09 * innerLift +
            (0.24 + 0.22 * narrow) * upperDome -
            (0.2 + 0.18 * narrow) * lowerRound) +
        opening * (0.9 * arch - 0.48 * wing) +
        (opening + (eyeLift - 0.12) * socket * visible) * y;
      dz +=
        profile * 0.31 * (5.25 - x) * near -
        0.76 * occlude * far -
        visible * socket * (0.18 + 0.12 * arch);
    }
    if (radius < 1.95) {
      const nose = bell(x / 1.95) * bell((y + 2.55) / 2.7);
      dz += (0.05 * turn + 0.06 * visible) * nose;
      dy -= 0.19 * low * nose;
    }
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
      const lipX = Math.abs(a) * scale;
      const round = bend * (0.87 - lipX) * bell(lipX / 3.35);
      const dip = center * bell((y + 6.95) / 1.1);
      dx +=
        side * turn * 0.85 * mouth -
        a * (jawTaper * visible + 0.04 * turn) * chin;
      dy +=
        visible *
          (lip * (0.04 + round - smileArc - 0.13 * (y + 5.5)) +
            jaw * ((0.66 - 0.42 * square) * taper + 0.05 + 0.18 * square)) +
        turn * 0.21 * mouth +
        low * (0.31 * mouth - 0.22 * chin);
      dz +=
        turn * (-0.04 * dip - 0.59 * corner - 0.06 * mouth) +
        profile * (0.2 * jaw - 0.07 * chin) +
        visible * (0.08 * lip - 0.05 * dip + 0.18 * jaw);
    }
    out[0] = a + front * dx;
    out[1] = b + front * dy;
    out[2] = c + front * dz;
  }

  const p = [0, 0, 0],
    u = [0, 0, 0],
    v = [0, 0, 0];
  const step = 0.001;
  for (let i = 0; i < position.length; i += 3) {
    const a = position[i] * 100 + 7.90465064;
    const b = position[i + 1] * 100 - 163.98259427;
    const c = position[i + 2] * 100 - 0.22925112;
    const z = dot(forward, a, b, c);
    const y = dot(up, a, b, c);
    if (z <= 2 || y > 3.6 * height) continue;
    const x = dot(right, a, b, c);
    warp(x, y, z, p);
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
    warp(x + step * tx, y + step * ty, z + step * tz, u);
    warp(
      x + step * (m * tz - n * ty),
      y + step * (n * tx - l * tz),
      z + step * (l * ty - m * tx),
      v,
    );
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

  const pinch = visible * 0.19;
  for (const [, first, end] of pupils) {
    for (let axis = 0; axis < 3; axis++) {
      const origin = position[3 * first + axis];
      for (let i = 3 * first + axis; i < 3 * end; i += 3)
        position[i] += pinch * (origin - position[i]);
    }
  }
  for (const [, first, end] of tails) {
    for (let i = 3 * first; i < 3 * end; i += 3) {
      const rx = dot(
        right,
        position[i] * 100 + 7.90465064,
        position[i + 1] * 100 - 163.98259427,
        position[i + 2] * 100 - 0.22925112,
      );
      const tip = smooth(4.85, 5.85, Math.abs(rx) / width);
      const drop = -0.36 * visible * tip * 0.01;
      const pull = -0.1 * visible * Math.sign(rx) * tip * 0.01;
      for (let k = 0; k < 3; k++) position[i + k] += up[k] * drop + right[k] * pull;
    }
  }
}
