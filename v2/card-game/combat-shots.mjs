import { smoothStep } from "./landscape/surfaces.mjs";
import { hides, viewfinder } from "./walk-shots.mjs";
import { walkSight } from "./walk-sight.mjs";

const cutLead = 200, closing = 900;
const eyes = 1.4;
const looks = {
  set: { yaws: [0, .22, -.22, .44, -.44], ranges: [5.2, 4.2, 3.4], push: .08 },
  wind: { yaws: [.46, .3, .62, .8], ranges: [3.6, 2.9, 2.3], push: .1 },
  hit: { yaws: [.36, .52, .2, 0, -.2], ranges: [4.8, 3.9, 3.1], push: .16 },
};

export function fightShot(cue, now, last = null) {
  const { act } = cue;
  const pair = (kind, subject, partner) =>
    last?.kind === kind && last.subject === subject && last.partner === partner && last.cue === cue
      ? last : { kind, subject, partner, cue, start: now };
  if (cue.regroup && (!act || now < cue.start + cue.duration)) return pair("wind", cue.first, cue.second);
  if (cue.frozen) return act?.phase === "beaten" && last ? last : pair("hit", cue.second, cue.first);
  if (!act || now < cue.start + cue.duration) return pair("set", cue.first, cue.second);
  const { beat, phase, scale, timing } = act;
  const { actorId, targetId } = beat;
  if (beat.kind === "intercept") return pair("set", cue.first, cue.second);
  if (phase === "beaten") return last ?? pair("hit", targetId, actorId);
  if (beat.kind === "attack" && (phase === "impact" || phase === "resolve" ||
      (phase === "strike" && now >= act.at + (timing.recoil - cutLead) * scale)))
    return pair("hit", targetId, actorId);
  if (phase === "strike" && last) return last;
  if (last?.cue === cue && last.kind === "hit" && last.subject === actorId) return last;
  return pair("wind", actorId, targetId);
}

const giant = {
  set: { yaws: [.42, -.42, .62, -.62, .22], ranges: [5.6, 4.6], high: .21 },
  wind: { yaws: [.62, -.62, .42, -.42], ranges: [4.4, 3.6], high: .29 },
  hit: { yaws: [.42, -.42, .62, -.62, .22], ranges: [5.2, 4.2], high: .24 },
};

function frameGiant(shot, person, tree, w, h, floor, { yaw, range } = {}, view = viewfinder(w, h, floor)) {
  const look = giant[shot.kind], turn = yaw ?? look.yaws[0], angle = Math.atan2(-tree.open[0], tree.open[1]) + turn;
  range ??= look.ranges[0];
  const c = Math.cos(angle), s = Math.sin(angle);
  const pixels = h * look.high / 1.78;
  const camera = [person.x - s * range, person.y + eyes, person.z + c * range, angle, 1, 0];
  camera[4] = pixels / view.project(person, camera).pixels;
  const off = -Math.sign(turn) * .14 * w / pixels;
  camera[0] -= c * off;
  camera[2] -= s * off;
  camera[5] = .84 - view.project(person, camera).top / h;
  return camera;
}

export function frameFight(shot, a, b, w, h, floor, { yaw, range } = {}, view = viewfinder(w, h, floor)) {
  if (a.open || b.open) return a.open ? frameGiant(shot, b, a, w, h, floor, { yaw, range }, view)
    : frameGiant(shot, a, b, w, h, floor, { yaw, range }, view);
  const look = looks[shot.kind], tall = w < h;
  const side = Math.sign(b.x - a.x) || 1;
  const [tail, rear] = [a, b].map(p => Math.max(0, (p.body?.back ?? 0) - .45));
  yaw = shot.kind === "set" ? yaw ?? look.yaws[0] : -side * (yaw ?? look.yaws[0]);
  range ??= look.ranges[0];
  const thrown = (a.body?.flung ?? 0) + Math.max(0, (a.body?.front ?? 0) - .16);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const behind = (a.body?.back ?? 0) + (a.body?.flung ?? 0) + .1 - (tail + thrown) / 2;
  const gap = Math.hypot(b.x - a.x, b.z - a.z);
  const across = side * ((b.x - a.x) * c + (b.z - a.z) * s);
  const long = tall && !tail && !rear && across > 1.3;
  const room = shot.kind === "set" ? Math.max(gap, shot.spread ?? 0) + 1.5 + tail + rear
    : shot.kind === "wind" ? (tall ? 1.25 : 2.5) + tail * 1.4
      : (long ? 2.05 : across + (tall ? 1.2 : 1.6)) + tail + rear * .5 + thrown * 1.4;
  const high = h * (shot.kind === "set" ? .5 : shot.kind === "wind" ? tall ? .64 : .82 : tall ? .56 : .7) / 1.78;
  const pixels = Math.min(w / room, high);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  const slide = (shot.kind === "set" ? (rear - tail) / 2 : shot.kind === "wind" ? -.2 * tail : -(tail + thrown) / 2) / (gap || 1);
  const at = shot.kind === "set" ? mid : a;
  const point = { x: at.x + (b.x - a.x) * slide, y: at.y, z: at.z + (b.z - a.z) * slide };
  const lead = shot.kind === "set" ? 0 : shot.kind === "wind" ? tall && tail ? -.06 : tall ? Math.max(-.08, Math.min(.07, (across - .5) * pixels / w - .5)) : .13
    : long ? .15 : Math.min(across * pixels / (2 * w), .5 - Math.max(.6, 1.16 * behind) * pixels / w);
  const left = .5 - side * lead;
  const foot = tall ? .72 : shot.kind === "wind" && !tail ? .97 : .87;
  const camera = [point.x - s * range, point.y + eyes, point.z + c * range, yaw, 1, 0];
  camera[4] = pixels / view.project(point, camera).pixels;
  const off = (left - .5) * w / pixels;
  camera[0] -= c * off;
  camera[2] -= s * off;
  camera[5] = foot - view.project(point, camera).top / h;
  return camera;
}

