import { wideFrame } from "./realms/pond-camera.mjs";
import { climbShots, roadCamera, roadSets } from "./landscape/road-sets.mjs";
import { groupClose } from "./shore-route.mjs";
import { PACE, shotAt, wholePlan } from "./walk-plan.mjs";
import { directWalk, loweredEye, roadStops, turningMs, viewfinder } from "./walk-shots.mjs";
import { walkSight } from "./walk-sight.mjs";
import { footfalls } from "./walk-steps.mjs";
import { walkAround } from "./walk-around.mjs";
import { smooth } from "./math.mjs";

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

function escorted(path, { leg, reverse }, { from, to }) {
  return { ...path, mark(id, at, u, ...rest) {
    const point = path.mark(id, at, u, ...rest), gap = Math.min(.45, 2.4 / point.length), q = reverse ? 1 - u : u;
    const [end, near] = q < .5 ? [from, q] : [to, 1 - q];
    if (id !== "keeper" || at !== leg || !end || near >= gap) return point;
    const [seat, share] = [path.mark(id, at, u < .5 ? 0 : 1, ...rest), 1 - smooth(near / gap)];
    for (const axis of ["x", "y", "z"]) point[axis] += (end[axis] - seat[axis]) * share;
    return point;
  } };
}

export function tripCourse(walk, region, { w, h, floor }, scenery, figures, ends) {
  const whole = walk.route ?? region, path = ends ? escorted(whole, walk, ends) : whole, close = groupClose(w, h, floor), { leg } = walk;
  const count = Math.ceil(path.mark("vale", leg, 0).length / .8);
  const marks = Array.from({ length: count + 1 }, (_, i) => path.mark("vale", leg, i / count, close));
  const sight = scenery ? walkSight(scenery, marks, 3) : null;
  return walkAround(path, { leg, close, figures, companion: !!walk.companion, sight }) ?? (ends ? path : null);
}

export function tripSteps({ route, course, leg, reverse }, region, { w, h, floor }, scenery) {
  const path = course ?? route ?? region, close = groupClose(w, h, floor), length = path.mark("vale", leg, 0).length;
  const turned = reverse ? Math.PI : 0;
  const walker = id => q => {
    const p = path.mark(id, leg, reverse ? 1 - q : q, close);
    return { ...p, heading: p.heading + turned };
  };
  const count = Math.ceil(length / .8), marks = Array.from({ length: count + 1 }, (_, i) => walker("vale")(i / count));
  if (!marks.some((p, i) => i && Math.abs(p.y - marks[i - 1].y) > .1)) return null;
  if (!scenery && !marks.some(p => p.climb)) return null;
  const sight = walkSight(scenery ?? {}, marks, 1.6);
  const ground = p => sight.floor(p.x, p.z, p.y + .34, p.y - .45);
  const [vale, keeper] = ["vale", "keeper"].map(id => footfalls(walker(id), ground, length));
  return vale && { vale, keeper };
}

export function planTrip(walk, region, { w, h, floor, slots, figures }, scenery, visit = walk.visit, steps = tripSteps(walk, region, { w, h, floor }, scenery)) {
  const path = walk.course ?? walk.route ?? region, { leg, reverse } = walk;
  const view = viewfinder(w, h, floor), close = groupClose(w, h, floor);
  const span = path.mark("vale", leg, 0).length;
  const along = s => {
    const q = steps ? steps.vale.paced(s) : s;
    return reverse ? 1 - q : q;
  };
  const place = s => path.mark("vale", leg, along(s), close);
  const follow = s => {
    const u = along(s);
    return wideFrame(path.camera({ ...slots, leg, u }, w, h, floor), path.mark("vale", leg, u).y, w, h);
  };
  const length = steps?.vale.effort ?? span;
  const cuts = walk.route?.cuts;
  const gate = walk.route?.gate?.map(([x, , z]) => {
    const gap = i => Math.hypot(place(i / 160).x - x, place(i / 160).z - z);
    let best = 0;
    for (let i = 1; i <= 160; i++) if (gap(i) < gap(best)) best = i;
    return best * length / 160;
  });
  const own = roadView(walk.route?.link, place);
  const filmed = center => steps ? steps.vale.filmed(center, 2 * PACE) : center;
  if (own) own.center = filmed(own.center);
  const stops = [...new Set([...roadStops(cuts).map(filmed), ...roadStops(cuts)])];
  const road = walk.route?.road, high = road && climbShots(road, view), painted = road && !high && roadCamera(road, view);
  const climb = high?.map(({ at: [x, y, z], ...shot }) => {
    const gap = u => {
      const p = path.mark("vale", leg, u, close);
      return Math.hypot(p.x - x, p.y - y, p.z - z);
    };
    let best = cuts[0];
    for (let i = 0; i <= 400; i++) {
      const u = cuts[0] + (cuts[1] - cuts[0]) * i / 400;
      if (gap(u) < gap(best)) best = u;
    }
    return { ...shot, center: steps ? steps.vale.spent(reverse ? 1 - best : best) : reverse ? 1 - best : best };
  }).sort((a, b) => a.center - b.center);
  const sight = scenery && walkSight(scenery, [...[0, 1, ...stops, ...gate?.map(at => at / length) ?? []].map(place),
    ...own ? [own.eye, own.aim].map(([x, , z]) => ({ x, z })) : []]);
  let plan = directWalk({ length, visit, kind: walk.route?.kind, gate, cuts, stops, figures, place, rests: [follow(0), follow(1)], view, own, painted, climb, tight: road && roadSets[road.set].tight, sight,
    vistas: scenery?.vistas?.w === w && scenery.vistas.h === h ? scenery.vistas.shots : [] });
  plan.steps = steps;
  if (plan.shots[0].name !== "whole") return plan;
  plan = wholePlan(length, turningMs(s => follow(s)[3], plan), plan.shots[0].pace);
  plan.steps = steps;
  plan.shots[0].camera = (k, point, s) => loweredEye(follow(s), point, s, view);
  return plan;
}

export function hurryTrip(walk, elapsed) {
  const taps = walk.taps ??= [];
  if (taps.length < 3) taps.push(elapsed);
}

export function tripAt(walk, plan, ms) {
  if (walk.taps) {
    const elapsed = ms, ramp = 300;
    for (const tap of walk.taps) {
      const t = Math.max(0, elapsed - tap);
      ms += t < ramp ? t * t / (2 * ramp) : t - ramp / 2;
    }
  }
  const step = shotAt(plan, ms);
  const q = plan.steps ? plan.steps.vale.paced(step.s) : step.s;
  return { ...step, q, u: walk.reverse ? 1 - q : q, done: ms >= plan.ms };
}
