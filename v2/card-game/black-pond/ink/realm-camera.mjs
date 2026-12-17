import { clamp } from "../../math.mjs";
import { smoothStep } from "../../landscape/surfaces.mjs";
import { dolly, mark } from "./pond-camera.mjs";

function aim(distance, yaw, lens, horizon, center = .5) {
  return [
    -distance * Math.sin(yaw),
    0.65 + ((0.761 - horizon) * distance) / lens,
    distance * Math.cos(yaw),
    yaw,
    lens,
    horizon,
    center,
  ];
}

export function liftHorizon(base, amount, pond = false) {
  const [x, eye, z, yaw, lens, horizon, center] = base;
  const [px, , pz] = pond ? mark : [0, .65, 0];
  const depth = (z - pz) * Math.cos(yaw) + (px - x) * Math.sin(yaw);
  const rise = (.608 - horizon) * amount;
  return [x, eye - rise * depth / lens, z, yaw, lens, horizon + rise, center];
}

export function realmFocus(base, shot, aspect, fixed = false) {
  const pair = shot?.kind === "pair";
  const zoom = pair ? (shot.tight ? 1.24 : shot.preview ? 1.16 : 1.2)
    : { face: 1.38, hands: 1.18, reaction: 1.28, vista: .9, detail: 1.08 }[shot?.kind];
  if (!zoom) return base;
  const direction = shot.left ? -1 : 1;
  const bias = pair ? clamp(shot.bias ?? 0, -.25, .25) : 0;
  const center = base[6] - direction * bias * .2;
  if (fixed) return base.map((n, i) => i === 4 ? n * zoom : i === 6 ? center : n);
  const [x, , z, yaw, lens, horizon] = base;
  const arc = shot.subject ? direction * Math.min(.16, .18 * aspect) * (pair ? .44 : 1) : 0;
  const push = 1 / Math.sqrt(zoom);
  return aim(Math.hypot(x, z) * push, yaw + arc, lens / push, horizon, center);
}

export function realmDolly() {
  const move = dolly();
  return (shot, target, dt, motion) => {
    const point = move(shot, target, dt, motion);
    if (point === target) return point;
    const [x, , z, yaw, lens, horizon, center] = point;
    return aim(Math.hypot(x, z), yaw, lens, horizon, center);
  };
}

export function realmCamera(id, aspect, arrival = false) {
  const narrow = smoothStep((1.15 - aspect) / 0.72);
  const sky = id.startsWith("elysium-");
  const interior =
    /house|workshop|gallery|palace|rooms|thinkery|kitchen|window|staff|booth|parlour|homeroom|library|lab|loft|train|attic|cottage/.test(
      id,
    );
  const panorama =
    /road|harbor|beach|heights|ledge|bank|crag|landing|jetty|hill|ridge|tarn|tidelands|meadow/.test(id);
  const river = id.startsWith("willows-");
  const yaw = (interior ? -0.052 : panorama ? 0.074 : 0) + (arrival ? (sky || river ? -0.105 : 0.088) : 0);
  const distance = (interior ? 5.05 : panorama ? 5.85 : 5.4) + (arrival ? 1.18 : 0);
  const lens = 1.13 - 0.33 * narrow;
  const horizon = (river ? 0.37 : panorama ? 0.456 : 0.405) + narrow * 0.045;
  return aim(distance, yaw, lens, horizon);
}
