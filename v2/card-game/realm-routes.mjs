import { canonicalPlace, crossings, places, transports } from "./rules.mjs";
import { trailRoutes, groupClose, projectFoot } from "./shore-route.mjs";
import { terrace, flights, onLadder, crossingCamera } from "./landscape/terraces.mjs";
import { bearing } from "./landscape/bearings.mjs";
import { smoothStep } from "./landscape/surfaces.mjs";

export const realmPlaces = new Set(Object.keys(places).filter((id) => canonicalPlace(id) === id));
export const realmPaths = new Map();
const ships = new Set(Object.values(transports).map((ship) => ship.place));
function connect(a, b) {
  if (a === b || !realmPlaces.has(a) || !realmPlaces.has(b)) return;
  const [from, to] = [a, b].sort();
  const key = from + "/" + to;
  if (!realmPaths.has(key)) realmPaths.set(key, { from, to, kind: terrain(from, to) });
}
for (const id of realmPlaces) for (const dest of places[id].exits ?? []) connect(id, dest);
for (const gate of crossings) if (!gate.retired) connect(gate.from, gate.to);
for (const { place, docks } of Object.values(transports)) {
  for (const dock of docks) connect(place, dock);
}

export function passage(a, b) {
  if (!realmPlaces.has(a) || !realmPlaces.has(b) || a === b) return null;
  return realmPaths.get([a, b].sort().join("/"))?.kind ?? terrain(a, b);
}
function terrain(a, b) {
  const gate = a === "behind-station" ? b : b === "behind-station" ? a : "";
  if (gate === "boardyai-parlour" || gate === "ratiradio-staff-kitchen") return "door";
  const link = terrace(a, b);
  if (link) return link.campus ? "campus" : link.form;
  if (ships.has(a) || ships.has(b)) return "gangway";
  if ([a, b].some((id) => id.startsWith("elysium-"))) return "stars";
  if ([a, b].every((id) => id.startsWith("ruby-high-"))) return "campus";
  return "path";
}

export function roomCamera(point, w, h, floor) {
  const narrow = groupClose(w, h, floor);
  const depth = 4.19 - narrow * 0.55;
  const probe = projectFoot(point, [point.x, point.y + 1, point.z + depth, 0], w, h, floor);
  const reach = Math.max(depth, (3.52 * probe.pixels * depth) / w);
  return [point.x + 0.9, point.y + 1.51, point.z + reach, 0];
}

const plus = (p, [x, y, z]) => [p.x + x, p.y + y, p.z + z];
const mark = (site) => site.region.mark("vale", site.leg, site.u);
const zero = [0, 0, 0];
const mix = (a, b, u) => a * (1 - u) + b * u;

const order = new Map([...realmPlaces].map((id, i) => [id, i]));
export function routeSign(a, b) {
  return terrace(a, b)?.sign || bearing(a, b)?.sign || Math.sign(order.get(b) - order.get(a));
}

export function previewSign(site, target, local) {
  if (!local || site.region.streamed || target === "forest-cottage") return routeSign(site.id, target);
  const route = site.region;
  const t = Number(local.reverse);
  const a = route.mark("vale", local.leg, t);
  const b = route.mark("vale", local.leg, 1 - t);
  return Math.sign(b.x - a.x || a.z - b.z);
}

