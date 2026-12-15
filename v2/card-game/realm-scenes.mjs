import { realmPlaces, roomCamera, passage, joinSites } from "./realm-routes.mjs";
import { projectFoot } from "./shore-route.mjs";
import { scenes, sceneLink, shorePlace, valleyJourney } from "./shore-scenes.mjs";
import { backdrop } from "./scene.mjs";
import { places, frontierLayout, voidNumber, visibleExits } from "./rules.mjs";

const rooms = {
  id: "realm",
  streamed: true,
  mark(id) {
    return { x: id === "vale" ? -0.9 : id === "keeper" ? 0.22 : 1.34, y: 0.65, z: 0, heading: 0, length: 0 };
  },
  camera(shot, w, h, floor) {
    return roomCamera(this.mark("vale"), w, h, floor);
  },
  describe({ id, world, painting, night, lamp, oak }) {
    return {
      seed: world?.run?.seed ?? 143,
      id,
      painting,
      night,
      lit: lamp,
      oak,
      scenery: world?.elysiumCoordinates?.[id]?.scenery,
      lights: [],
      materials: {},
    };
  },
};
const chamber = {
  ...rooms,
  mark(id) {
    return { ...rooms.mark(id), ...this.seat(id === "vale" ? 0 : 1) };
  },
  seat(slot) {
    const row = Math.floor(slot / 4);
    const x = [-1.23, 1.23, -.41, .41][slot % 4];
    return { x: x + row * .35, z: slot < 2 ? 0 : -.62 - .94 * row };
  },
  camera(shot, w, h, floor) {
    const lens = rooms.camera(shot, w, h, floor);
    const crown = projectFoot({ x: 0, y: 6.1, z: -6.3 }, lens, w, h, floor);
    const retreat = Math.min(.8, Math.max(0, .065 * h - crown.top) / (.7 * crown.pixels));
    lens[1] += retreat * 1.51 / lens[2];
    lens[2] += retreat;
    return lens;
  },
};
const cells = new Map([...realmPlaces].map((id) => {
  const number = voidNumber(id);
  const region = frontierLayout.numbers.has(number) && ![13, 19, 21].includes(number) ? chamber : rooms;
  return [id, { id, region, leg: 0, u: 0 }];
}));

export function routeSite(id) {
  return (id !== "forest-cottage" && scenes.get(id)) || cells.get(id);
}

export function realmSite(input) {
  const { id, painting, world, blocked, overlay } = input;
  if (blocked || !realmPlaces.has(id)) return null;
  if (id !== "forest-cottage" && shorePlace(input)) return scenes.get(id);
  if (overlay || input.upgrade || input.resident) return null;
  if (id === "pond" || !painting) return null;
  if ((!places[id].backdrop || painting !== "./" + places[id].backdrop) && painting !== backdrop(id, world))
    return null;
  return cells.get(id);
}

export const isCompany = (site) => site?.region.streamed || site?.region.pack === "greek-drama";
export function travelEvent(world, actor, from, to) {
  if (!from || from === to) return;
  return world.log.findLast(e =>
    e.turn === world.turn && e.actorId === actor && e.fromLocationId === from && e.locationId === to &&
    (e.verb === "move" || (e.verb === "accompany" && e.accepted) ||
      (e.verb === "expedition" && e.kind === "action" && e.accepted !== false &&
        world.actors[actor]?.place === to && scenes.get(from)?.region.pack === "wilderness" &&
        scenes.get(to)?.region === scenes.get(from).region)));
}

export function crossing(previous, site, move, reduced) {
  if (!previous || reduced || !move) return false;
  const expedition = move.verb === "expedition";
  const local = previous.site.region === site.region && !site.region.streamed &&
    (sceneLink(previous.id, site.id) ?? valleyJourney(previous.id, site.id));
  if (expedition && !local) return false;
  const route = !local && joinSites(previous.site, site, move.actorId === "ada" || move.targetId === "ada");
  if (!local && !route) return false;
  return {
    ...(local || { leg: 0, reverse: false, route, source: previous.local }),
    companion: move.verb === "accompany" ? move.targetId : null,
    from: new Set(previous.actors.map(({ id }) => id)),
  };
}

export function offeredRoute(id, selected, closed, actions) {
  if (!selected.length || selected.some(closed)) return null;
  const action = actions().actions[0];
  const target =
    action?.kind === "move"
      ? action.target
      : action?.kind === "accompany" && action.accepted !== false
        ? action.destination
        : null;
  return target && !closed(target) && passage(id, target) ? target : null;
}

const openGround = kind => ["path", "cliff", "gangway", "stars"].includes(kind);
const cellKey = site => site.region.streamed ? site.id : site.region.id;

export function realmWindow(input, site, walk, previous, target, covered, closed, limit = 4) {
  const { world, traveler } = input;
  const visit = id => {
    const view = { ...input, id, painting: backdrop(id, world, covered), overlay: null, upgrade: null, resident: null };
    const next = realmSite(view);
    return next && { site: next, style: next.region.describe(view, covered, closed) };
  };
  const known = base => visibleExits(world, base.id, traveler).filter(id =>
    !closed(id) && openGround(passage(id, base.id)));
  if (walk?.route && !openGround(walk.route.kind)) return { trip: walk, neighbors: [] };

  const roads = known(site);
  let trip = walk?.route ? { route: walk.route, source: walk.source } : null;
  const entry = previous?.trip?.route;
  if (!walk && entry?.b === site && openGround(entry.kind) && !closed(entry.a.id) &&
      (roads.includes(entry.a.id) || known(entry.a).includes(site.id))) {
    const prior = visit(entry.a.id);
    if (prior?.site === entry.a) trip = { route: entry, source: prior.style };
  }
  const anchors = [[site, roads, [0, 0, 0]]];
  if (trip) anchors.push([trip.route.a, known(trip.route.a), trip.route.shift]);
  const harbor = scenes.get("greek-harbor");
  const coast = anchors.find(([base]) => base.region === harbor.region);
  if (coast && coast[0] !== harbor && !closed(harbor.id))
    anchors.push([harbor, known(harbor), coast[2]]);
  const mounted = new Set(anchors.map(([base]) => cellKey(base)));
  const candidates = [];
  for (const [base, ways, shift] of anchors) {
    for (const id of ways) {
      if (id === site.id || id === trip?.route.a.id) continue;
      const cell = visit(id);
      if (!cell || mounted.has(cellKey(cell.site))) continue;
      const route = joinSites(cell.site, base);
      const offset = route.shift.map((v, i) => v + shift[i]);
      const distance = route.mark("vale", 0, 0).length;
      candidates.push({ ...cell, route, offset, distance });
    }
  }
  candidates.sort((a, b) => a.distance - b.distance || a.site.id.localeCompare(b.site.id));
  const neighbors = [];
  for (const cell of candidates) {
    const key = cellKey(cell.site);
    if (mounted.has(key)) continue;
    neighbors.push(cell);
    mounted.add(key);
  }
  const index = neighbors.findIndex(cell => cell.site.id === target);
  if (index >= limit) neighbors[limit - 1] = neighbors[index];
  return { trip, neighbors: neighbors.slice(0, limit), persistent: true };
}

export function belowWaterline({ trip, neighbors }) {
  const low = (route, height) => openGround(route.kind) &&
    route.paths[0].points.some(p => p[1] + height < .1);
  const path = trip?.route;
  return !!(path && low(path, 0)) || neighbors.some(({ route }) =>
    low(route, path && cellKey(route.b) === cellKey(path.a) ? path.shift[1] : 0));
}
