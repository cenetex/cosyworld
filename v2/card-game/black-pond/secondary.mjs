// The skinned pose is the spring's moving target. No displacement accumulates
// in the bind matrices or crosses into gameplay, saves or the next traveller.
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

// Turn the parent's skin matrix about the attachment. Rodrigues' shortest
// rotation keeps twist continuous, including when the target is at rest.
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

  // Restore the fixed length and bound the angular excursion. This also
  // limits the correction when the authored pose already crosses a proxy.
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

export function secondaryMotion(doc, skin) {
  const springs = (doc.skins[0].extras?.secondary ?? []).map((def) => ({
    ...def,
    tip: null,
    velocity: zero,
  }));
  return (dt, enabled, reset) => {
    // Skip catch-up after hidden tabs, gallery swaps and jumps through a clip.
    const restart = reset || !enabled || !(dt >= 0 && dt <= 0.1);
    const steps = restart ? 0 : Math.ceil(dt * 120);
    const h = steps ? dt / steps : 0;
    for (const s of springs) {
      if (restart || !s.tip) {
        s.tip = enabled ? point(skin, s.parent, s.end) : null;
        s.velocity = zero;
        continue;
      }
      const start = point(skin, s.parent, s.start);
      const target = point(skin, s.parent, s.end);
      const rest = sub(target, start);
      const size = length(rest);
      const axis = unit(rest, [0, -1, 0]);
      const [joint, head, tail, radius] = s.collider;
      const a = point(skin, joint, head),
        b = point(skin, joint, tail);
      // Semi-implicit spring, projected back onto its constraints each step.
      for (let i = 0; i < steps; i++) {
        const v = add(s.velocity, sub(target, s.tip), 310 * h);
        const candidate = add(s.tip, v, h * Math.exp(-15 * h));
        const next = constrain(
          candidate,
          a,
          b,
          radius + s.radius,
          start,
          axis,
          size,
          s.swing,
        );
        s.velocity = add(zero, sub(next, s.tip), 1 / h);
        s.tip = next;
      }
      if (!steps)
        s.tip = constrain(
          s.tip,
          a,
          b,
          radius + s.radius,
          start,
          axis,
          size,
          s.swing,
        );
      turn(skin, s.joint, s.parent, start, axis, unit(sub(s.tip, start), axis));
    }
  };
}
