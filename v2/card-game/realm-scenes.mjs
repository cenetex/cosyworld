import { shrineLights } from "./world/soul-shrine.mjs";
import { cutLink, mapOrigin, realmPaths, realmPlaces, roomCamera, passage, joinSites } from "./realm-routes.mjs";
import { outlook } from "./landscape/hill-towns.mjs";
import { berth } from "./landscape/gangplank.mjs";
import { groupClose, projectFoot } from "./shore-route.mjs";
import { scenes, sceneLink, shorePlace, valleyJourney } from "./shore-scenes.mjs";
import { backdrop } from "./scene.mjs";
import { places, frontierLayout, voidNumber, visibleExits, placeLightSource } from "./rules.mjs";

const rooms = {
  id: "realm",
  streamed: true,
  mark(id) {
    return { x: id === "vale" ? -0.9 : id === "keeper" ? 0.22 : 1.34, y: 0.65, z: 0, heading: 0, length: 0 };
  },
  camera(shot, w, h, floor) {
    return roomCamera(this.mark("vale"), w, h, floor);
  },
  describe({ id, world, painting, night, lamp, oak }, covered = () => true, closed = covered) {
    const voyage = world?.transports?.[id];
    const to = voyage?.phase === "sea" && voyage.destination;
    const souls = shrineLights(world, id);
    return {
      ...(souls?.length ? { souls } : {}),
      seed: world?.run?.seed ?? 143,
      id,
      painting,
      night,
      lit: lamp,
      oak,
      ...(voyage?.phase === "sea" && { atSea: true }),
      ...(to && !covered(to) && !closed(to) && { landfall: to }),
      scenery: world?.elysiumCoordinates?.[id]?.scenery,
      lights: [],
      materials: {},
    };
  },
};
function roofView(y, z, margin) {
  return {
    ...rooms,
    camera(shot, w, h, floor) {
      const lens = rooms.camera(shot, w, h, floor);
      const cap = projectFoot({ x: 0, y, z }, lens, w, h, floor);
      const retreat = Math.max(0, margin * h - cap.top) / (.71 * cap.pixels);
      lens[1] += retreat * 1.51 / lens[2];
      lens[2] += retreat;
      return lens;
    },
  };
}
const hollow = {
  ...rooms,
  seat(slot) {
    const side = slot % 2 ? 1 : -1;
    return { x: side * (.9 + .79 * Math.floor(slot / 2)), z: 0 };
  },
  mark(id) {
    return { ...rooms.mark(id), ...this.seat(id === "vale" ? 0 : 1) };
  },
  camera(shot, w, h, floor) {
    const lens = rooms.camera(shot, w, h, floor);
    lens[1] += .43;
    return lens;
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
function roomView(distance, height, turn, center, drop, zoom = [1, 1]) {
  return {
    ...rooms,
    camera(shot, w, h, floor) {
      const mark = this.mark("vale");
      const base = roomCamera(mark, w, h, floor);
      const focal = projectFoot(mark, base, w, h, floor).pixels * base[2];
      const narrow = Math.min(1, Math.max(0, (4.2 * focal / w - 2.4) / 1.48));
      const yaw = turn * (1 - .72 * narrow);
      const span = Math.min(3, shot.lastSlot ?? 1) * (1.13 - .44 * groupClose(w, h, floor));
      const group = shot.lastSlot >= 2;
      const aim = group ? -.9 + span * .5 : center + (.14 - center) * narrow;
      const fit = group ? (span + .92) * focal / w + span * .5 * Math.abs(Math.sin(yaw)) : 3.36 * focal / w;
      const range = Math.max(distance, fit);
      const rise = drop ? height : Math.max(height, 1.91 - .235 * (range - Math.abs(Math.sin(yaw)) * (.9 + aim)));
      const lens = [aim - range * Math.sin(yaw), mark.y + rise, range * Math.cos(yaw), yaw];
      return drop ? [...lens, zoom[1] + (zoom[0] - zoom[1]) * narrow, drop[1] + (drop[0] - drop[1]) * narrow] : lens;
    },
  };
}

const views = new Map();
function frame(names, distance, height, turn, center = 0, drop, zoom) {
  const view = roomView(distance, height, turn, center, drop, zoom);
  for (const name of names.split(" ")) views.set(name, view);
}
frame("forest-cottage", 2.68, 1.21, .19, -.19);
frame("boardyai-parlour ratiradio-staff-kitchen", 3.11, 1.24, -.13, -.12);
frame("ratiradio-broadcast-booth", 3.47, 1.29, .16, .1);
frame("hill solar-cloud-landing", 4.4, 1.51, -.18, .12);
frame("elysium-void-001 elysium-keystone-ledge", 4.3, 1.47, .14, .15);
frame("elysium-void-002 elysium-void-004 elysium-void-005 elysium-void-008", 3.66, 1.29, -.17, .06);
frame("elysium-void-003 elysium-void-009 elysium-void-013 elysium-observatory", 4.32, 1.51, .12, -.13);
frame("elysium-void-006 elysium-void-019 elysium-gold-spiral", 3.84, 1.35, .15, .12);
frame("elysium-void-007 elysium-void-021", 4.07, 1.38, -.16, -.04);
frame("attic loft glasshouse", 3.42, 1.29, -.11, -.1);
frame("clearing willows-camp willows-thicket", 3.57, 1.27, .18, -.09);
frame("willows-landing willows-bank", 4.13, 1.42, -.14, .16);
frame("ruby-high-cafeteria", 2.62, 1.24, -.14, -.14);
frame("ruby-high-library", 3.85, 1.39, .12, .08);
frame("ruby-high-homeroom ruby-high-greenhouse", 3.47, 1.26, .10, -.06);
frame("hoppycat-halfway-tea-garden hoppycat-prism-foundry hoppycat-meraki-atelier", 3.36, 1.24, -.15, -.09);
frame("hoppycat-settled-light-theatre hoppycat-goldfish-tank hoppycat-signal-jetty", 3.94, 1.39, .1, .13);
frame("solar-sun-gate solar-ledger-arcade solar-bell-court solar-practice-court", 3.71, 1.38, -.13, .12);
frame("theatre pavilion belfry train", 3.57, 1.26, .12, -.05);
function greek(names, ...lens) {
  frame(names.split(" ").map(name => "greek-" + name).join(" "), ...lens);
}
greek("argive-jury", 2.58, 1.22, -.23, -.09);
greek("festival jocasta-rooms", 3.26, 1.25, .11, -.07);
greek("jury-house assembly areopagus", 3.56, 1.36, .14, .09);
greek("delphi", 3.42, 1.28, .21, -.04);
greek("ion-court", 4.46, 1.55, -.18, .14);
greek("wine-press", 3.24, 1.21, .21, -.15);
greek("olive-press acharnae-stall", 3.31, 1.26, -.21, -.1);
greek("thinkery demos-house trachis pherae ajax-household", 3.29, 1.23, -.16, -.1);
greek("academy-workshop academy-gallery academy-porch", 3.34, 1.24, .11, -.12);
greek("academy academy-court academy-walk colonus", 3.73, 1.32, -.16, .12);
greek("argos-palace troy north-gate", 3.54, 1.26, -.22, .15);
greek("mycenae-palace", 2.6, .5, -.12, 0, [.26, .31], [1, .82]);
greek("argos-tomb egypt-tomb ajax-grave", 3.56, 1.27, .07, -.16);
greek("eleusis eleusis-lower-precinct argos-sanctuary heracles-altar", 3.42, 1.28, .08, -.1);
greek("underworld aether-bank", 3.77, 1.36, -.1, .16);
greek("aether aether-asphodel aether-reeds", 3.89, 1.37, .07, -.08);
greek("greek-camp trojan-camp trojan-camp-lane attic-farm argive-farm acharnae", 3.48, 1.27, -.18, -.07);
greek("piraeus aulis pagasae thrace ajax-landing troezen troy-beach", 3.94, 1.4, .16, .12);
greek("civic-avenue city-road-fork athens corinth susa", 3.72, 1.34, .16, .06);
greek("tauris", 4.7, 1.5, .2, .09);
greek("lemnos sicily thetis", 3.65, 1.38, -.12, -.11);
greek("ship scylla", 4.54, 1.63, -.12, -.11);
greek("oeta acropolis fates-terrace divine-heights marathon scythian-crag bird-wilderness", 4.42, 1.58, .13, .11);
greek("road-athens-piraeus road-athens-eleusis road-cithaeron-eleusis road-royal road-scythia argolid-road", 3.93, 1.36, -.15, .11);
greek("road-theban-stair road-assembly-stair road-descent", 3.54, 1.3, .08, -.06);
greek("road-argos-corinth road-argos-mycenae road-potters-lane road-academy-walk road-academy-passage road-barley-track road-market-track road-ditch-path", 3.6, 1.3, -.14, .08);
greek("road-sacred-way road-athens-marathon road-isthmian-grove road-oeta-pass road-troezen-coast road-saronic", 4.23, 1.46, .17, -.1);

const cells = new Map([...realmPlaces].map((id) => {
  if (views.has(id)) return [id, { id, region: views.get(id), leg: 0, u: 0 }];
  if (id === "ruby-high-courtyard") return [id, { id, region: roofView(6.21, -3.29, .163), leg: 0, u: 0 }];
  if (id === "ruby-high-science-lab") return [id, { id, region: roofView(5.04, -1.94, .018), leg: 0, u: 0 }];
  if (id === "greek-polynices-hollow") return [id, { id, region: hollow, leg: 0, u: 0 }];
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
  const loom = id === "greek-jocasta-rooms" && /\/jocasta-rooms-(hanging|shrouded)\.webp$/.test(painting);
  if (overlay || input.upgrade || (input.resident && !loom)) return null;
  if (id === "pond" || !painting) return null;
  if ((!places[id].backdrop || painting !== "./" + places[id].backdrop) &&
      painting !== backdrop(id, world) && painting !== backdrop(id, world, () => true))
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
    departure: previous.site,
    departureSlot: previous.actors.reduce((last, actor) => Math.max(last, actor.slot ?? 0), 0),
    surroundings: previous.terrain,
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
export const overland = route => !!route && (route.link?.form === "path" || (!route.link && route.kind === "path"));
const crossesLand = route => overland(route) || route.link?.form === "cliff";
const cellKey = site => site.region.streamed ? site.id : site.region.id;

const approaches = new Map();
for (const { from, to, kind } of realmPaths.values()) {
  if (!openGround(kind) || kind === "gangway") continue;
  for (const [a, b] of [[from, to], [to, from]]) {
    if (!approaches.has(a)) approaches.set(a, []);
    approaches.get(a).push(b);
  }
}

function neighborhood(input, site, covered, closed, limit) {
  const { world, traveler } = input;
  const visit = id => {
    const view = { ...input, id, painting: backdrop(id, world, covered), overlay: null, upgrade: null, resident: null };
    const next = realmSite(view);
    return next && { site: next, style: next.region.describe(view, covered, closed) };
  };
  const known = base => {
    const ship = world.transports?.[base.id];
    if (ship && berth(base.id, ship.dock))
      return new Set(ship.phase === "sea" || closed(ship.dock) ? [] : [ship.dock]);
    const ways = new Set(visibleExits(world, base.id, traveler).filter(id =>
      (!closed(id) || (base.id === "pond" && input.overlay && id === "greek-ship")) && openGround(passage(id, base.id))));
    for (const id of approaches.get(base.id) ?? [])
      if (!ways.has(id) && !closed(id) && visibleExits(world, id, traveler).includes(base.id))
        ways.add(id);
    return ways;
  };
  const anchors = [[site, known(site), [0, 0, 0]]];
  const harbor = scenes.get("greek-harbor");
  const coast = anchors.find(([base]) => base.region === harbor.region);
  if (coast && coast[0] !== harbor && !closed(harbor.id))
    anchors.push([harbor, known(harbor), coast[2]]);
  const mounted = new Set(anchors.map(([base]) => cellKey(base)));
  const roads = [];
  for (const [base, ways, shift] of anchors) {
    for (const id of ways) {
      if (id === site.id) continue;
      const cell = visit(id);
      if (!cell || mounted.has(cellKey(cell.site))) continue;
      const route = joinSites(cell.site, base);
      const offset = route.shift.map((v, i) => v + shift[i]);
      const distance = route.mark("vale", 0, 0).length;
      roads.push({ ...cell, route, offset, distance });
    }
  }
  const moored = cell => Number(cell.route.link?.form === "gangway");
  if (site.region.streamed && !roads.some(cell => moored(cell) || crossesLand(cell.route)))
    for (const id of approaches.get(site.id) ?? []) {
      const cell = visit(id);
      if (!cell) continue;
      const route = joinSites(cell.site, site);
      if (crossesLand(route)) roads.push({ ...cell, route, offset: route.shift, distance: route.mark("vale", 0, 0).length, unseen: true });
    }
  roads.sort((a, b) => moored(b) - moored(a) || a.distance - b.distance || a.site.id.localeCompare(b.site.id) ||
    a.route.b.id.localeCompare(b.route.b.id));
  const neighbors = [];
  for (const cell of roads) {
    const key = cellKey(cell.site);
    if (cell.unseen || mounted.has(key) || cell.route.link?.cut) continue;
    neighbors.push(cell);
    mounted.add(key);
  }
  if (site.region.streamed) {
    const skyline = [];
    for (const base of neighbors) {
      if (!base.site.region.streamed || covered(base.site.id) || base.route.kind !== "path") continue;
      for (const id of known(base.site)) {
        if (mounted.has(id) || covered(id) || passage(id, base.site.id) !== "path" || cutLink(id, base.site.id)) continue;
        const cell = visit(id);
        if (!cell?.site.region.streamed) continue;
        const route = joinSites(cell.site, base.site);
        const offset = route.shift.map((v, i) => v + base.offset[i]);
        const distance = Math.hypot(offset[0], offset[2]);
        if (offset[2] <= -6 && Math.abs(offset[1]) < 4 && distance <= 22)
          skyline.push({ ...cell, route, offset, distance });
      }
    }
    skyline.sort((a, b) => a.distance - b.distance || a.site.id.localeCompare(b.site.id));
    for (const cell of skyline) {
      if (mounted.has(cell.site.id)) continue;
      mounted.add(cell.site.id);
      roads.push(cell);
      neighbors.push(cell);
    }
  }
  const doorways = [];
  if (!site.region.streamed && world?.actors?.[traveler]) {
    for (const id of placeLightSource.openDoorways(world, site.id, traveler, closed)) {
      const room = routeSite(id);
      if (room) doorways.push({ site: room, offset: joinSites(room, site).shift });
    }
  }
  const views = outlook(site, world?.actors?.[traveler]?.visited, covered, closed, routeSite);
  return { trip: null, views, neighbors: neighbors.slice(0, limit), roads, doorways };
}

const roadKey = route => [route.a.id, route.b.id].sort().join("/");
const mountedAt = (site, plan) => new Set([cellKey(site), ...plan.neighbors.map(n => cellKey(n.site))]);

// A moored ship borrows its harbour's surroundings; its own lie elsewhere.
const adrift = { roads: [], neighbors: [], doorways: [], views: [] };

export function realmWindow(input, site, walk, covered, closed, limit = 4) {
  const route = walk?.route;
  const moored = route?.link?.form === "gangway" && berth(route.a.id, route.b.id);
  const arrival = moored?.ship === site.id ? adrift : neighborhood(input, site, covered, closed, limit);
  const from = route?.a ?? walk?.departure;
  if (!from) return arrival;
  const departure = moored?.ship === from.id ? adrift : walk.surroundings ?? neighborhood(input, from, covered, closed, limit);
  const before = mountedAt(from, departure), after = mountedAt(site, arrival);
  const trip = route ? {
    route, source: walk.source, leg: walk.leg, reverse: walk.reverse,
    leaving: after.has(cellKey(from)) ? 0 : 1,
    entering: before.has(cellKey(site)) ? 0 : 2,
  } : null;
  if (route?.continuous) trip.leaving = trip.entering = 0;
  const merged = new Map();
  const mounted = new Set([cellKey(from), cellKey(site)]);
  const neighbors = [];
  const active = route && roadKey(route);
  function include(cell, phase, shift) {
    const key = roadKey(cell.route);
    if (key === active || (cell.unseen ? moored : closed(cell.site.id))) return;
    const shared = merged.get(key);
    if (shared) {
      shared.phase = 0;
      shared.unseen &&= cell.unseen;
      return;
    }
    const offset = shift ? cell.offset.map((v, i) => v + shift[i]) : cell.offset;
    const next = { ...cell, phase: route?.continuous ? 0 : phase, offset };
    merged.set(key, next);
    const id = cellKey(cell.site);
    if (cell.unseen || mounted.has(id) || !(before.has(id) || after.has(id))) return;
    next.scenery = route?.continuous ? 0 : !before.has(id) ? 2 : !after.has(id) ? 1 : 0;
    neighbors.push(next);
    mounted.add(id);
  }
  for (const cell of arrival.roads) include(cell, 2);
  for (const cell of departure.roads) include(cell, 1, route?.shift);
  const doorways = [...arrival.doorways];
  for (const cell of departure.doorways ?? []) {
    if (cell.site.id === site.id || closed(cell.site.id) || doorways.some(c => c.site.id === cell.site.id)) continue;
    doorways.push({ ...cell, offset: cell.offset.map((v, i) => v + (route?.shift[i] ?? 0)) });
  }
  const views = new Map(arrival.views.map(v => [v.id,v]));
  if (route?.link?.cut) {
    const by = mapOrigin(site).map((n, i) => n - mapOrigin(from)[i] + route.shift[i]);
    for (const v of departure.views ?? []) if (!closed(v.id) && !covered(v.id))
      views.set("left " + v.id, { ...v, x: v.x + by[0], y: v.y + by[1], z: v.z + by[2], back: route.shift[2] });
    return { trip, views: [...views.values()], neighbors, roads: [...merged.values()], doorways };
  }
  for (const v of departure.views ?? [])
    if (!closed(v.id) && !covered(v.id) && !views.has(v.id)) views.set(v.id,v);
  return { trip, views: [...views.values()], neighbors, roads: [...merged.values()], doorways };
}

export function belowWaterline({ trip, roads }) {
  const low = (route, height) => openGround(route.kind) &&
    route.paths[0].points.some(p => p[1] + height < .1);
  return !!(trip && low(trip.route, 0)) || roads.some(({ route, offset }) =>
    low(route, offset[1] - route.shift[1]));
}
