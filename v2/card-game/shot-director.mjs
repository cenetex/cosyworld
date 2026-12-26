import { cardCamera } from "./card-camera.mjs";
import { projectFoot } from "./shore-route.mjs";
import { differs, hides, viewfinder } from "./walk-shots.mjs";
import { walkSight } from "./walk-sight.mjs";

export const SETTLE = 380, REST = 900, HOLD = 1500;
const near = .4, tray = .002;
const swings = [.165, .5, .34, .7];
const turns = [0, .3, -.3, .6, -.6];

export function covers(camera, { kind, ideal, points }, w, h, floor) {
  return points.length > 0 && points.every(point => {
    const drop = kind === "hands" ? .8 : .3;
    const { left, top, depth, pixels } = projectFoot(point, camera, w, h, floor);
    return depth > .6 && pixels >= near * ideal && left > .1 * w && left < .9 * w &&
      top > .03 * h && top + drop * pixels < floor * h;
  });
}

function options(frame, base, a, b, w, h, floor) {
  const film = (shot, from = base) => cardCamera(from, shot, a, b, w, h, floor);
  if (frame.kind === "pair" || frame.kind === "both" || (frame.kind === "reaction" && b))
    return turns.map(turn => film(frame, [...base.slice(0, 3), base[3] + turn]));
  const side = frame.side ?? 1;
  if (frame.kind === "hands") return [side, -side].map(way => film({ ...frame, side: way }));
  return swings.flatMap(swing => [side, -side].map(way => film({ ...frame, side: way, swing })));
}

export function findShot(frame, { base, a, b, w, h, floor, others = [], sight = null, from = null }) {
  if (!a) return base;
  const view = viewfinder(w, h, floor), cast = [a, b].filter(Boolean);
  const look = camera => ({ yaw: camera[3], pixels: view.project(a, camera).pixels });
  let best;
  for (const [taste, camera] of options(frame, base, a, b, w, h, floor).entries()) {
    if (taste >= best?.cost) break;
    const masked = others.filter(p => cast.some(q => hides(p, camera, q))).length;
    const unseen = sight ? cast.reduce((n, p) => n + [.12, .35].filter(down =>
      sight.blocks(camera, [p.x, p.y - down, p.z], 1)).length, 0) : 0;
    const ahead = sight ? view.foreground(camera, { ...a, y: a.y - 1.7 }) : [];
    const loom = ahead.filter(at => sight.blocks(camera, at, 1)).length / (ahead.length || 1);
    const jars = from && view.project(a, from).depth > .6 && !differs(look(from), look(camera));
    const cost = taste + 12 * unseen + 6 * masked + 30 * Math.max(0, loom - .04) + 5 * !!jars;
    if (!best || cost < best.cost) best = { cost, camera };
  }
  return best.camera;
}

export function createSightline(reach = 5) {
  let set, home, sight;
  return (scenery, points) => {
    const [at] = points;
    if (!scenery || !at) return null;
    if (set !== scenery || !home || Math.hypot(home.x - at.x, home.z - at.z) > 1.5) {
      set = scenery;
      home = { x: at.x, z: at.z };
      sight = walkSight(scenery, points, reach);
    }
    return sight;
  };
}

export function createShotDirector() {
  let air = null, cue = null, floor = null, rise = null, tall = null, held = false;
  return {
    get air() { return air; },
    get due() { return cue?.due ?? rise?.due ?? null; },
    forget() { air = cue = null; held = false; },
    floor: height => height === tall ? floor : null,
    level(goal, now, height, { snap = false, busy = false } = {}) {
      if (height !== tall) { floor = null; held = false; }
      tall = height;
      if (floor === null || Math.abs(goal - floor) < tray || snap || (cue && now >= cue.due)) {
        rise = null;
        held ||= busy;
        return (floor = floor !== null && Math.abs(goal - floor) < tray ? floor : goal);
      }
      held ||= busy;
      if (held) {
        rise = null;
        return floor;
      }
      if (!rise || Math.abs(goal - rise.goal) >= tray) rise = { goal, due: now + SETTLE };
      if (now < rise.due) return floor;
      rise = null;
      return (floor = goal);
    },
    direct({ key, kind, wide = false, frame = null, film, sees = () => false, size, live = false }, now, urgent = false) {
      const take = (camera, since) => {
        air = { key, kind, wide, frame, size, camera: wide ? null : camera, since };
        cue = null;
        return air;
      };
      if (!air) {
        take(wide ? null : film(null), now);
        return { ...air, cut: false };
      }
      if (air.size !== size) {
        if (!air.wide) return { ...take(wide ? null : film(null), now), cut: true };
        air.size = size;
      }
      if (air.key === key) {
        cue = null;
        air.frame = frame;
        if (live) air.camera = film(null);
        return { ...air, cut: false };
      }
      if (!live && (wide ? air.wide : sees(air.camera))) {
        Object.assign(air, { key, frame });
        cue = null;
        return { ...air, cut: false };
      }
      if (cue?.key !== key) cue = { key, asked: now };
      if (!wide && cue.size !== size) Object.assign(cue, { size, camera: film(air.camera) });
      cue.due = urgent ? now : Math.max(cue.asked + (wide ? REST : SETTLE), air.since + HOLD);
      if (now < cue.due) return { ...air, cut: false };
      return { ...take(cue.camera ?? null, now), cut: true };
    },
  };
}
