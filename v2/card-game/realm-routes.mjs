import { foldTrail, handLaid } from "./landscape/folded-trails.mjs";
import forest from "./forest.json" with { type: "json" };
import { isVault } from "./landscape/portals.mjs";
import { roadHeight, roadDepth } from "./shore-escort.mjs";
import { canonicalPlace, crossings, packDefinitions, places, transports, frontierLayout, voidNumber, placeLightSource } from "./rules.mjs";
import { trailRoutes, groupClose, projectFoot } from "./shore-route.mjs";
import { terrace, worldFlight, onLadder, crossingCamera } from "./landscape/terraces.mjs";
import { worldOrigin as compass } from "./landscape/bearings.mjs";
import { sceneLink, scenes } from "./shore-scenes.mjs";
import { bearing, countryRoad, cutTrack, exitWalk, inView, laneAngle, legWalk, roadShot } from "./landscape/cuts.mjs";
import { gather, placeSets } from "./landscape/sets.mjs";
import { onWall, roadCamera, roadSets } from "./landscape/road-sets.mjs";
import { berth, berthShift, gangplank } from "./landscape/gangplank.mjs";
import { gateway, throughGate } from "./landscape/gateways.mjs";
import { bankHeight, quayHeight, smoothStep } from "./landscape/surfaces.mjs";

export const realmPlaces = new Set(Object.keys(places).filter((id) => canonicalPlace(id) === id));
export const realmPaths = new Map();
const ships = new Set(Object.values(transports).map((ship) => ship.place));
function connect(a, b, voyage = false) {
  if (a === b || !realmPlaces.has(a) || !realmPlaces.has(b)) return;
  const [from, to] = [a, b].sort();
  const key = from + "/" + to;
  if (!realmPaths.has(key)) realmPaths.set(key, { from, to, kind: terrain(from, to), ...(voyage && { voyage }) });
}
for (const id of realmPlaces) for (const dest of places[id].exits ?? []) connect(id, dest);
for (const pack of packDefinitions) for (const route of pack.routes ?? []) connect(route.from, route.to);
// A crossing aboard a ship (the Scylla or the Charybdis) is a voyage between two
// of her docks: a traveller boards at one dock by its gangplank and goes ashore
// at the other. The link keeps its place on the map, but no one walks it, so it
// lays no strip of ground over the sea or the land between them.
const sailed = new Set(["greek-scylla", "greek-ship"]);
for (const gate of crossings) if (!gate.retired) connect(gate.from, gate.to, sailed.has(gate.transport));
for (const { from, to } of forest.reflectionRoutes) connect(from, to);
for (const { place, docks } of Object.values(transports)) {
  for (const dock of docks) connect(place, dock);
}

