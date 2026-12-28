const add = (a, b, s = 1) => [
  a[0] + s * b[0],
  a[1] + s * b[1],
  a[2] + s * b[2],
];
const sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([a, b, c], [x, y, z]) => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const length = (a) => Math.hypot(...a);
const zero = [0, 0, 0];
function unit(a, fallback) {
  const d = length(a);
  return d > 1e-7 ? add(zero, a, 1 / d) : fallback;
}

function point(skin, joint, [x, y, z]) {
  const i = 16 * joint;
  return [0, 1, 2].map(
    (k) =>
      skin[i + k] * x +
      skin[i + 4 + k] * y +
      skin[i + 8 + k] * z +
      skin[i + 12 + k],
  );
}

function turn(skin, joint, parent, pivot, from, to) {
  const axis = cross(from, to);
  const scale = 1 / (1 + dot(from, to));
  for (let k = 0; k < 16; k += 4) {
    const i = 16 * parent + k;
    const v = [skin[i], skin[i + 1], skin[i + 2]];
    const delta = cross(axis, k === 12 ? sub(v, pivot) : v);
    skin.set(add(add(v, delta), cross(axis, delta), scale), 16 * joint + k);
  }
}

function constrain(position, a, b, radius, start, axis, size, limit) {
  const segment = sub(b, a);
  const t =
    dot(sub(position, a), segment) / Math.max(1e-9, dot(segment, segment));
  const nearest = add(a, segment, Math.max(0, Math.min(1, t)));
  const offset = sub(position, nearest);
  if (length(offset) < radius)
    position = add(nearest, unit(offset, [0, 0, 1]), radius);

  const direction = unit(sub(position, start), axis);
  const cosine = dot(direction, axis);
  const swing =
    cosine < Math.cos(limit)
      ? add(
          add(zero, axis, Math.cos(limit)),
          unit(add(direction, axis, -cosine), zero),
          Math.sin(limit),
        )
      : direction;
  return add(start, unit(swing, axis), size);
}

function fitApron(skin, { hips, controls }) {
  const [x, y] = point(skin, hips, [-0.01, 0.96, 0]);
  const bend = Math.min(1, Math.max(0, (0.935 - y) / 0.25));
  for (const { joint, parent, side } of controls) {
    const fold = [
      1.04,
      0.32 * side,
      0,
      0,
      -0.135 * side,
      0.86,
      -0.06,
      0,
      -0.13 * side,
      0.084,
      1.25,
      0,
      x + side * (0.1 + 0.74 * 0.135) + 0.01,
      y + 0.036 - 0.74 * 0.86,
      0.04 + 0.74 * 0.06,
      1,
    ];
    for (let i = 0; i < 16; i++) {
      const rest = skin[parent * 16 + i];
      skin[joint * 16 + i] = rest + bend * (fold[i] - rest);
    }
  }
  return Math.min(1, Math.max(0, (0.875 - y) / 0.38));
}

function drapePlait(skin, s, bend) {
  const start = point(skin, s.parent, s.start);
  const axis = unit(sub(point(skin, s.parent, s.end), start), [0, -1, 0]);
  const front = unit([-0.12, -0.205, 0.115], axis);
  const target = unit(add(axis, sub(front, axis), bend), axis);
  turn(skin, s.joint, s.parent, start, axis, target);
  skin[16 * s.joint + 13] += 0.067 * bend;
  skin[16 * s.joint + 14] += 0.123 * bend;
}

