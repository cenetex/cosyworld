import { wideFrame } from "./realms/pond-camera.mjs";
import { roadCamera } from "./landscape/road-sets.mjs";
import { groupClose } from "./shore-route.mjs";
import { shotAt, wholePlan } from "./walk-plan.mjs";
import { directWalk, loweredEye, roadStops, turningMs, viewfinder } from "./walk-shots.mjs";
import { walkSight } from "./walk-sight.mjs";

function roadView(link, place) {
  const data = link?.view ?? link?.via?.view;
  if (!data) return;
  const top = [link.ends[0], link.ends.at(-1)].reduce((a, b) => b[1] > a[1] ? b : a);
  const { eye, aim, at, lens } = data;
  const [from, to, [x, y, z]] = [eye, aim, at].map(offset => offset.map((n, i) => n + top[i]));
  const gap = s => Math.hypot(place(s).x - x, place(s).y - y, place(s).z - z);
  let center = 0;
  for (let i = 1; i <= 160; i++) if (gap(i / 160) < gap(center)) center = i / 160;
  return { eye: from, aim: to, lens, center };
}

export function planTrip(walk, region, { w, h, floor, slots, figures }, scenery, visit = walk.visit) {
  const path = walk.route ?? region, { leg, reverse } = walk;
  const view = viewfinder(w, h, floor), close = groupClose(w, h, floor);
  const along = s => reverse ? 1 - s : s;
  const place = s => path.mark("vale", leg, along(s), close);
  const follow = s => {
    const u = along(s);
    return wideFrame(path.camera({ ...slots, leg, u }, w, h, floor), path.mark("vale", leg, u).y, w, h);
  };
  const { length } = path.mark("vale", leg, 0);
  const cuts = walk.route?.cuts;
  const gate = walk.route?.gate?.map(([x, , z]) => {
    const gap = i => Math.hypot(place(i / 160).x - x, place(i / 160).z - z);
    let best = 0;
    for (let i = 1; i <= 160; i++) if (gap(i) < gap(best)) best = i;
    return best * length / 160;
  });
  const own = roadView(walk.route?.link, place);
  const painted = walk.route?.road && roadCamera(walk.route.road, view);
  const sight = scenery && walkSight(scenery, [...[0, 1, ...roadStops(cuts), ...gate?.map(at => at / length) ?? []].map(place),
    ...own ? [own.eye, own.aim].map(([x, , z]) => ({ x, z })) : []]);
  let plan = directWalk({ length, visit, kind: walk.route?.kind, gate, cuts, figures, place, rests: [follow(0), follow(1)], view, own, painted, sight });
  if (plan.shots[0].name !== "whole") return plan;
  plan = wholePlan(length, turningMs(s => follow(s)[3], plan), plan.shots[0].pace);
  plan.shots[0].camera = (k, point, s) => loweredEye(follow(s), point, s, view);
  return plan;
}

export function tripAt(walk, plan, ms) {
  const step = shotAt(plan, ms);
  return { ...step, u: walk.reverse ? 1 - step.s : step.s, done: ms >= plan.ms };
}