export function passage(a, b) {
  if (!realmPlaces.has(a) || !realmPlaces.has(b) || a === b) return null;
  return realmPaths.get([a, b].sort().join("/"))?.kind ?? terrain(a, b);
}
function terrain(a, b) {
  if (placeLightSource.isDoorway(a, b)) return "door";
  if (countryRoad(a, b)) return "path";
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

const assigned = id => id !== "forest-cottage" && scenes.get(id);

const plot = site => site.region.streamed ? site.id : site.region.id;
const stageOf = id => assigned(id) || { id, region: { streamed: true } };
const sameGround = (a, b) => assigned(a) && assigned(a).region === assigned(b)?.region;

export function cutLink(a, b) {
  if (!realmPaths.has([a, b].sort().join("/"))) return false;
  if (countryRoad(a, b)) return true;
  if (sameGround(a, b) || berth(a, b) || terrace(a, b) || inView(a, b) || flush(a, b)) return false;
  return ["path", "stars"].includes(passage(a, b));
}

const lands = [/^greek-(aether|underworld)/, /^(greek-|theban)/, /^solar-/, /^hoppycat-/, /^willows-/, /^wilderness-/, /^elysium-/];
const landOf = keys => (lands.findIndex(land => land.test(keys[0])) + 1 || 5.5);
let shifts, roadShifts;
function settle() {
  const spots = new Map(), joins = [];
  for (const id of realmPlaces) {
    const key = plot(stageOf(id));
    if (!spots.has(key)) spots.set(key, []);
    spots.get(key).push(heading(id));
  }
  for (const { from, to, voyage } of realmPaths.values())
    if (!voyage && !berth(from, to) && !cutLink(from, to)) joins.push([plot(stageOf(from)), plot(stageOf(to))]);
  const placed = placeSets(gather(spots.keys(), joins), key => spots.get(key), landOf);
  const south = Math.min(...[...placed].flatMap(([key, shift]) => spots.get(key).map(p => p[2] + shift[2])));
  const extent = name => roadSets[name].extent;
  const north = Math.max(...[...placed].flatMap(([key, shift]) => spots.get(key).map(p => p[2] + shift[2])));
  roadShifts = new Map();
  for (const behind of [false, true]) {
    const roads = placeSets(Object.keys(roadSets).filter(name => !!roadSets[name].behind === behind).map(name => [name]), extent, () => 1);
    const depths = [...roads].flatMap(([name, shift]) => extent(name).map(p => p[2] + shift[2]));
    const move = behind ? north + apart - Math.min(...depths) : south - apart - Math.max(...depths);
    for (const [name, [x, y, z]] of roads) roadShifts.set(name, [x, y, z + move]);
  }
  return placed;
}
const apart = 320;
export function roadOrigin(name) {
  shifts ??= settle();
  return roadShifts.get(name);
}
function shiftOf(id) {
  shifts ??= settle();
  return shifts.get(plot(stageOf(id)));
}
function anchor(site) {
  shifts ??= settle();
  const shift = shifts.get(plot(site));
  return compass(site).map((v, i) => v + shift[i]);
}

function originOf(site, at) {
  const local = site.region.streamed && assigned(site.id);
  if (!local) return at(site);
  const [x, y, z] = plus(mark(local), at(local));
  return [x + .9, y - .65, z];
}
export const worldOrigin = site => originOf(site, anchor);
export const mapOrigin = site => originOf(site, compass);

const standing = id => footing(id, anchor);
const heading = id => footing(id, compass);
function footing(id, at) {
  const site = assigned(id);
  if (site) return plus(mark(site), at(site));
  const [x, y, z] = at({ id, region: { streamed: true } });
  const number = voidNumber(id);
  const chamber = frontierLayout.numbers.has(number) && ![13, 19, 21].includes(number);
  return [x - (chamber ? 1.23 : .9), y + .65, z];
}

function direction(p, q) {
  return Math.sign(q[0] - p[0] || p[2] - q[2] || q[1] - p[1]);
}

export function routeSign(a, b) {
  if (berth(a, b)) return Math.sign(-berthShift(a, b)[0]) || 1;
  return (!countryRoad(a, b) && terrace(a, b)?.sign) || direction(heading(a), heading(b));
}

function causeway(p, q, sign, kind, surveyed) {
  const [a, b] = sign > 0 ? [p, q] : [q, p];
  const width = b[0] - a[0], depth = b[2] - a[2];
  const ends = surveyed ?? sourcePath(a, b, width, kind);
  return {
    form: "path", sign, width, depth: sign * depth, rise: q[1] - p[1],
    center: (a[0] + b[0]) / 2, halfSpan: width / 2,
    y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, ends,
    decks: ends.slice(1).map((end, i) => ({ a: ends[i], b: end, stepped: false })),
  };
}

function sourcePath(a, b, width, kind, reach = 4.1) {
  const distance = Math.hypot(width, b[2] - a[2]);
  const n = Math.max(24, Math.round(distance * 1.6));
  const approach = Math.min(reach, .29 * width);
  const span = width - 2 * approach;
  const bow = kind === "gangway" ? 0 : Math.min(2.5, span * .08) * Math.cos(distance * .13);
  const ends = [a];
  const count = Math.ceil(approach / .85);
  for (let i = 1; i <= count; i++) ends.push([a[0] + approach * i / count, a[1], a[2]]);
  for (let i = 1; i < n; i++) {
    const t = i / n, curve = smoothStep(t);
    ends.push([
      a[0] + approach + span * t,
      mix(a[1], b[1], curve),
      mix(a[2], b[2], curve) + bow * Math.sin(Math.PI * t) ** 2,
    ]);
  }
  for (let i = count; i > 0; i--) ends.push([b[0] - approach * i / count, b[1], b[2]]);
  ends.push(b);
  return ends;
}

function straight(a, b) {
  const n = Math.max(12, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 1.6));
  return Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + (b[k] - v) * (k === 1 ? smoothStep(i / n) : i / n)));
}

