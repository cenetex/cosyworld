import { clamp, smooth } from "./math.mjs";
import { projectFoot } from "./shore-route.mjs";
import { shotAt, walkPlan } from "./walk-plan.mjs";

const degrees = Math.PI / 180;
const turnRate = 14 * degrees, apart = 30 * degrees, grown = 1.4, tall = 1.78;
const beats = [0, .25, .5, .75, 1], glances = [0, .125, .25, .375, .5, .625, .75, .875, 1];
const turns = [-65, -52, -39, -26, -13, 0, 13, 26, 39, 52, 65];
export const roadCenters = [.5, .42, .58, .34, .66];

export function viewfinder(w, h, floor) {
  const project = (point, camera) => projectFoot(point, camera, w, h, floor);
  function seen(camera, point) {
    const { left, top, depth, pixels } = project(point, camera);
    const half = .27 * pixels;
    return depth > .6 && left - half > .04 * w && left + half < .96 * w &&
      top - tall * pixels > .02 * h && top < .97 * h;
  }
  function skyline(camera) {
    const [x, y, z, yaw] = camera, c = Math.cos(yaw), s = Math.sin(yaw);
    const { left, depth, pixels } = project({ x: x + s, y, z: z - c }, camera);
    return [0, .25, .5, .75, 1].flatMap(at => [.12, .5].map(rise => {
      const side = (at * w - left) / (pixels * depth);
      return [s + side * c, rise, side * s - c].map(v => 400 * v);
    }));
  }
  return { w, h, project, seen, skyline };
}

export const differs = (a, b) =>
  Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw))) >= apart - 1e-6 ||
  Math.max(a.pixels, b.pixels) / Math.min(a.pixels, b.pixels) >= grown;

export function drift(before, after, yaw) {
  const x = after.x - before.x, z = after.z - before.z;
  const side = (x * Math.cos(yaw) + z * Math.sin(yaw)) / (Math.hypot(x, z) || 1);
  return Math.abs(side) < .25 ? 0 : side;
}

const pushed = ([x, y, z, yaw, lens, shift], anchor, far) =>
  [anchor.x + (x - anchor.x) * far, anchor.y + (y - anchor.y) * (1 + .4 * (far - 1)),
    anchor.z + (z - anchor.z) * far, yaw, lens ?? 1, shift ?? 0];

function held(view, rest, anchor, edge, far, seconds, arriving) {
  const wide = pushed(rest, anchor, far);
  const { left, depth, pixels } = view.project(edge, wide);
  const margin = Math.min(.12 * view.w + .27 * pixels, .4 * view.w);
  const aim = clamp(left, margin, view.w - margin), most = turnRate * seconds / 1.5;
  const pan = clamp(Math.atan((left - aim) / (pixels * depth)), -most, most);
  return k => {
    const u = smooth(arriving ? 1 - k : k);
    const camera = pushed(rest, anchor, 1 + (far - 1) * u);
    camera[3] += pan * u;
    return camera;
  };
}

function roadside(view, middle, next, yaw, pixels, rise) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const { depth, pixels: scale } = view.project(middle, [middle.x - 8 * s, middle.y + rise, middle.z + 8 * c, yaw]);
  const range = Math.max(3.4, depth * scale / pixels);
  const lead = .09 * view.w / pixels * drift(middle, next, yaw);
  const eye = [middle.x - range * s + lead * c, middle.y + rise, middle.z + range * c + lead * s, yaw, 1, 0];
  eye[5] = .7 - view.project(middle, eye).top / view.h;
  return point => [eye[0] + .4 * (point.x - middle.x), eye[1] + .4 * (point.y - middle.y),
    eye[2] + .4 * (point.z - middle.z), yaw, 1, eye[5]];
}

