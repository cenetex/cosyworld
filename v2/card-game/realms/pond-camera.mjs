import { bankHeight, smoothStep } from "../landscape/surfaces.mjs";

export const mark = [-0.79, bankHeight(6.94), 6.94];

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

export function wideFrame(camera, ground, w, h) {
  const wide = smoothStep((w / h - 1.5) / 0.5) * smoothStep((h - 390) / 170);
  if (!wide) return camera;
  const framed = camera.slice();
  framed[1] = ground + (camera[1] - ground) * (1 - 0.11 * wide);
  framed[4] = (camera[4] ?? 1) * (1 + 0.09 * wide);
  return framed;
}