function portApproach() {
  const pass = terrace("greek-piraeus", "greek-road-saronic");
  const [port, , quay] = anchor({ id: "greek-piraeus", region: { streamed: true } });
  const level = standing("greek-piraeus")[1];
  const edge = port - pass.width / 2 + pass.halfSpan;
  return ([x, y, z]) => {
    const rise = pass.rise * smoothStep((edge - x) / (2 * pass.halfSpan));
    return mix(y, level + rise, smoothStep((quay + 8 - z) / 2.8));
  };
}

// Two Greek stages side by side on one floor are joined, not linked by a path:
// the walk goes straight across from one floor to the other.
const shores = /aether|underworld|lemnos|thrace|troy-beach|tauris|aulis|pagasae|sicily|egypt-tomb|scylla|ajax-landing/;
function flush(a, b) {
  if (![a, b].every(id => id.startsWith("greek-") && !assigned(id) && !shores.test(id))) return false;
  if (passage(a, b) !== "path" || handLaid(a, b)) return false;
  const p = heading(a), q = heading(b);
  return Math.abs(p[1] - q[1]) < .3 && Math.hypot(p[0] - q[0], p[2] - q[2]) < 18;
}

export const joinedStages = flush;

const linked = id => [...realmPaths.values()].flatMap(({ from, to, kind }) =>
  from === id ? [{ next: to, kind }] : to === id ? [{ next: from, kind }] : []);

function ownWalk(id, next, kind) {
  const here = assigned(id), leg = here && sceneLink(id, next);
  if (leg) return legWalk(here.region, leg, anchor(here));
  if (cutLink(id, next) || !["cliff", "path"].includes(kind) || here || assigned(next) || gateway(id, next)) return null;
  const { paths, origin } = joinSites(site(id), site(next));
  return paths[0].points.map(p => p.map((v, i) => v + origin[i]));
}
const site = id => ({ id, region: { streamed: true, mark: () => ({ x: -.9, y: .65, z: 0 }) }, leg: 0, u: 0 });

const slope = (id, next) => {
  const p = heading(id), q = heading(next);
  return (q[2] - p[2]) / Math.max(1, Math.abs(q[0] - p[0]));
};

const water = .18;
const lean = (points, sign) => (points.at(-1)[0] - points[0][0]) * sign;

function streetLeg(id, target) {
  const { region } = assigned(id), sign = direction(heading(id), heading(target));
  const legs = region.paths.flatMap(({ from, to }) => from === id ? [to] : to === id ? [from] : []).map(next => sceneLink(id, next));
  const walk = leg => legWalk(region, leg, anchor(assigned(id)));
  return legs.sort((a, b) => lean(walk(b), sign) - lean(walk(a), sign))[0];
}

function streetExit(id, target) {
  const chosen = streetLeg(id, target);
  const peers = linked(id).filter(({ next }) =>
    cutLink(id, next) && !sceneLink(id, next) && streetLeg(id, next).leg === chosen.leg);
  if (peers.length > 1 && mark(assigned(id)).y > water) return null;
  return legWalk(assigned(id).region, chosen, anchor(assigned(id)));
}

const exitTo = (id, target) => exitFrom(id, target).points;

function exitFrom(id, target) {
  const sign = direction(heading(id), heading(target));
  const own = ownWalk(id, target);
  if (own) return { points: own, floor: !!assigned(id) };
  const street = assigned(id) && streetExit(id, target);
  if (street) return { points: street, floor: true };
  const peers = [], taken = [];
  for (const { next, kind } of linked(id)) {
    const walk = ownWalk(id, next, kind);
    if (walk) {
      if (Math.sign(lean(walk, 1)) === sign) taken.push(bearing(walk));
    } else if (cutLink(id, next) && routeSign(id, next) === sign) peers.push(next);
  }
  peers.sort((a, b) => slope(id, a) - slope(id, b) || a.localeCompare(b));
  return { points: exitWalk(standing(id), sign, laneAngle(peers.indexOf(target), peers.map(next => Math.atan(slope(id, next))), taken), isVault(id)), floor: false };
}

function* exitTrails() {
  for (const { from, to, kind, voyage } of realmPaths.values()) {
    if (!cutLink(from, to)) continue;
    for (const [id, target] of [[from, to], [to, from]]) {
      const { points, floor } = exitFrom(id, target), sign = Math.sign(points.at(-1)[0] - points[0][0]) || 1;
      if (sign < 0) points.reverse();
      yield { from, to, kind, points, sign, at: id, floor, ...(voyage && { voyage }) };
    }
  }
}

