import { clamp, smooth } from "./math.mjs";
import { projectFoot } from "./shore-route.mjs";
import { shotAt, walkPlan } from "./walk-plan.mjs";

const degrees = Math.PI / 180;
const turnRate = 14 * degrees, apart = 30 * degrees, grown = 1.4, tall = 1.78;
const beats = [0, .25, .5, .75, 1], glances = [0, .125, .25, .375, .5, .625, .75, .875, 1];
const turns = [-65, -52, -39, -26, -13, 0, 13, 26, 39, 52, 65];
export const roadCenters = [.5, .42, .58, .34, .66];
export const roadStops = cuts => !cuts ? roadCenters :
  cuts.length > 1 ? roadCenters.map(at => cuts[0] + (cuts[1] - cuts[0]) * at) : [];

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
  function foreground(camera, point, across = 6, down = 6) {
    const [x, y, z, yaw] = camera, c = Math.cos(yaw), s = Math.sin(yaw);
    const { left, top, depth, pixels } = project({ x: x + s, y, z: z - c }, camera), scale = pixels * depth;
    const near = .6 * Math.hypot(point.x - x, point.z - z), low = point.y + .3 - y;
    return Array.from({ length: across * down }, (_, i) => {
      const side = ((i % across + .5) / across * w - left) / scale;
      const rise = (top - (Math.floor(i / across) + .5) / down * h) / scale;
      const far = rise * near < low ? Math.max(0, low / rise) : near;
      return [x + far * (s + side * c), y + far * rise, z + far * (side * s - c)];
    });
  }
  return { w, h, project, seen, skyline, foreground };
}