export function joinSites(a, b, wheeled = false) {
  const kind = passage(a.id, b.id);
  if (!kind) return null;
  // Translate the departing scene into the destination frame so arrival has no camera cut.
  const start = mark(a),
    end = mark(b);
  const link = terrace(a.id, b.id) ?? (kind === "path" ? bearing(a.id, b.id) : null);
  if (link?.form === "path" && (!a.region.streamed || !b.region.streamed)) link.rise = end.y - start.y;
  if (wheeled && link?.form === "ladder") link.form = "ramp";
  const sign = link?.sign || routeSign(a.id, b.id);
  const door = kind === "door";
  const entering = a.id === "behind-station";
  const leaving = kind === "path" && a.id === "forest-cottage";
  const width = link?.width ?? 13.2;
  const shift = [end.x - start.x - sign * width, end.y - start.y, end.z - start.z];
  if (link) {
    shift[1] -= link.rise;
    shift[2] -= link.depth;
  }
  const x = [a.id, b.id].includes("boardyai-parlour") ? -10.94 : -9.35;
  if (door) {
    const room = entering ? end : start;
    const scale = entering ? 1 : -1;
    shift[0] = (room.x - x) * scale;
    shift[1] = (room.y - 0.452) * scale;
    shift[2] = (room.z + 12.4) * scale;
  }
  const p = plus(start, shift),
    q = plus(end, zero);
  let points;
  if (link) {
    Object.assign(link, flights(link, (p[0] + q[0]) / 2 + 0.9, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2));
    const ends = sign > 0 ? link.ends : [...link.ends].reverse();
    points = [p, ...ends, q];
  } else if (door) {
    const [dx, dy, dz] = entering ? shift : zero;
    const sill = [-6.76, -7.04, -7.7, -8.8].map((z, i) => [x + dx, (i ? 0.452 : 0.322) + dy, z + dz]);
    points = [p, ...(entering ? sill : sill.reverse()), q];
  } else if (kind === "stars" || kind === "gangway") {
    const span = bearing(a.id, b.id)?.distance ?? 1;
    const bow = .82 * Math.cos(span * 1.31);
    points = Array.from({ length: 17 }, (_, i) => [
      mix(p[0], q[0], i / 16), p[1], p[2] + bow * Math.sin(Math.PI * i / 16) ** 2,
    ]);
  } else {
    points = [p, q];
  }
  const paths = [{ from: a.id, to: b.id, points, follow: true }];
  const route = trailRoutes(paths);
  return {
    a,
    b,
    kind,
    sign,
    link,
    shift,
    paths,
    mark(id, leg, u, close = 0) {
      if (!link && !door) {
        const point = route.mark(id, leg, u, close);
        if (id === "keeper" && (a.region.seat || b.region.seat)) {
          const shift = site => site.region.seat
            ? site.region.seat(1).x - site.region.seat(0).x - (1.29 - .43 * close)
            : 0;
          point.x += shift(a) * smoothStep(1 - u / .3) + shift(b) * smoothStep((u - .7) / .3);
        }
        return point;
      }
      if (id === "vale") {
        const point = route.mark(id, leg, u, close);
        if (link?.form === "ladder") onLadder(link, point);
        return point;
      }
      const blend = smoothStep(u / 0.20) * smoothStep((1 - u) / 0.20);
      const offset = (id === "keeper" ? 1 : -1) * (1.13 - 0.44 * close);
      const point = route.mark("vale", leg, u - (door || link?.form === "ladder" ? 0.135 : 0.064) * blend);
      point.x += offset * (1 - blend);
      if (link?.form === "ladder") onLadder(link, point);
      else if (link) point.z += 0.28 * blend;
      return point;
    },
    camera({ u }, w, h, floor) {
      const left = a.region.camera(a, w, h, floor).map((v, i) => v + (shift[i] ?? 0));
      const right = b.region.camera(b, w, h, floor);
      const point = route.mark("vale", 0, u);
      const blend = smoothStep(u);
      const arc = Math.sin(Math.PI * u);
      const lens = left.map((v, i) => mix(v, right[i], blend));
      lens[0] += point.x - mix(p[0], q[0], blend);
      lens[1] += point.y - mix(p[1], q[1], blend) + 0.23 * arc;
      lens[2] += point.z - mix(p[2], q[2], blend) + (door ? -1.28 : 0.36) * arc;
      if (link) crossingCamera(link, lens, route, u, point);
      if (leaving) {
        // Watch Vale leave from inside, then follow out behind them, so the room never shows as an open box.
        const look = smoothStep(u / 0.32) * smoothStep((1 - u) / 0.3);
        const yaw = sign * 0.8;
        const follow = [point.x - 3.4 * Math.sin(yaw), point.y + 1.5, point.z + 3.4 * Math.cos(yaw), yaw];
        for (let i = 0; i < 4; i++) lens[i] = mix(lens[i], follow[i], look);
      }
      if (door) {
        const s = entering ? u : 1 - u;
        const middle = smoothStep(s / 0.275) * smoothStep((1 - s) / 0.105);
        lens[0] = mix(lens[0], point.x, middle);
        lens[1] = mix(lens[1], point.y + 1.18, middle);
        lens[2] = mix(lens[2], point.z + 2.87, middle);
        lens[3] *= 1 - middle;
      }
      return lens;
    },
  };
}
