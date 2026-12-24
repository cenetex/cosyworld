import { gateway } from "./gateways.mjs";
import { smoothStep } from "./surfaces.mjs";
import { projectFoot, trailRoutes } from "../shore-route.mjs";

const joined = new Set([
  "greek-palace/greek-road-theban-stair", "greek-heracles-altar/greek-road-theban-stair",
  "greek-fates-terrace/greek-sanctuary", "greek-battlefield/greek-polynices-hollow",
]);
const country = new Set(["greek-athens/greek-road-athens-eleusis", "greek-attic-farm/greek-wine-press"]);
const lands = ["elysium-", "solar-"];
const roadShots = new Map([
  ["greek-corinth/greek-road-isthmian-grove", "greek-road-oeta-pass"],
]);
const pair = (a, b) => [a, b].sort().join("/");

export const inView = (a, b) => joined.has(pair(a, b)) || !!gateway(a, b) ||
  lands.some(land => a.startsWith(land) && b.startsWith(land));
export const countryRoad = (a, b) => country.has(pair(a, b));
export const roadShot = (a, b) => roadShots.get(pair(a, b));

const reach = 8.5, behind = 1.3, turn = 2.2;
const degrees = Math.PI / 180;
const lanes = [-28, 0, 28, 54].map(angle => angle * degrees);

export function laneAngle(rank, compass, taken) {
  const free = lanes.filter(lane => !taken.some(angle => Math.abs(angle - lane) < 23 * degrees));
  if (compass.length === 1) return free.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a);
  const miss = from => compass.reduce((sum, angle, i) => sum + Math.abs(free[from + i] - angle), 0);
  let best = 0;
  for (let from = 1; from + compass.length <= free.length; from++) if (miss(from) < miss(best)) best = from;
  return free[best + rank];
}

export const bearing = points => {
  const from = points[0], to = points.find(p => Math.hypot(p[0] - from[0], p[2] - from[2]) > 1.2) ?? points.at(-1);
  return Math.atan2(to[2] - from[2], Math.abs(to[0] - from[0]));
};

const ease = s => s < .6 ? s : s < 1.4 ? s - (s - .6) ** 2 / 1.6 : 1;

export function exitWalk(stand, sign, angle, mouth) {
  const depth = Math.max(-1.5, Math.min(2.8, turn * Math.tan(angle)));
  return Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return mouth ?
      [stand[0] + sign * 4.6 * smoothStep((t - .4) / .6), stand[1], stand[2] + (7.6 + 1.3 * depth) * t] :
      [stand[0] + sign * reach * t, stand[1], stand[2] + depth * ease(reach * t / turn)];
  });
}

export function legWalk(region, { leg, reverse }, home) {
  const at = t => region.mark("vale", leg, reverse ? 1 - t : t);
  const span = Math.min(1, reach / at(0).length);
  return Array.from({ length: 15 }, (_, i) => {
    const { x, y, z } = at(span * i / 14);
    return [x + home[0], y + home[1], z + home[2]];
  });
}

const strip = points => {
  const track = trailRoutes([{ from: "a", to: "b", points, follow: true }]);
  return { track, length: track.mark("vale", 0, 0).length };
};

export function cutShots(shots) {
  const parts = shots.map(({ points, camera, pan }, i) => {
    const { track, length } = strip(points);
    const across = Math.sign(points.at(-1)[0] - points[0][0]) || 1;
    return { track, length, camera, pan, side: i ? -across : across, from: i ? behind : 0 };
  });
  let total = 0;
  for (const part of parts) {
    part.start = total;
    total += part.length - part.from;
  }
  const at = u => {
    const d = Math.max(0, Math.min(1, u)) * total;
    const i = Math.max(0, parts.findLastIndex(p => d >= p.start));
    const part = parts[i];
    return { part, i, d: d - part.start + part.from, t: (d - part.start) / (part.length - part.from) };
  };
  const point = (id, u, close, lag = 0) => {
    const { part, d } = at(u);
    return { ...part.track.mark(id, 0, Math.max(0, d - lag) / part.length, close), length: total };
  };
  return {
    length: total,
    cuts: parts.slice(1).map(p => p.start / total),
    at, point,
    lens(u, w, h, floor, first, last) {
      const { part, i, t } = at(u), p = point("vale", u);
      const lens = part.camera(w, h, floor, i ? last : first), rest = part.track.mark("vale", 0, +(i > 0 && i === parts.length - 1));
      const away = parts.length === 1 ? 0 : !i ? smoothStep(t) : i === parts.length - 1 ? 1 - smoothStep(t) : 1;
      const { left, pixels, depth } = projectFoot(rest, lens, w, h, floor);
      const edge = (part.side > 0 ? w - left : left) / Math.max(1, pixels);
      const pan = part.pan ?? Math.max(.2, 1 - (edge + .2) / reach);
      lens[0] += (p.x - rest.x) * pan + (part.side * Math.max(0, .3 - edge) + Math.tan(lens[3]) * depth) * away;
      lens[1] += (p.y - rest.y) * pan;
      lens[2] += (p.z - rest.z) * (p.z > rest.z ? 1 : pan);
      lens[3] *= 1 - away;
      return lens;
    },
  };
}