let trails, exitWalks;
function surveyTrails() {
  const paths = new Map(), grid = new Map();
  const span = 6;
  const key = (i, j) => i + j * 65536;
  for (const { from, to, kind, voyage } of realmPaths.values()) {
    if (kind === "door" || berth(from, to) || cutLink(from, to) || terrace(from, to) || sameGround(from, to)) continue;
    const p = heading(from), q = heading(to);
    const sign = direction(p, q);
    const reach = from === "greek-cithaeron-shrine" ? .25 : 4.1;
    const joined = joinedStages(from, to);
    let points = joined ? straight(...(sign > 0 ? [p, q] : [q, p])) :
      sourcePath(...(sign > 0 ? [p, q] : [q, p]), Math.abs(q[0] - p[0]), kind, reach);
    if (kind !== "stars" && !joined) foldTrail(points, sign > 0 ? from : to, sign > 0 ? to : from, kind);
    const gated = gateway(from, to);
    if (gated) {
      // Leave a gated place through its gate, not off the side of the stage.
      const out = gated.place === from, stand = out ? p : q, far = out ? q : p;
      const left = stand[0] < far[0], road = left ? points : [...points].reverse();
      const walk = throughGate(stand, far, compass({ id: gated.place, region: { streamed: true } }), gated, road);
      points = left ? walk : walk.reverse();
    }
    const shift = shiftOf(from);
    points = points.map(point => point.map((v, i) => v + shift[i]));
    paths.set(from + "/" + to, { from, to, kind, points, sign, ...(voyage && { voyage }) });
    for (const [index, [x, y, z]] of points.entries()) {
      const i = Math.floor(x / span), j = Math.floor(z / span);
      const landing = !index || index === points.length - 1;
      const sample = { x, y, z, landing };
      for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
        const k = key(a, b);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(sample);
      }
    }
  }
  const gradePort = portApproach();
  for (const { from, to, points } of paths.values()) {
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i], x = p[0], z = p[2];
      let total = 0, weight = 0, landing = 0, influence = 0;
      for (const q of grid.get(key(Math.floor(x / span), Math.floor(z / span)))) {
        const d = (x - q.x) ** 2 + (z - q.z) ** 2;
        if (d >= span * span) continue;
        const height = Math.max(0, 1 - ((q.y - p[1]) / 1.65) ** 2);
        const w = (1 - d / (span * span)) ** 3 * height ** 2 * (q.landing ? 8 : 1);
        if (q.landing) {
          const strength = smoothStep((span - Math.sqrt(d)) / 4.65) *
            smoothStep((1.1 - Math.abs(q.y - p[1])) / .3);
          if (strength > influence) {
            influence = strength;
            landing = q.y;
          }
        }
        total += w * q.y;
        weight += w;
      }
      const distance = end => Math.hypot(end[0] - x, end[2] - z);
      const approach = Math.min(distance(points[0]), distance(points.at(-1)));
      p[1] = mix(p[1], mix(total / weight, landing, influence), smoothStep((approach - 4.1) / 2.5));
      if (from === "greek-piraeus") p[1] = gradePort(p);
      // Willow Landing's sandy floor runs far along the bank: the walks off it
      // keep to that floor until they leave it, rather than dipping under it.
      if (to === "willows-landing") {
        const end = standing(to);
        p[1] = Math.max(p[1], mix(p[1], end[1], smoothStep((20 - Math.hypot(x - end[0], z - end[2])) / 6)));
      }
      // Willow Bank's lane keeps to the bank's own sand while it is on it.
      if (from === "pavilion" && to === "willows-bank")
        p[1] = mix(p[1], standing(to)[1], smoothStep((-29.5 - x) / 2.5));
      if (from === "greek-harbor" && to === "pond")
        p[1] = mix(p[1], bankHeight(z), smoothStep((z + 1) / 3));
      if (from === "greek-battlefield" && to === "greek-polynices-hollow") {
        const coast = anchor(scenes.get(from));
        const dx = x - coast[0], depth = z - coast[2], dz = depth - roadDepth(dx);
        p[1] = mix(p[1], coast[1] + quayHeight(depth), smoothStep((6 - Math.abs(dx + 7.6)) / 2));
        p[1] = mix(p[1], coast[1] + roadHeight(dx), smoothStep((6 - Math.abs(dz)) / 3.5));
      }
    }
  }
  return paths;
}

