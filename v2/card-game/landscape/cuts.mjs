import { gateway } from "./gateways.mjs";
import { smoothStep } from "./surfaces.mjs";
import { trailRoutes } from "../shore-route.mjs";

const joined = new Set([
  "greek-palace/greek-road-theban-stair", "greek-heracles-altar/greek-road-theban-stair",
  "greek-fates-terrace/greek-sanctuary", "greek-battlefield/greek-polynices-hollow",
]);
const country = new Set(["greek-athens/greek-road-athens-eleusis", "greek-attic-farm/greek-wine-press"]);
const lands = ["elysium-", "solar-"];
const roadShots = new Map([
  ["greek-corinth/greek-road-isthmian-grove", { set: "olive-lane" }],
  ["greek-areopagus/greek-road-troezen-coast", { set: "coast-road" }],
  ["greek-cithaeron-shrine/greek-road-cithaeron-eleusis", { set: "pine-pass" }],
  ["greek-road-scythia/greek-scythian-crag", { set: "crag-face", top: "greek-scythian-crag" }],
  ["greek-athens/greek-road-potters-lane", { set: "olive-lane", view: "other" }],
  ["willows-camp/willows-landing", { set: "willow-tunnel" }],
  ["willows-camp/willows-thicket", { set: "willow-tunnel" }],
  ["willows-bank/willows-thicket", { set: "willow-tunnel" }],
]);
const pair = (a, b) => [a, b].sort().join("/");

export const inView = (a, b) => joined.has(pair(a, b)) || !!gateway(a, b) ||
  lands.some(land => a.startsWith(land) && b.startsWith(land));
export const countryRoad = (a, b) => country.has(pair(a, b));
export const roadShot = (a, b) => roadShots.get(pair(a, b));
export const roadLinks = () => [...roadShots.keys()];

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

export function cutTrack(pieces) {
  let length = 0;
  const parts = pieces.map((points, i) => {
    const part = { start: length, from: i ? behind : 0, ...strip(points) };
    length += part.length - part.from;
    return part;
  });
  const at = u => {
    const d = Math.max(0, Math.min(1, u)) * length;
    const i = Math.max(0, parts.findLastIndex(part => d >= part.start));
    const part = parts[i], walked = d - part.start;
    return { i, part, d: walked + part.from, t: walked / (part.length - part.from) };
  };
  return {
    cuts: parts.slice(1).map(part => part.start / length),
    at,
    point(u, close, lag = 0) {
      const { part, d } = at(u);
      return { ...part.track.mark("vale", 0, Math.max(0, d - lag) / part.length, close), length };
    },
  };
}
