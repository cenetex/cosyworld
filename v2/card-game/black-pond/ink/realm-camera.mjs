import { smoothStep } from "../../landscape/surfaces.mjs";
import { dolly } from "./pond-camera.mjs";

function aim(distance, yaw, lens, horizon) {
  return [
    -distance * Math.sin(yaw),
    0.65 + ((0.761 - horizon) * distance) / lens,
    distance * Math.cos(yaw),
    yaw,
    lens,
    horizon,
    0.5,
  ];
}

export function realmFocus(base, shot, aspect, fixed = false) {
  const zoom = { face: 1.38, hands: 1.18, pair: 1.2, reaction: 1.28, vista: .9, detail: 1.08 }[shot?.kind];
  if (!zoom) return base;
  if (fixed) return base.map((n, i) => i === 4 ? n * zoom : n);
  const [x, , z, yaw, lens, horizon] = base;
  const direction = shot.left ? -1 : 1;
  const arc = shot.subject ? direction * Math.min(.16, .18 * aspect) * (shot.kind === "pair" ? .44 : 1) : 0;
  const push = 1 / Math.sqrt(zoom);
  return aim(Math.hypot(x, z) * push, yaw + arc, lens / push, horizon);
}

export function realmDolly() {
  const move = dolly();
  return (shot, target, dt, motion) => {
    const point = move(shot, target, dt, motion);
    if (point === target) return point;
    const [x, , z, yaw, lens, horizon] = point;
    return aim(Math.hypot(x, z), yaw, lens, horizon);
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