export function directWalk({ length, visit = 0, kind, place, rests, view, sight = { blocks: () => false, tears: () => false } }) {
  const during = (shot, k) => shotAt({ shots: [{ ...shot, start: 0 }], length }, k * shot.ms);
  function look(shot, camera) {
    const at = k => place(during(shot, k).s);
    const ends = [0, 1].map(k => {
      const point = at(k), eye = camera(k, point);
      return { yaw: eye[3], pixels: view.project(point, eye).pixels };
    });
    return { shot, camera, ends, side: drift(at(.4), at(.6), camera(.5, at(.5))[3]) };
  }
  const lost = ({ shot, camera }) => beats.filter(k => {
    const point = place(during(shot, k).s);
    return !view.seen(camera(k, point), point);
  }).length;
  const open = ({ shot, camera }) => glances.every(k => {
    const { s, blend } = during(shot, k), point = place(s), eye = camera(k, point);
    return [.75, 1.55].every(up => !sight.blocks(eye, [point.x, point.y + up, point.z], blend));
  });
  const jars = (a, b) => 5 * !differs(a.ends[1], b.ends[0]) + 5 * (a.side * b.side < 0);
  function choose(options, taste) {
    const ranked = options.map(option => ({ option, cost: taste(option) + 20 * lost(option) }))
      .sort((a, b) => a.cost - b.cost);
    const best = ranked.slice(0, 40).find(({ option }) => open(option));
    return { ...(best ?? ranked[0]).option, clean: best?.cost < 5 };
  }
  function ending(shot, far) {
    const arriving = shot.name === "arrive", anchor = place(+arriving), edge = place(during(shot, +!arriving).s);
    return { cost: far - 1, ...look(shot, held(view, rests[+arriving], anchor, edge, far, shot.ms / 1000, arriving)) };
  }
  function aside(shot, small, sizes) {
    const at = place(during(shot, .5).s), next = place(during(shot, .6).s);
    return turns.flatMap(yaw => sizes.map(([size, rise]) => {
      const camera = roadside(view, at, next, yaw * degrees, small / size, rise);
      return { yaw, rise, ...look(shot, (k, point) => camera(point)) };
    })).filter(({ camera }) => !sight.tears(camera(.5, at), view.skyline(camera(.5, at)), during(shot, .5).blend));
  }
  function direct(plan) {
    const { shots } = plan;
    if (shots[0].name === "whole") return plan;
    const [leave, road, arrive] = ["leave", "road", "arrive"].map(name => shots.find(shot => shot.name === name));
    const still = [0, 1].map(i => {
      const face = { yaw: rests[i][3], pixels: view.project(place(i), rests[i]).pixels };
      return { ends: [face, face], side: 0 };
    });
    const cutaways = (shot, i) => aside(shot, still[i].ends[0].pixels, [[1.1, 1.4]]).map(option =>
      ({ ...option, cut: true, cost: 2 + 5 * !differs(still[i].ends[0], option.ends[i]) * (1 - i) + Math.abs(option.yaw) / 65 }));
    const pushes = [1, 1.3, 1.55, 1.8, 2.2];
    const leaving = leave && [...pushes.map(far => ending(leave, far)), ...cutaways(leave, 0)];
    const arriving = [...pushes.map(far => ending(arrive, far)), ...cutaways(arrive, 1)];
    let before = leave ? choose(leaving, ({ cost }) => cost) : still[0];
    const after = choose(arriving, option => option.cost + (road ? 0 : jars(before, option)));
    if (leave && !road && jars(before, after)) before = choose(leaving, option => option.cost + jars(option, after));
    if (leave) Object.assign(leave, { camera: before.camera, cut: before.cut });
    Object.assign(arrive, { camera: after.camera, cut: true });
    if (!road) return plan;
    const goal = view.w < view.h ? .35 : .75, small = Math.min(before.ends[1].pixels, after.ends[0].pixels);
    const options = roadCenters.flatMap(center => aside({ ...road, center }, small, [[1.1, 1.4], [1.5, 1.4], [1.7, 2.9]]));
    const middle = options.length && choose(options, option =>
      jars(before, option) + jars(option, after) + Math.abs(Math.abs(option.side) - goal) +
      .4 * Math.abs(option.yaw) / 65 + Math.abs(option.shot.center - .5) + .2 * (option.rise > 2));
    if (!middle.clean) return direct(walkPlan(length, 1));
    Object.assign(road, { center: middle.shot.center, camera: middle.camera, cut: true });
    return plan;
  }
  return direct(walkPlan(length, visit, kind));
}

export function loweredEye(camera, point, s, view) {
  if (s <= 0 || s >= 1) return camera;
  const shot = [...camera.slice(0, 4), camera[4] ?? 1, camera[5] ?? 0];
  const { pixels } = view.project(point, shot);
  if (!(pixels > 0)) return shot;
  const drop = Math.max(0, shot[1] - point.y - 1.5) * Math.sin(Math.PI * s) ** 2;
  shot[1] -= drop;
  shot[5] += drop * pixels / view.h;
  return shot;
}

export function turningMs(yawAt, plan) {
  const samples = 96;
  let turn = 0, previous = yawAt(0);
  for (let i = 1; i <= samples; i++) {
    const yaw = yawAt(shotAt(plan, plan.ms * i / samples).s);
    turn = Math.max(turn, Math.abs(yaw - previous) * samples);
    previous = yaw;
  }
  return Math.min(9000, 1000 * turn / turnRate);
}
