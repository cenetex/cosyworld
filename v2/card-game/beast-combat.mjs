import { clamp, mix } from "./math.mjs";
import { smoothStep } from "./landscape/surfaces.mjs";

const still = { ahead: 0, up: 0, low: 0, pitch: 0, roll: 0, yaw: 0, nod: 0, look: 0, tilt: 0, ears: 0, jaw: 0, arms: 0, wag: 0, gust: 0, fore: 0, hind: 0 };
const styles = {
  wolf: {
    ready: { nod: .1, ears: -.3, jaw: .06, wag: .1 },
    threaten: { ahead: -.2, low: .1, pitch: .06, nod: .16, ears: -.8, jaw: .34, wag: .3 },
    attack: { ahead: .3, up: .1, pitch: -.12, nod: .06, ears: -1, jaw: .05, fore: -.75, hind: .7, wag: .2 },
    guard: { ahead: -.12, low: .12, pitch: .06, nod: .34, ears: -.7, jaw: .16 },
    hit: { ahead: -.24, low: .22, pitch: -.05, nod: .42, look: .4, tilt: .2, ears: -1.15, jaw: .12 },
    beaten: { ahead: -.18, low: .52, pitch: .02, nod: .44, look: .25, ears: -1.15 },
  },
  cat: {
    ready: { up: .03, pitch: .05, ears: -.15, arms: -.15, gust: .4 },
    threaten: { ahead: -.24, up: .14, pitch: -.2, roll: .14, nod: .18, ears: -.6, arms: .3, gust: 1.6, wag: .2 },
    attack: { ahead: .44, up: -.02, pitch: .38, nod: -.3, ears: -.8, arms: -1.15, gust: 3, wag: .3 },
    guard: { ahead: -.14, up: .08, pitch: -.22, nod: .24, ears: -.7, arms: -.8, gust: 2.2 },
    hit: { ahead: -.46, up: .26, pitch: -.46, roll: .5, nod: .3, ears: -1, arms: -.6, gust: 4, wag: .5 },
    beaten: { ahead: -.3, up: -.12, pitch: .22, roll: .1, nod: .46, ears: -1.1, arms: -.2 },
  },
  stand: {
    ready: { pitch: .04, nod: .04, arms: -.18 },
    threaten: { ahead: -.1, pitch: -.1, yaw: -.42, nod: .16, look: .34, ears: -.2, arms: .3, wag: .2 },
    attack: { ahead: .22, pitch: .2, yaw: .3, nod: -.12, look: -.24, ears: -.35, arms: -1.05, wag: .3 },
    guard: { ahead: -.06, pitch: -.07, yaw: .16, nod: .24, ears: -.4, arms: -.8 },
    hit: { ahead: -.12, pitch: -.2, roll: .08, nod: .4, look: .3, ears: -.6, arms: -.5, wag: .4 },
    beaten: { ahead: -.06, pitch: .2, low: .06, nod: .5, look: .1, ears: -.7, arms: .1 },
  },
  rooted: {
    threaten: { pitch: -.06, yaw: -.1 },
    attack: { pitch: .17, yaw: .06, ahead: .06 },
    guard: { pitch: -.02 },
    hit: { pitch: -.045, roll: .03 },
    beaten: { pitch: .07, roll: .02 },
  },
};
const names = Object.keys(still);

export const beastStance = (style, stance) => ({ ...still, ...styles[style][stance] });

export function beastMotion(style, cue, now) {
  if (!cue) return null;
  const to = beastStance(style, cue.pose);
  if (!cue.duration || now >= cue.start + cue.duration) return to;
  const { hold = 0 } = cue, from = cue.from ?? still;
  const t = clamp(((now - cue.start) / cue.duration - hold) / (1 - hold), 0, 1);
  const attack = cue.pose === "attack", u = attack ? smoothStep(t ** 1.35) : smoothStep(t), lift = Math.sin(Math.PI * t);
  const pose = Object.fromEntries(names.map(name => [name, mix(from[name], to[name], u)]));
  if (attack) {
    pose.jaw += style === "wolf" ? .62 * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** .6 : 0;
    pose.up += (style === "wolf" ? .1 : style === "cat" ? .08 : 0) * lift;
  } else if (cue.pose === "hit") pose.ahead -= .05 * lift;
  return pose;
}