function choose(shot, a, b, w, h, floor, sight, others) {
  const { yaws, ranges } = a.open || b.open ? giant[shot.kind] : looks[shot.kind];
  const view = viewfinder(w, h, floor);
  let best;
  for (const [i, range] of ranges.entries()) for (const [j, yaw] of yaws.entries()) {
    const taste = i * 1.5 + j;
    if (taste >= best?.cost) continue;
    const camera = frameFight(shot, a, b, w, h, floor, { yaw, range }, view);
    const unseen = [a, b].reduce((sum, p, n) => sum + [[.35, .5], [.75, 1], [1.25, 1], [1.6, 1]].reduce((n, [up, weight]) =>
      n + weight * +!!sight?.blocks(camera, [p.x, p.y + up, p.z], 1), 0) * (p.open ? 0 : n && shot.kind === "wind" ? .3 : 1), 0);
    const masked = others.filter(p => [a, b].some(q => hides(p, camera, q))).length;
    const ahead = sight ? view.foreground(camera, a) : [];
    const loom = ahead.filter(at => sight.blocks(camera, at, 1)).length / (ahead.length || 1);
    const cost = taste + 12 * unseen + 6 * masked + 30 * Math.max(0, loom - .04);
    if (!best || cost < best.cost) best = { cost, yaw, range };
  }
  return best;
}

export function createFightCamera() {
  let shot, sight, scenery, home;
  return {
    get shot() { return shot; },
    forget() { shot = sight = scenery = null; },
    film(cue, now, { places, points = places, w, h, floor, set }) {
      const next = fightShot(cue, now, shot);
      const a = places.get(next.subject), b = places.get(next.partner);
      if (!a || !b) return null;
      if (set && (scenery !== set || !home || Math.hypot(home.x - a.x, home.z - a.z) > 2)) {
        scenery = set;
        home = a;
        sight = walkSight(set, [a, b], 6);
      }
      if (next !== shot) {
        shot = next;
        if (shot.kind === "set") {
          const from = [shot.subject, shot.partner].map(id => points.get(id) ?? places.get(id));
          shot.spread = Math.abs(from[0].x - from[1].x);
        }
        shot.pick = null;
      }
      const wide = w < h;
      if (!shot.pick || shot.wide !== wide) {
        shot.wide = wide;
        const others = [...places].filter(([id]) => id !== shot.subject && id !== shot.partner).map(([, p]) => p);
        shot.pick = choose(shot, a, b, w, h, floor, sight, others);
      }
      const camera = frameFight(shot, a, b, w, h, floor, shot.pick);
      const time = (now - shot.start) / (closing * (cue.act?.scale || 1));
      const near = 1 + (cue.frozen ? 0 : looks[shot.kind].push * smoothStep(time));
      const { left, top } = viewfinder(w, h, floor).project({ ...a, y: a.y + 1.2 }, camera);
      camera[4] *= near;
      const after = viewfinder(w, h, floor).project({ ...a, y: a.y + 1.2 }, camera);
      const hold = (left - after.left) / after.pixels;
      camera[0] -= Math.cos(camera[3]) * hold;
      camera[2] -= Math.sin(camera[3]) * hold;
      camera[5] += (top - after.top) / h;
      return camera;
    },
  };
}