export function worldTrails() {
  trails ??= surveyTrails();
  exitWalks ??= [...exitTrails()];
  return [...trails.values(), ...exitWalks];
}

function cutTrip(a, b, kind) {
  const origin = worldOrigin(b), shift = worldOrigin(a).map((v, i) => v - origin[i]);
  const local = points => points.map(p => p.map((v, i) => v - origin[i]));
  const out = exitFrom(a.id, b.id), back = exitFrom(b.id, a.id);
  const open = (id, { floor }) => !floor || (assigned(id) && mark(assigned(id)).y <= water);
  const shots = [{ points: local(out.points), open: open(a.id, out) }];
  const through = roadShot(a.id, b.id);
  let road;
  if (through) {
    const [x, , z] = roadOrigin(through.set), offset = [x - origin[0], 0, z - origin[2]];
    const points = roadSets[through.set].path.map(p => p.map((v, i) => v + offset[i]));
    const onward = through.top ? b.id === through.top : routeSign(a.id, b.id) > 0;
    shots.push({ points: onward ? points : points.reverse() });
    road = { set: through.set, view: through.view ?? "main", offset };
  }
  shots.push({ points: local(back.points.reverse()), open: open(b.id, back) });
  const film = cutTrack(shots.map(shot => shot.points));
  const points = shots.flatMap(shot => shot.points);
  const lane = site => site.region.seat ? site.region.seat(1).x - site.region.seat(0).x : 1.13;
  return {
    a, b, kind, shift, origin, road, continuous: false,
    sign: routeSign(a.id, b.id), cuts: film.cuts, open: shots.map(shot => !!shot.open),
    link: { form: "path", cut: true, ends: points, decks: [], rise: points.at(-1)[1] - points[0][1] },
    paths: [{ from: a.id, to: b.id, points, follow: true }],
    mark(id, leg, u, close = 0) {
      const lead = film.point(u, close);
      const { i, t } = film.at(u), wall = i === 1 && road && roadSets[road.set].climb;
      if (wall) {
        const point = id === "vale" ? lead : film.point(u, close, .92);
        if (id !== "vale") point.x += (id === "keeper" ? 1 : -1) * wall.beside;
        return onWall(road, point);
      }
      if (id === "vale") return lead;
      const last = i === shots.length - 1;
      const rest = !i ? 1 - smoothStep(t / .25) : last ? smoothStep((t - .75) / .25) : 0;
      const point = film.point(u, close, .92 * (1 - rest));
      const side = id === "keeper" ? 1 : -1;
      point.x += side * (lane(i ? b : a) - (i ? 0 : .44 * close)) * rest;
      const { points } = shots[i], toward = points.at(-1)[2] > points[0][2] ? -1 : 1;
      point.z += toward * (.42 * (1 - rest) + .66 * Math.sin(Math.PI * rest));
      return point;
    },
    camera({ u, departureSlot, lastSlot }, w, h, floor) {
      if (u >= film.cuts.at(-1)) return b.region.camera({ ...b, lastSlot }, w, h, floor);
      if (road && u >= film.cuts[0]) {
        const finder = { w, h, project: (point, eye) => projectFoot(point, eye, w, h, floor) };
        return roadCamera(road, finder)(0, film.point(u));
      }
      return a.region.camera({ ...a, lastSlot: departureSlot }, w, h, floor).map((v, i) => v + (shift[i] ?? 0));
    },
  };
}

function trailCamera(lens, point, route, u) {
  const travel = smoothStep((point.length - 22) / 26);
  const weight = Math.sin(Math.PI * u) ** 2;
  const distance = Math.min(3.4, point.length * .031) * travel;
  const back = route.mark("vale", 0, u - .035);
  const next = route.mark("vale", 0, u + .035);
  const yaw = .73 * Math.atan2(next.x - back.x, Math.abs(next.z - back.z) + .1) * travel;
  const reach = lens[2] - point.z + .19 + distance;
  lens[0] = mix(lens[0], point.x - reach * Math.sin(yaw), weight);
  lens[1] += (.06 + distance * .47) * weight;
  lens[2] = mix(lens[2], point.z + reach * Math.cos(yaw), weight);
  lens[3] = mix(lens[3], yaw, weight);
  if (u > 0 && u < 1) lens[4] = 1 - .055 * weight;
}

