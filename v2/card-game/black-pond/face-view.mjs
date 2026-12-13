// Portrait frame in the rest mesh, matching v2/scripts/travellers/geometry.py.
// The portrait itself is already turned and pitched relative to the Head bone.
const right = [0.85208807, 0.03199454, -0.52241964];
const up = [-0.09994666, 0.98970905, -0.10240441];
const forward = [0.51376706, 0.13947167, 0.84651702];

function dot(axis, x, y, z) {
  return axis[0] * x + axis[1] * y + axis[2] * z;
}

export function portraitView(skin, turn) {
  // Invert the orthographic stage turn and screen(p) shear from light.mjs.
  const x = -Math.sin(turn),
    z = Math.cos(turn);
  const along = (k) => skin[k] * x + skin[k + 1] * 0.058 + skin[k + 2] * z;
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
