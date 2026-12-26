import { placement } from "./shore-route.mjs";
import { clamp, smooth } from "./math.mjs";

const seen = 2.8, met = 1.7, crowded = 1.25, touching = .65;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const fade = (value, none, full) => smooth(clamp((value - none) / (full - none)));

export function noticePassing(point, turn, walkers) {
  let near = null, nearest = seen;
  for (const walker of walkers) {
    const away = Math.hypot(walker.x - point.x, walker.z - point.z);
    if (away < nearest && Math.abs(walker.y - point.y) < 1.2) [near, nearest] = [walker, away];
  }
  if (!near || nearest < .05) return null;
  const { gait = 1 } = near, side = wrap(Math.atan2(near.x - point.x, near.z - point.z) - turn);
  const heed = gait * fade(nearest, seen, met) * fade(Math.abs(side), 2.7, 1.9);
  const ground = gait * fade(nearest, crowded, touching);
  if (heed < .002 && ground < .002) return null;
  const x = (point.x - near.x) / nearest, z = (point.z - near.z) / nearest;
  return {
    head: heed * clamp(.6 * side, -.8, .8),
    eyes: heed * clamp(.3 * side, -.3, .3),
    body: heed * clamp(.14 * side, -.2, .2),
    lean: ground * (x * Math.cos(turn) - z * Math.sin(turn)),
    back: -ground * (x * Math.sin(turn) + z * Math.cos(turn)),
  };
}

export function noticePassersby({ actors, residents = [], meeting, talk }) {
  if (talk || meeting && !["give", "trade"].includes(meeting.kind)) return;
  const standing = [], walkers = [];
  for (const actor of new Set([...actors, ...residents])) {
    const pose = placement.get(actor.figure);
    if (!pose?.point || pose.offscreen) continue;
    if (pose.walking) walkers.push({ ...pose.point, gait: pose.stride });
    else if (actor.pose !== "sleep" && !actor.rest && actor.stance !== "away" && !pose.reach && !pose.transfer && !pose.trading && Number.isFinite(pose.restTurn)) standing.push(pose);
  }
  if (walkers.length) for (const pose of standing) {
    pose.notice = noticePassing(pose.point, pose.restTurn - pose.yaw, walkers);
    pose.restTurn += pose.notice?.body ?? 0;
  }
}