function gateCamera(lens, point, { x, z }, u) {
  const aligned = smoothStep((0.6 - Math.abs(point.x - x)) / 0.4);
  const near = smoothStep((5.2 - Math.abs(point.z - z)) / 2.2);
  // Each end of the walk keeps its place's own camera.
  const weight = aligned * near * smoothStep(u / 0.06) * smoothStep((1 - u) / 0.06);
  lens[0] = mix(lens[0], point.x, weight);
  lens[3] = mix(lens[3], 0, weight);
}

export function previewSign(site, target, local) {
  if (!local || site.region.streamed || target === "forest-cottage") return routeSign(site.id, target);
  const route = site.region;
  const t = Number(local.reverse);
  const a = route.mark("vale", local.leg, t);
  const b = route.mark("vale", local.leg, 1 - t);
  return Math.sign(b.x - a.x || a.z - b.z);
}

const portals = new Set(["door", "mirror", "garret", "ladder", "campus", "spiral", "threshold"]);

export function joinSites(a, b, wheeled = false) {
  const kind = passage(a.id, b.id);
  if (!kind) return null;
  if (cutLink(a.id, b.id)) return cutTrip(a, b, kind);
  // Translate the departing scene into the destination frame so arrival has no camera cut.
  const start = mark(a),
    end = mark(b);
  const origin = worldOrigin(b);
  const moored = kind === "gangway" && berth(a.id, b.id);
  // A ship lies alongside the dock it serves, wherever its own scene is kept.
  const shift = moored ? berthShift(a.id, b.id) : worldOrigin(a).map((v, i) => v - origin[i]);
  const p = plus(start, shift), q = plus(end, zero);
  let link = moored ? gangplank(a.id, b.id, p, q) : terrace(a.id, b.id);
  if (wheeled && link?.form === "ladder") link.form = "ramp";
  const sign = link?.sign ?? direction(p, q);
  const door = kind === "door";
  const entering = !a.region.streamed;
  const leaving = kind === "path" && a.id === "forest-cottage";
  const parlour = [a.id, b.id].includes("boardyai-parlour");
  const x = parlour ? -10.94 : -9.35;
  let points;
  if (moored) {
    points = [p, ...link.ends, q];
  } else if (link) {
    link.depth = q[2] - p[2];
    Object.assign(link, worldFlight(link, (p[0] + q[0]) / 2 + 0.9, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, a.id));
    const ends = sign > 0 ? link.ends : [...link.ends].reverse();
    points = [p, ...ends, q];
  } else if (door) {
    const [dx, dy, dz] = entering ? shift : zero;
    const yard = entering ? start : end;
    const sill = (entering ? b : a).id === "greek-jocasta-rooms"
      ? [[2.5, 0], [2.69, .134], [2.88, .292], [3.07, .45], [6.2, .45]]
          .map(([d, h]) => [yard.x + 1 + dx, yard.y + h + dy, yard.z - d + dz])
      : [-6.76, -7.04, -7.7, -8.8].map((z, i) => [x + dx, (i ? 0.452 : 0.322) + dy, z + dz]);
    if (parlour) {
      for (const [u, v] of [[-.07, -9.6], [-.38, -10.43], [-1.2, -11.3], [-2.54, -12.03]])
        sill.push([x + u + dx, .452 + dy, v + dz]);
    }
    points = [p, ...(entering ? sill : sill.reverse()), q];
  } else {
    trails ??= surveyTrails();
    const path = trails.get([a.id, b.id].sort().join("/"));
    const surveyed = path?.points.map(point => point.map((n, i) => n - origin[i]));
    link = causeway(p, q, sign, kind, surveyed);
    points = sign > 0 ? link.ends : [...link.ends].reverse();
  }
  const gate = moored ? (moored.ship === b.id ? [link.plank.a, link.plank.b] : [link.plank.b, link.plank.a])
    : door ? Array(2).fill(points.at(entering ? 2 : -3)) : link?.form === "mirror" ? Array(2).fill(points.reduce((a, b) =>
      Math.abs(b[2] - link.z) < Math.abs(a[2] - link.z) ? b : a)) : null;
  // Where the walk passes through a gate, the camera lines up behind the traveller to follow through it.
  const gated = !link || link.form === "path" ? gateway(a.id, b.id) : null;
  const doorway = gated && (() => {
    const [x, , z] = anchor({ id: gated.place, region: { streamed: true } });
    return { x: x + (gated.x ?? 0) - origin[0], z: z + gated.z - origin[2] };
  })();
  const paths = [{ from: a.id, to: b.id, points, follow: true }];
  const route = trailRoutes(paths);
  const length = route.mark("vale", 0, 0).length;
  const path = link?.form === "path";
  const ladder = link?.form === "ladder";
  const gap = parlour ? .105 : door ? .135 : Math.min(.12, .92 / length);
  const merge = parlour ? .145 : Math.min(.2, 2.15 / length);
  // Walks that head toward the camera keep the escort on the far side; so does a long walk to a stair.
  // Through a gate the escort follows behind: leaving, the walk heads away from the camera; arriving, toward it.
  const side = doorway ? (gated.place === a.id ? 1 : -1) : (path || door || moored || link?.via) && q[2] > p[2] ? -1 : 1;
  return {
    a,
    b,
    kind,
    // Both ends of a gangplank stay in view: the harbour around the ship, the ship at the quay.
    continuous: portals.has(kind) || !!moored || isVault(a.id) || isVault(b.id),
    sign,
    link,
    gate,
    shift,
    origin,
    paths,
    mark(id, leg, u, close = 0) {
      if (id === "vale") {
        const point = route.mark(id, leg, u, close);
        if (link?.form === "ladder") onLadder(link, point);
        return point;
      }
      const blend = smoothStep(u / merge) * smoothStep((1 - u) / merge);
      const point = route.mark("vale", leg, u - gap * blend);
      const lane = site => site.region.seat
        ? site.region.seat(1).x - site.region.seat(0).x : 1.13 - .44 * close;
      point.x += (id === "keeper" ? 1 : -1) * mix(lane(a), lane(b), u) * (1 - blend);
      if (ladder) onLadder(link, point);
      const lead = route.mark("vale", leg, u);
      const lateral = Math.abs(point.x - lead.x);
      const pass = 4 * blend * (1 - blend);
      const bow = .62 * pass * (1 - smoothStep((lateral - .25) / .65));
      const portal = (door && (entering ? b : a).id === "greek-jocasta-rooms") || link?.form === "garret" || link?.form === "mirror";
      const depth = portal ? Math.min(1, Math.abs(lead.z - point.z) / Math.max(.001, gap * length * blend)) : 0;
      const stride = link?.scale ? .28 - .2 * blend : .28;
      point.z += side * (bow + (door || ladder ? 0 : stride * blend)) * (1 - depth);
      return point;
    },
    camera({ u, departureSlot, lastSlot }, w, h, floor) {
      const left = a.region.camera({...a, lastSlot: departureSlot}, w, h, floor).map((v, i) => v + (shift[i] ?? 0));
      const right = b.region.camera({...b, lastSlot}, w, h, floor);
      const point = route.mark("vale", 0, u);
      const blend = smoothStep(u);
      const arc = Math.sin(Math.PI * u);
      const lens = Array.from({ length: blend === 1 ? right.length : blend ? Math.max(left.length, right.length) : left.length }, (_, i) => mix(left[i] ?? +(i === 4), right[i] ?? +(i === 4), blend));
      lens[0] += point.x - mix(p[0], q[0], blend);
      lens[1] += point.y - mix(p[1], q[1], blend) + 0.23 * arc;
      lens[2] += point.z - mix(p[2], q[2], blend) + (door ? -1.28 : 0.36) * arc;
      if (link?.form === "path") trailCamera(lens, point, route, u);
      else if (link) crossingCamera(link, lens, route, u, point);
      if (doorway) gateCamera(lens, point, doorway, u);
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
        if (parlour) {
          const z = (entering ? shift[2] : 0) - point.z;
          const clear = smoothStep((z - 10.93) / 1.15);
          const hinge = smoothStep((z - 6.9) / 1.5) * (1 - clear);
          lens[0] = mix(lens[0], x + (entering ? shift[0] : 0), hinge);
          lens[2] -= .71 * hinge;
          lens[3] = mix(lens[3], Math.atan2(point.x - lens[0], lens[2] - point.z), middle);
        }
      }
      return lens;
    },
  };
}
