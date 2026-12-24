import { clamp, mix, smooth } from "./math.mjs";

export const PACE = 1.3;
const BRISK = 1.6;
const setOff = 1700, pullUp = 1200, turning = 420;
const unbroken = 4500, spare = 1;
const visits = [
  [["leave", 2000], ["road", 2000], ["arrive", 2200]],
  [["leave", 1300], ["arrive", 1800]],
  [["arrive", 1700]],
];
const oneShot = [["whole"]];
const shotsByKind = { door: oneShot, gangway: oneShot, mirror: oneShot };

const ramped = (ms, ramp) => (ms < ramp
  ? ramp * (1 - Math.cos(Math.PI * ms / (2 * ramp))) * 2 / Math.PI
  : ramp * 2 / Math.PI + ms - ramp) / 1000;
const stroll = (ms, ramp, pace) => pace * ramped(Math.max(0, ms), ramp);
const lost = (setOff + pullUp) * (1 - 2 / Math.PI);
const strollMs = (length, pace) => 1000 * length / pace + lost;
const starting = shot => shot.name === "leave" ? Math.min(setOff, .8 * shot.ms) : setOff;
const reach = shot => shot.name === "road" ? shot.pace * shot.ms / 1000
  : stroll(shot.ms, shot.name === "leave" ? starting(shot) : pullUp, shot.pace);

function finish(shots, length) {
  let ms = 0;
  for (const shot of shots) {
    shot.start = ms;
    ms += shot.ms;
  }
  return { shots, length, ms };
}

export function wholePlan(length, least = 0, pace = BRISK) {
  const ms = Math.max(strollMs(length, pace), least);
  return finish([{ name: "whole", ms, pace: 1000 * length / (ms - lost) }], length);
}

export function walkPlan(length, visit = 0, kind) {
  if (strollMs(length, PACE) <= unbroken) return wholePlan(length, 0, PACE);
  const list = shotsByKind[kind] ?? visits[visit];
  if (list === oneShot) return wholePlan(length);
  const shots = list.map(([name, ms]) => ({ name, ms, pace: PACE }));
  const covered = shots.reduce((sum, shot) => sum + reach(shot), 0);
  return covered + spare <= length ? finish(shots, length) : walkPlan(length, visit + 1);
}

export function shotAt({ shots, length }, ms) {
  const shot = shots.findLast(({ start }) => ms >= start) ?? shots[0];
  const { name, pace } = shot;
  const now = clamp(ms - shot.start, 0, shot.ms), left = shot.ms - now, k = now / shot.ms;
  const first = name === "leave" || name === "whole", last = name === "arrive" || name === "whole";
  const distance = name === "road" ? (shot.center ?? .5) * length + pace * (now - shot.ms / 2) / 1000
    : last && (!first || left < pullUp) ? length - stroll(left, pullUp, pace)
    : stroll(now, starting(shot), pace);
  const gait = (first ? smooth(clamp(now / turning)) : 1) * (last ? smooth(clamp(left / turning)) : 1);
  const s = clamp(distance / length);
  return { shot, k, s, gait, blend: { leave: 0, arrive: 1, whole: s }[name] ?? mix(.46, .54, k) };
}
