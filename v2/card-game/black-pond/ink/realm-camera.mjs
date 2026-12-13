import { smoothStep } from "../../landscape/surfaces.mjs";

// Keep the actors' floor at the same height when the lens widens on phones.
export function realmCamera(id, aspect, arrival = false) {
  const narrow = smoothStep((1.15 - aspect) / 0.72);
  const sky = id.startsWith("elysium-");
  const interior = /house|workshop|gallery|palace|rooms|thinkery/.test(id);
  const panorama = /road|harbor|beach|heights|ledge|bank|crag/.test(id);
  const yaw = (interior ? -0.052 : panorama ? 0.074 : 0) +
    (arrival ? (sky ? -0.105 : 0.088) : 0);
  const distance = (interior ? 5.05 : panorama ? 5.85 : 5.4) + (arrival ? 1.18 : 0);
  const lens = 1.13 - 0.33 * narrow;
  const horizon = (panorama ? 0.456 : 0.405) + narrow * 0.045;
  return [
    -distance * Math.sin(yaw),
    0.65 + ((0.761 - horizon) * distance) / lens,
    distance * Math.cos(yaw),
    yaw, lens, horizon, 0.5,
  ];
}