export function hides({ x, z }, eye, point) {
  const dx = point.x - eye[0], dz = point.z - eye[2], far = Math.hypot(dx, dz);
  const along = ((x - eye[0]) * dx + (z - eye[2]) * dz) / far;
  return along > 0 && along < far - .3 && Math.abs((x - eye[0]) * dz - (z - eye[2]) * dx) / far < .45;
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

export function directWalk({ length, visit = 0, kind, gate, cuts, stops = roadStops(cuts), figures = [], place, rests, view, own, painted, climb, tight, vistas = [], sight = { blocks: () => false, tears: () => false } }) {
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
  const masked = ({ shot, camera }) => beats.filter(k => {
    const point = place(during(shot, k).s), eye = camera(k, point);
    return figures.some(figure => hides(figure, eye, point));
  }).length / beats.length;
  const open = ({ shot, camera }) => glances.every(k => {
    const { s, blend } = during(shot, k), point = place(s), eye = camera(k, point);
    return [.75, 1.55].every(up => !sight.blocks(eye, [point.x, point.y + up, point.z], blend));
  });
  const looms = ({ shot, camera }) => 30 * Math.max(0, [0, .5, 1].reduce((sum, k) => {
    const { s, blend } = during(shot, k), point = place(s), eye = camera(k, point), ahead = view.foreground(eye, point);
    return sum + ahead.filter(at => sight.blocks(eye, at, blend)).length / ahead.length;
  }, 0) / 3 - .04);
  const jars = (a, b) => 5 * !differs(a.ends[1], b.ends[0]) + 5 * (a.side * b.side < 0);
  function choose(options, taste) {
    const ranked = options.map(option => ({ option, cost: taste(option) + 20 * lost(option) + 8 * masked(option) }))
      .sort((a, b) => a.cost - b.cost);
    let best;
    for (const { option, cost } of ranked.slice(0, 40)) {
      if (cost >= best?.total) break;
      if (!open(option)) continue;
      const total = cost + (option.vista ? 0 : looms(option));
      if (!best || total < best.total) best = { option, cost, total };
    }
    return { ...(best ?? ranked[0]).option, clean: best?.cost < 5 };
  }
  function ending(shot, far) {
    const arriving = shot.name === "arrive", anchor = place(+arriving), edge = place(during(shot, +!arriving).s);
    const camera = held(view, rests[+arriving], anchor, edge, far, shot.ms / 1000, arriving), wide = camera(+!arriving);
    const walls = far === 1 ? 0 : view.skyline(wide).filter(([x, , z]) => sight.blocks(wide,
      [wide[0] + x / 200, wide[1], wide[2] + z / 200], +arriving)).length;
    return { cost: far - 1 + .2 * walls, ...look(shot, camera) };
  }
  function aside(shot, small, sizes) {
    const at = place(during(shot, .5).s), next = place(during(shot, .6).s);
    const views = turns.flatMap(yaw => sizes.map(([size, rise]) => {
      const camera = roadside(view, at, next, yaw * degrees, small / size, rise);
      return { yaw, rise, ...look(shot, (k, point) => camera(point)) };
    }));
    const whole = views.filter(({ camera }) => !sight.tears(camera(.5, at), view.skyline(camera(.5, at)), during(shot, .5).blend));
    return whole.length || shot.name === "road" ? whole : views;
  }
  function chosen(shot, { eye: [x, y, z], aim: [a, b, c], lens, center }) {
    const camera = [x, y, z, Math.atan2(a - x, z - c), lens, 0];
    camera[5] = .5 - view.project({ x: a, y: b, z: c }, camera).top / view.h;
    return look({ ...shot, center }, () => [...camera]);
  }
  function direct(plan) {
    const { shots } = plan;
    if (shots[0].name === "whole") return plan;
    const [leave, gateway, road, arrive] = ["leave", "gate", "road", "arrive"].map(name => shots.find(shot => shot.name === name));
    const first = leave ?? gateway;
    const still = [0, 1].map(i => {
      const face = { yaw: rests[i][3], pixels: view.project(place(i), rests[i]).pixels };
      return { ends: [face, face], side: 0 };
    });
    const cutaways = (shot, i) => aside(shot, still[i].ends[0].pixels, shot === gateway ? [[1.1, 1.4], [1.6, 1.4], [.68, 1.4], [1.6, 2.2]] : [[1.1, 1.4]]).map(option =>
      ({ ...option, cut: true, cost: 2 + 5 * !differs(still[i].ends[0], option.ends[i]) * (1 - i) + Math.abs(option.yaw) / 65 }));
    const pushes = [1, 1.3, 1.55, 1.8, 2.2];
    const leaving = first && [...leave ? pushes.map(far => ending(leave, far)) : [], ...cutaways(first, 0)];
    const grand = vistas.map(({ camera, cost }, i) => ({ cost: cost - vistas[0].cost - 6 + 4 * (i < visit), cut: true, vista: true,
      ...look(arrive, () => [...camera]) }));
    const arriving = tight ? [ending(arrive, 1)] : [...grand, ...pushes.map(far => ending(arrive, far)), ...cutaways(arrive, 1)];
    let before = first ? choose(leaving, ({ cost }) => cost) : still[0];
    let after = choose(arriving, option => option.cost + (road ? 0 : jars(before, option)));
    if (first && !road && jars(before, after)) before = choose(leaving, option => option.cost + jars(option, after));
    if (leave && !road && !gate && before.side * after.side < 0) return direct(walkPlan(length, 2, null, null, cuts));
    if (climb) {
      const last = road && look(shots.at(-2), shots.at(-2).camera);
      after = choose(arriving, option => option.cost + (last ? jars(last, option) : 0));
      Object.assign(arrive, { camera: after.camera, cut: true, vista: after.vista });
      return plan;
    }
    const middle = road && painted && look(road, painted);
    if (middle) {
      if (first) before = choose(leaving, option => option.cost + jars(option, middle));
      after = choose(arriving, option => option.cost + jars(middle, option));
    }
    if (first) Object.assign(first, { camera: before.camera, cut: before.cut });
    if (gateway) {
      const sill = place(during(gateway, 1).s), eye = before.camera(1, sill), goal = place(1);
      gateway.blend = +((eye[0] - sill.x) * (goal.x - sill.x) + (eye[2] - sill.z) * (goal.z - sill.z) > 0);
    }
    Object.assign(arrive, { camera: after.camera, cut: true, vista: after.vista });
    if (!road) return plan;
    if (middle) {
      Object.assign(road, { camera: painted, cut: true });
      return plan;
    }
    const given = own && choose([chosen(road, own)], option => jars(before, option) + jars(option, after));
    const goal = view.w < view.h ? .35 : .75, small = Math.min(before.ends[1].pixels, after.ends[0].pixels);
    const options = stops.flatMap(center => aside({ ...road, center }, small, [[1.1, 1.4], [1.5, 1.4], [1.7, 2.9]]));
    const chosenRoad = given?.clean ? given : options.length && choose(options, option =>
      jars(before, option) + jars(option, after) + Math.abs(Math.abs(option.side) - goal) +
      .4 * Math.abs(option.yaw) / 65 + Math.abs(option.shot.center - stops[0]) + .2 * (option.rise > 2));
    if (!chosenRoad.clean) return direct(walkPlan(length, 1, null, null, cuts));
    Object.assign(road, { center: chosenRoad.shot.center, camera: chosenRoad.camera, cut: true });
    return plan;
  }
  return direct(walkPlan(length, visit, kind, gate, cuts, climb, tight ? 1500 : undefined));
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