export function hangingCloth(doc, skin) {
  const rig = doc.skins?.[0]?.extras?.hang;
  if (!rig) return () => {};
  const { hips, knees, soles, back = [] } = rig;
  return (fold = 0, resting = false) => {
    const h = 16 * hips;
    let basis;
    if (resting) basis = [0, 4, 8].map((k) => [...skin.subarray(h + k, h + k + 3)]);
    else {
      const [x, , z] = unit([skin[h + 8], 0, skin[h + 10]], [0, 0, 1]);
      const size = length(skin.subarray(h + 4, h + 7));
      basis = [[z * size, 0, -x * size], [0, size, 0], [x * size, 0, z * size]];
    }
    const feet = soles.map(([joint, ...at]) => point(skin, joint, at));
    const floor = Math.min(...feet.map((foot) => foot[1]));
    const middle = point(skin, hips, zero);
    const trail = Math.max(...feet.map((foot) => dot(sub(middle, foot), basis[2]) / dot(basis[2], basis[2])));
    const sweep = resting ? 0 : Math.min(.4, Math.max(0, trail - .12));
    function hang([joint, x, y, z], held, shear = 0) {
      const at = point(skin, held, [x, y, z]);
      const [a, b, c] = basis;
      const drop = resting ? 1 : Math.max(.2, Math.min(1, (at[1] - floor) / (y * b[1])));
      for (let k = 0; k < 3; k++) {
        const i = 16 * joint + k;
        skin[i] = a[k];
        skin[i + 4] = b[k] * drop + c[k] * shear;
        skin[i + 8] = c[k];
        skin[i + 12] = at[k] - x * a[k] - y * (b[k] * drop + c[k] * shear) - z * c[k];
      }
      if (fold)
        for (let k = 0; k < 16; k++)
          skin[16 * joint + k] += fold * (skin[16 * held + k] - skin[16 * joint + k]);
    }
    for (const [joint, thigh, ...at] of knees) hang([joint, ...at], thigh);
    for (const anchor of back) hang(anchor, hips, sweep);
    if (resting && back.length && !rig.long) {
      const [[left, a], [right, b]] = knees;
      for (let k = 0; k < 16; k++) {
        skin[16 * left + k] = skin[16 * a + k];
        skin[16 * right + k] = skin[16 * b + k];
        skin[16 * back[0][0] + k] = (skin[16 * a + k] + skin[16 * b + k]) / 2;
      }
    }
  };
}

export function secondaryMotion(doc, skin, hang = () => {}) {
  const apron = doc.skins[0].extras?.apronFit;
  const springs = (doc.skins[0].extras?.secondary ?? []).map((def) => ({
    ...def,
    plait: doc.nodes?.[doc.skins[0].joints[def.joint]]?.name === "Plait",
    tip: null,
    velocity: zero,
  }));
  return (dt, enabled, reset) => {
    const bend = apron ? fitApron(skin, apron) : 0;
    if (apron) hang(Math.min(1, 4 * bend));
    const restart = reset || !enabled || !(dt >= 0 && dt <= 0.1);
    const steps = restart ? 0 : Math.ceil(dt * 120);
    const h = steps ? dt / steps : 0;
    for (const s of springs) {
      const parent = s.plait && bend ? s.joint : s.parent;
      if (s.plait && bend) drapePlait(skin, s, bend);
      if (restart || !s.tip) {
        s.tip = enabled ? point(skin, parent, s.end) : null;
        s.velocity = zero;
        s.active = false;
        continue;
      }
      if (!steps && !s.active) continue;
      s.active = true;
      const start = point(skin, parent, s.start);
      const target = point(skin, parent, s.end);
      const rest = sub(target, start);
      const size = length(rest);
      const axis = unit(rest, [0, -1, 0]);
      const [joint, head, tail, radius] = s.collider;
      const a = point(skin, joint, head),
        b = point(skin, joint, tail);
      for (let i = 0; i < steps; i++) {
        const v = add(s.velocity, sub(target, s.tip), 310 * h);
        s.velocity = add(zero, v, Math.exp(-15 * h));
        const candidate = add(s.tip, s.velocity, h);
        s.tip = constrain(
          candidate,
          a,
          b,
          radius + s.radius,
          start,
          axis,
          size,
          s.swing,
        );
      }
      turn(skin, s.joint, parent, start, axis, unit(sub(s.tip, start), axis));
    }
  };
}
