import { bankHeight, smoothStep } from "../landscape/surfaces.mjs";

export const mark = [-0.79, bankHeight(6.94), 6.94];
export const glass = [4.04, 1.97, 0.18];
export const stillLife = {
  oil: [0.34, 0.14, 7.06],
  cloth: [0.65, 0.14, 7.09],
  lamp: [0.08, 0.14, 6.96],
};

export function project([x, y, z], camera, aspect) {
  const [ex, ey, ez, yaw, lens, horizon, center] = camera;
  const dx = x - ex,
    dz = ez - z,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  const depth = dz * c + dx * s;
  const scale = lens / depth;
  return [
    center + ((dx * c - dz * s) * scale) / aspect,
    horizon - (y - ey) * scale,
    scale,
  ];
}

export function unprojectFloor([x, y], camera, aspect, ground) {
  const [ex, ey, ez, yaw, lens, horizon, center] = camera;
  if (y <= horizon || ground >= ey) return null;
  const depth = (ey - ground) * lens / (y - horizon);
  const across = (x - center) * depth * aspect / lens;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [ex + across * c + depth * s, ground, ez + across * s - depth * c];
}

function aim([x, y, z], distance, yaw, lens, horizon, center, level) {
  return [
    x - distance * Math.sin(yaw),
    y + ((level - horizon) * distance) / lens,
    z + distance * Math.cos(yaw),
    yaw,
    lens,
    horizon,
    center,
  ];
}

export function wideFrame(camera, ground, w, h) {
  const wide = smoothStep((w / h - 1.5) / 0.5);
  if (!wide) return camera;
  const framed = camera.slice();
  framed[1] = ground + (camera[1] - ground) * (1 - 0.11 * wide);
  framed[4] = (camera[4] ?? 1) * (1 + 0.09 * wide);
  return framed;
}

export function fixedCamera(shot, aspect, focus = stillLife[shot] ?? mark) {
  const narrow = smoothStep((1.15 - aspect) / 0.72);
  const center = 0.32 + 0.145 * narrow;
  if (shot === "glass")
    return aim(
      glass,
      4.97,
      -0.12,
      Math.min(1.04, 1.82 * aspect),
      0.59,
      0.5,
      0.5,
    );
  if (stillLife[shot])
    return aim(
      focus,
      0.74,
      0.28,
      Math.min(1.32, 1.75 * aspect),
      -0.24,
      0.5,
      0.72,
    );
  if (shot === "vista")
    return aim(
      mark,
      4.31,
      -0.095 + 0.315 * narrow,
      1.23 - 0.48 * narrow,
      0.381,
      0.32,
      0.818,
    );
  if (shot === "talk")
    return aim(focus, 1.37, 0.035, 1.29 - 0.35 * narrow, 0.43, 0.5, 0.285);
  if (shot === "face")
    return aim(focus, 0.72, 0.09, 1.56 - 0.45 * narrow, 0.53, 0.5, 0.46);
  if (shot === "hand")
    return aim(focus, 0.65, -0.17, 1.47 - 0.39 * narrow, -0.28, 0.5, 0.865);
  if (shot === "stage")
    return aim(
      mark,
      3.52,
      -0.012,
      1.23 - 0.39 * narrow,
      0.409,
      0.365 + 0.06 * narrow,
      0.825,
    );
  return aim(mark, 3.02, -0.026, 1.28 - 0.3 * narrow, 0.39, center, 0.903);
}

export function dolly() {
  let key,
    from,
    now,
    elapsed = 0;
  return (shot, target, dt, motion = true) => {
    if (!now || !motion) {
      from = null;
      now = target;
    } else if (key !== shot) {
      from = now;
      elapsed = 0;
    }
    key = shot;
    if (!from) return (now = target);
    elapsed += dt;
    const t = smoothStep(elapsed / 0.54);
    if (t === 1) {
      from = null;
      return (now = target);
    }
    return (now = target.map((v, i) => from[i] + (v - from[i]) * t));
  };
}
