import { wideFrame } from "./realms/pond-camera.mjs";
import { groupClose } from "./shore-route.mjs";
import { shotAt, wholePlan } from "./walk-plan.mjs";
import { directWalk, loweredEye, roadCenters, turningMs, viewfinder } from "./walk-shots.mjs";
import { walkSight } from "./walk-sight.mjs";

export function planTrip(walk, region, { w, h, floor, slots }, scenery, visit = walk.visit) {
  const path = walk.route ?? region, { leg, reverse } = walk;
  const view = viewfinder(w, h, floor), close = groupClose(w, h, floor);
  const along = s => reverse ? 1 - s : s;
  const place = s => path.mark("vale", leg, along(s), close);
  const follow = s => {
    const u = along(s);
    return wideFrame(path.camera({ ...slots, leg, u }, w, h, floor), path.mark("vale", leg, u).y, w, h);
  };
  const { length } = path.mark("vale", leg, 0);
  const sight = scenery && walkSight(scenery, [0, 1, ...roadCenters].map(place));
  let plan = directWalk({ length, visit, kind: walk.route?.kind, place, rests: [follow(0), follow(1)], view, sight });
  if (plan.shots[0].name !== "whole") return plan;
  plan = wholePlan(length, turningMs(s => follow(s)[3], plan), plan.shots[0].pace);
  plan.shots[0].camera = (k, point, s) => loweredEye(follow(s), point, s, view);
  return plan;
}

export function tripAt(walk, plan, ms) {
  const step = shotAt(plan, ms);
  return { ...step, u: walk.reverse ? 1 - step.s : step.s, done: ms >= plan.ms };
}
