export function point(skin, joint, [x, y, z]) {
  const m = joint * 16;
  return [0, 1, 2].map(
    (i) =>
      skin[m + i] * x +
      skin[m + 4 + i] * y +
      skin[m + 8 + i] * z +
      skin[m + 12 + i],
  );
}
export const portraitCenter = skin => point(skin, 7, [-0.0790465064, 1.639825943, 0.0022925112]);
const add = (a, b, t = 1) => a.map((v, i) => v + t * b[i]);
const diff = (a, b) => add(a, b, -1);
const dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0);
const unit = (a) => a.map((x) => x / Math.max(0.0001, Math.hypot(...a)));
const cross = ([x, y, z], [u, v, w]) => [
  y * w - z * v,
  z * u - x * w,
  x * v - y * u,
];
function align(from, to) {
  const a = unit(from),
    b = unit(to),
    axis = cross(a, b);
  return (v) =>
    add(
      add(v, cross(axis, v)),
      cross(axis, cross(axis, v)),
      1 / (1 + dot(a, b)),
    );
}
function move(skin, joint, from, to, rotate) {
  const k = joint * 16;
  for (let i = k; i <= k + 12; i += 4) {
    const v = Array.from(skin.subarray(i, i + 3));
    skin.set(i === k + 12 ? add(to, rotate(diff(v, from))) : rotate(v), i);
  }
}

export function seatedReach(skin, grip, lower, release) {
  const floor = [0.598, 0, 0.332];
  const amount = lower * (1 - release);
  if (amount > 0) {
    const hip = [-0.01, 0.56, 0];
    const a = amount * 1.086;
    const tilt = ([x, y, z]) => [
      x * Math.cos(a) + y * Math.sin(a),
      y * Math.cos(a) - x * Math.sin(a),
      z,
    ];
    const arm = point(skin, 8, [0.077, 1.409, 0]),
      elbow = point(skin, 9, [0.16, 1.186, 0.044]),
      hand = point(skin, 10, [0.365, 1.23, 0.243]);
    const start = add(hip, tilt(diff(arm, hip)));
    for (const joint of [4, 5, 6, 7, 12, 13, 14])
      move(skin, joint, hip, hip, tilt);
    const target = add(hand, diff(floor, grip), amount);
    target[0] += 0.09 * Math.sin(amount * Math.PI);
    const delta = diff(target, start),
      axis = unit(delta);
    const upper = diff(elbow, arm),
      lowerArm = diff(hand, elbow);
    const ab = Math.hypot(...upper),
      bc = Math.hypot(...lowerArm),
      ac = Math.min(ab + bc - 0.0001, Math.hypot(...delta));
    const wrist = add(start, axis, ac);
    const mid = (ab * ab + ac * ac - bc * bc) / (2 * ac);
    const pole = diff(elbow, start);
    const bend = unit(add(pole, axis, -dot(pole, axis)));
    const joint = add(
      add(start, axis, mid),
      bend,
      Math.sqrt(Math.max(0, ab * ab - mid * mid)),
    );
    move(skin, 8, arm, start, align(upper, diff(joint, start)));
    move(skin, 9, elbow, joint, align(lowerArm, diff(wrist, joint)));
    move(skin, 10, hand, wrist, (v) => v);
    if (lower < 1) return add(grip, diff(wrist, hand));
  }
  return lower === 1 ? floor : grip;
}
