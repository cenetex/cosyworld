import { progress, projectFoot } from "./shore-route.mjs";
import { clamp } from "./math.mjs";

const rampMs = 800, longest = 11000, turnRate = 14 * Math.PI / 180, eye = 1.5;
const samples = 96;

export function walkEase(x, ms) {
  const r = Math.min(.5, rampMs / ms), t = clamp(x);
  const edge = Math.min(t, 1 - t);
  const distance = (edge < r ? edge * edge / (2 * r) : edge - r / 2) / (1 - r);
  return t < .5 ? distance : 1 - distance;
}

export function walkShot({ camera, point }, t, w, h, floor) {
  if (t <= 0 || t >= 1) return camera;
  const shot = [...camera.slice(0, 4), camera[4] ?? 1, camera[5] ?? 0];
  const { pixels } = projectFoot(point, shot, w, h, floor);
  const drop = Math.max(0, shot[1] - point.y - eye) * Math.sin(Math.PI * progress(t, false)) ** 2;
  if (!(pixels > 0)) return shot;
  shot[1] -= drop;
  shot[5] += drop * pixels / h;
  return shot;
}

export function walkTime(shotAt, ms) {
  let needed = ms;
  for (let pass = 0; pass < 2; pass++) {
    let previous = shotAt(0).camera[3], turn = 0;
    for (let i = 1; i <= samples; i++) {
      const yaw = shotAt(walkEase(i / samples, needed)).camera[3];
      turn = Math.max(turn, Math.abs(yaw - previous) * samples);
      previous = yaw;
    }
    needed = Math.max(needed, Math.min(longest, Math.round(1000 * turn / turnRate)));
  }
  return needed;
}