const leg = .8;
export function beastLimbs(pose, legs) {
  const bend = legs ? Math.acos(1 - clamp(pose.low / leg, 0, .92)) : 0;
  return { ...pose, fore: pose.fore - bend, hind: pose.hind + (pose.low > .45 ? -bend : bend) };
}

export function beastHull({ x, y, z }, turn, pose, legs = false) {
  const { ahead, pitch, roll, yaw } = pose;
  const tall = legs ? 1 : 1 - .9 * pose.low, up = pose.up - (legs ? pose.low : 0);
  const basis = angle => { const c = Math.cos(angle), s = Math.sin(angle); return [[c, 0, -s], [0, 1, 0], [s, 0, c]]; };
  const times = (a, b) => b.map(v => [0, 1, 2].map(i => a[0][i] * v[0] + a[1][i] * v[1] + a[2][i] * v[2]));
  const a = Math.cos(pitch), b = Math.sin(pitch), c = Math.cos(roll), d = Math.sin(roll);
  const lean = times([[1, 0, 0], [0, a, b], [0, -b, a]], [[c, d, 0], [-d, c, 0], [0, 0, 1]]);
  const m = times(times(basis(turn + yaw), lean), basis(-turn));
  m[1] = m[1].map(v => v * tall);
  const at = [x + Math.sin(turn) * ahead, y + up, z + Math.cos(turn) * ahead];
  const shift = [0, 1, 2].map(i => at[i] - m[0][i] * x - m[1][i] * y - m[2][i] * z);
  return new Float32Array([...m[0], 0, ...m[1], 0, ...m[2], 0, ...shift, 1]);
}

const human = { reach: .66, front: .16, back: .45 };
const bodies = {
  rati: { style: "stand", reach: .92, front: .24, back: .45, high: 1.42 },
  whiskerwind: { style: "cat", reach: 1.1, front: .26, back: .55, high: 1.24 },
  skull: { style: "wolf", reach: .98, front: .5, back: 1.4, high: 1.42 },
  oak: { style: "rooted", reach: .78, front: .43, back: .45, high: 1.36 },
  listener: { style: "stand", reach: .9, front: .44, back: .46, high: 1.5 },
  "hoppycat-glim-twice": { style: "stand", reach: .92, front: .47, back: .6, high: 1.3 },
  badger: { style: "wolf", reach: 1.06, front: .74, back: .75, high: .68 },
  "ratiradio-raven": { style: "cat", reach: 1.4, front: .56, back: .72, high: 1.1 },
  "wilderness-briar-boar": { style: "wolf", reach: 1.24, front: .85, back: .76, high: .85 },
  "wilderness-scree-harpy": { style: "cat", reach: 1.4, front: .56, back: .72, high: 1.1 },
  "wilderness-brook-serpent": { style: "wolf", reach: .86, front: .5, back: .5, high: 1.4 },
  "wilderness-moss-guardian": { style: "stand", reach: .8, front: .3, back: .45, high: 1.4 },
  "wilderness-frost-stalker": { style: "wolf", reach: 1.18, front: .8, back: .82, high: 1.1 },
};
const figure = { style: "stand", reach: .8, front: .28, back: .45, high: 1.4 };
const flung = { wolf: .25, cat: .55, stand: .15, rooted: 0 };
export function beastBody(id, sculpted) {
  const body = bodies[id] ?? (sculpted ? figure : human);
  return { ...body, flung: flung[body.style] ?? 0 };
}

export function fallingLeaves(point, since, giant = false) {
  const seconds = since / 1000, count = giant ? 26 : 9, from = giant ? 3.1 : 2.3, wide = giant ? 2.6 : 1;
  if (seconds < 0 || seconds > 3) return [];
  return Array.from({ length: count }, (_, i) => {
    const t = seconds - .05 * (i % 4), a = i * 2.4, y = from + .16 * (i % 5) - 1.15 * t - .12 * Math.sin(3 * t + i);
    return t < 0 || y < .04 ? null : [point.x + wide * (.3 + .07 * (i % 4)) * Math.sin(a) + .1 * Math.sin(4 * t + i), point.y + y,
      point.z + wide * (.3 + .07 * (i % 4)) * Math.cos(a), a + 3 * t];
  }).filter(Boolean);
}
