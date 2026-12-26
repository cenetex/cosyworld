import { deckPoint } from "./realms/ocean.mjs";
import {
  actorHeight,
  playable,
  sceneRig,
  groupClose,
  placement,
  projectFoot,
} from "./shore-route.mjs";
import { smoothStep as smooth } from "./landscape/surfaces.mjs";
import { roadHeight } from "./shore-escort.mjs";
import { combatRange, strikeStep } from "./shore-combat.mjs";
import { beastBody } from "./beast-combat.mjs";
import { sculpted } from "./render/figure-views.mjs";
import { mix } from "./math.mjs";
import { stepAround } from "./walk-around.mjs";
import { isWithdrawn, isHeldAtPlace, beastLairOf } from "./rules.mjs";

const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const at = (a, b, u) => ({
  x: mix(a.x, b.x, u),
  y: mix(a.y, b.y, u),
  z: mix(a.z, b.z, u),
});
const role = (id) => id === "greek-ismene" || id === "greek-tiresias";
const stanceOf = (s, id) => {
  const place = s?.mythic && s.actors[id]?.place;
  if (!place) return null;
  if (isWithdrawn(s, id)) return "away";
  if (beastLairOf(s, id) === place) return "beast";
  return isHeldAtPlace(s, place, id) ? "out" : null;
};
function stanceTurn(actor, home, intruder, direction) {
  if (actor.stance === "away") return direction + Math.sign(direction) * 2.36;
  if (actor.stance === "out") return Math.PI;
  return actor.stance === "beast" && intruder && intruder !== home
    ? Math.atan2(intruder.x - home.x, intruder.z - home.z) : undefined;
}

function closeRanks(cast, site, world, walking) {
  for (const { challenger, defender, location } of world?.standoffs ?? []) {
    if (location !== site.id) continue;
    const pair = [challenger, defender].map(id => cast.find(a => a.id === id)).sort((a, b) => a?.slot - b?.slot);
    if (!pair.every(Boolean)) continue;
    const [near, far] = pair, next = near.slot % 4 === 3 ? near.slot - 1 : near.slot + 1;
    if (far.slot === next) continue;
    const other = cast.find(a => a.slot === next);
    if (other) other.slot = far.slot;
    far.slot = next;
    for (const actor of [far, other]) {
      const from = walking && placement.get(actor?.figure)?.point;
      if (from && !actor.arrival) actor.arrival = { from: { ...from } };
    }
  }
}

export function companyCast(
  previous,
  actors,
  site,
  traveler,
  crossing,
  reduced,
  world = null,
) {
  let fresh = 0;
  const same = previous?.company && previous.site.id === site.id;
  const old = new Map(
    previous?.company || crossing ? previous.actors.map((a) => [a.figure, a]) : [],
  );
  const occupied = new Set([0]);
  const cast = actors.map((actor) => {
    const was =
      old.get(actor.figure) ??
      previous?.actors.find((a) => a.id ===
        Object.entries(world?.became ?? {}).find(([, to]) => to === actor.id)?.[0]);
    if (was) old.delete(was.figure);
    const neighbor = previous?.residents?.find(a => a.id === actor.id && a.remote.site.id === site.id);
    const remembered = same && was?.slot ? was.slot : neighbor?.slot;
    const slot = actor.id === traveler ? 0 : occupied.has(remembered) ? undefined : remembered;
    if (slot != null) occupied.add(slot);
    return {
      ...actor,
      slot,
      stance: stanceOf(world, actor.id),
      arrival: actor.pose !== "sleep" && same && !reduced && !crossing ? (was ? was.arrival : { delay: 180 * fresh++ }) : null,
    };
  });
  const priority = site.id === "greek-harbor" ? id => id === "greek-shipmaster" : role;
  for (const actor of cast
    .slice()
    .sort((a, b) => Number(priority(b.id)) - Number(priority(a.id)))) {
    if (actor.slot != null) continue;
    let slot = 1;
    while (occupied.has(slot)) slot++;
    occupied.add(slot);
    actor.slot = slot;
  }
  closeRanks(cast, site, world, same && !reduced && !crossing && !previous.fought);
  for (const actor of old.values()) {
    if (reduced) break;
    const { figure } = actor;
    if (!figure.hasAttribute("data-shore-leaving") || !placement.has(figure))
      continue;
    const origin = actor.origin ?? placement.get(figure).point;
    if (crossing || same)
      cast.push({
        ...actor,
        leaving: true,
        origin: {...origin},
        localOrigin: actor.localOrigin ?? origin,
        arrival: null,
        exit: crossing ? null : (actor.exit ?? {}),
      });
  }
  return cast;
}

const bearsShield = actor => !!(actor?.combatProps ?? actor?.props)?.some(p => p.slot === "shield");
export const bodyOf = id => beastBody(id, sculpted(id));
export const fightRange = (actors, beat) => combatRange(beat, bearsShield(actors.find(a => a.id === beat.targetId)),
  bodyOf(beat.actorId), bodyOf(beat.targetId));

function foeSide(beat, points, actors) {
  if (beat.kind !== "intercept") return;
  const foe = actors.find(a => !a.leaving && a.id !== beat.actorId && a.id !== beat.targetId &&
    Object.hasOwn(beat.resolve ?? {}, a.id));
  const point = foe && (placement.get(foe.figure)?.home ?? placement.get(foe.figure)?.point);
  if (point) return Math.sign(point.x - (points[0].x + points[1].x) / 2) || 1;
}

export function meeting(actors, first, second, kind, start, speed = 1, beat = null) {
  const pair = [first, second].map((id) =>
    actors.find((a) => a.id === id && !a.leaving),
  );
  if (
    !first ||
    first === second ||
    pair.some((a) => !a?.figure.dataset.shoreModel || a.pose === "sleep")
  )
    return;
  const points = pair.map((a) => placement.get(a.figure)?.point);
  if (points.some((p) => !p)) return;
  const duration = kind === "talk" ? 760 :
    handover(kind) ? Math.max(700, Math.min(2600, 400 + 510 * (distance(...points) - 0.9))) :
    Math.max(760, Math.min(1650, 540 + 255 * distance(...points))) / speed;
  const from = new Map(
    actors.map((a) => [a.id, placement.get(a.figure)?.point]),
  );
  const end = start + duration;
  return {
    first,
    second,
    from,
    start,
    duration,
    kind,
    ...(beat ? { gap: fightRange(actors, beat), weapon: beat.weapon, guarded: beat.outcome === "guarded",
      toward: foeSide(beat, points, actors) } : {}),
    back: end + { talk: Infinity, give: 2250, trade: 3090, fight: Infinity }[kind],
  };
}

export function holdsConversation(performance) {
  return !performance?.silent && ["approach", "speaking", "hold"].includes(performance?.phase);
}

export function releaseMeeting(cue, now, holdMs = 900) {
  if (!cue || cue.kind !== "talk") return cue;
  if (!Number.isFinite(cue.back)) cue.back = Math.max(now, cue.start + cue.duration) + holdMs;
  return cue;
}

function walk(from, to, u, returning = false) {
  const weight = smooth(u / 0.19) * smooth((1 - u) / 0.19);
  const t = returning ? 1 - smooth(u) : smooth(u);
  const length = distance(from, to);
  const turn = Math.atan2(to.x - from.x, to.z - from.z);
  return {
    point: at(from, to, t),
    turn,
    walking: length > 0.04 && u < 1,
    stride: weight * Math.min(1, length * 1.75),
    pivot: weight,
    distance: length * t,
  };
}

const handover = kind => kind === "give" || kind === "trade";

function offer(pose, cue, elapsed, giver, middle) {
  pose.offering = giver && elapsed < 1910;
  if (elapsed < 1150)
    pose.transfer = { giver, item: cue.itemId, to: cue.to };
  if (elapsed <= 0 || elapsed >= 2250) return;
  const lift = smooth((elapsed - (giver ? 50 : 370)) / 580);
  const lower = smooth((elapsed - (giver ? 1350 : 1560)) / 560);
  pose.reach = {
    x: middle.x,
    y: middle.y + 1.21,
    z: middle.z + 0.045,
    weight: lift * (1 - lower),
    hold: giver ? 1 - smooth((elapsed - 1650) / 540) : smooth(elapsed / 480),
  };
}

function trade(pose, cue, elapsed, first, middle, [fx, fz]) {
  if (elapsed < 1210) {
    pose.transfer = {
      giver: true,
      item: first ? cue.itemId : cue.receiveId,
      to: first ? cue.to : cue.fromFigure,
    };
  }
  if (elapsed < -430 || elapsed > 3510) return;
  const pass = own => {
    const to = own ? 1 : -1;
    return {
      x: middle.x + to * (fx * .096 + fz * .11),
      y: middle.y + (own === first ? 1.12 : 1.415),
      z: middle.z + to * (fz * .096 - fx * .11),
    };
  };
  const chest = { x: pose.point.x + fx * .22, y: pose.point.y + 1.24, z: pose.point.z + fz * .22 };
  const reach = smooth((elapsed - (first ? 60 : 200)) / 690) *
    (1 - smooth((elapsed - 1450) / 610));
  pose.reach = {
    ...at(chest, pass(true), reach),
    weight: smooth((elapsed + 430) / 400) * (1 - smooth((elapsed - 3090) / 420)),
    receive: {
      ...at(pass(false), chest, smooth((elapsed - 1660) / 610)),
      weight: smooth((elapsed - (first ? 310 : 180)) / 690) *
        (1 - smooth((elapsed - 2490) / 570)),
    },
    inRight: elapsed >= 1210 && elapsed < 2380,
  };
}

export function fightMarks(homes, cue) {
  const a = homes.get(cue.first), b = homes.get(cue.second);
  if (!a || !b) return;
  const middle = at(a, b, .5), gap = cue.gap ?? 1.06, marks = new Map();
  const tree = [a, b].find(p => p.open);
  if (tree) {
    for (const [id, home] of homes) marks.set(id, { ...home });
    const id = tree === a ? cue.second : cue.first;
    const x = tree.x + tree.open[0] * gap, z = tree.z + tree.open[1] * gap;
    return marks.set(id, { ...homes.get(id), x, y: cue.ground?.(x, z) ?? tree.y, z });
  }
  const lane = middle.z;
  const clear = { [-1]: gap / 2 + 1.35, 1: gap / 2 + 1.35 };
  const sideOf = (id, home) => home.x < middle.x || (home.x === middle.x && id === cue.first) ? -1 : 1;
  for (const id of [cue.first, cue.second])
    marks.set(id, { ...homes.get(id), x: middle.x + sideOf(id, homes.get(id)) * gap / 2, y: middle.y, z: lane });
  const others = [...homes].filter(([id]) => !marks.has(id))
    .sort(([, p], [, q]) => Math.abs(p.x - middle.x) - Math.abs(q.x - middle.x));
  for (const [id, home] of others) {
    const side = sideOf(id, home), out = Math.max(Math.abs(home.x - middle.x), clear[side]);
    clear[side] = out + .75;
    marks.set(id, { ...home, x: middle.x + side * out, z: Math.min(home.z, lane - 1.05) });
  }
  if (cue.ground) for (const mark of marks.values()) mark.y = cue.ground(mark.x, mark.z);
  return marks;
}

const approaches = [0, .35, .7, 1.05, 1.4];

function besideOf(from, host, gap, others) {
  if (Math.abs(distance(from, host) - gap) < .13) return from;
  const side = Math.sign(from.x - host.x) || -1;
  const spots = approaches.map(turn => ({ ...host,
    x: host.x + side * Math.cos(turn) * gap, z: host.z + Math.sin(turn) * gap }));
  const room = spot => Math.min(Infinity, ...others.map(p => distance(spot, p)));
  return spots.find(spot => room(spot) >= .8) ?? spots.reduce((a, b) => room(b) > room(a) + .05 ? b : a);
}

function exchange(actors, homes, cue, now) {
  const a = homes.get(cue.first), b = homes.get(cue.second);
  const giving = cue.kind === "give", back = now >= cue.back;
  const others = actors.filter(({ id, leaving }) => !leaving && id !== cue.first && id !== cue.second && homes.has(id))
    .map(({ id }) => homes.get(id));
  const target = besideOf(a, b, giving ? .94 : .76, others);
  const u = Math.max(0, Math.min(1, (now - (back ? cue.back : cue.start)) / cue.duration));
  const from = back ? target : cue.from.get(cue.first) ?? a, to = back ? a : target;
  const key = [back, from.x, from.z, to.x, to.z].join();
  if (cue.path?.key !== key) cue.path = { key, course: stepAround(from, to, others) };
  const pose = walk(from, to, u);
  if (cue.path.course && u < 1) {
    const { x, y, z, heading, gone } = cue.path.course.mark("vale", 0, smooth(u));
    Object.assign(pose, { point: { ...pose.point, x, y, z }, turn: heading, distance: gone });
  }
  const middle = at(target, b, .5), gap = distance(target, b) || 1, elapsed = now - cue.start - cue.duration;
  const poses = new Map(actors.filter(({ id }) => homes.has(id)).map(({ id }) => [id, { point: homes.get(id) }]));
  poses.set(cue.first, pose);
  for (const id of [cue.first, cue.second]) {
    const first = id === cue.first, part = poses.get(id), turned = first ? 1 : -1;
    const toward = [turned * (b.x - target.x) / gap, turned * (b.z - target.z) / gap];
    part.restTurn = Math.atan2(...toward) * .84 - .38;
    if (giving && !back) offer(part, cue, elapsed, first, middle);
    if (!giving) trade(part, cue, elapsed, first, middle, toward);
  }
  return poses;
}

function gather(actors, homes, cue, now) {
  const a = homes.get(cue.first),
    b = homes.get(cue.second);
  if (!a || !b || now >= cue.back + cue.duration) return;
  if (cue.kind === "talk") return new Map(actors.filter(({ id }) => homes.has(id)).map(({ id }) => {
    const home = homes.get(id), side = Math.sign(home.x - (a.x + b.x) / 2) || (id === cue.first ? -1 : 1);
    const partner = id === cue.first || id === cue.second;
    return [id, { point: home, ...(partner && { restTurn: -side * 1.18 - .34 }) }];
  }));
  if (handover(cue.kind)) return exchange(actors, homes, cue, now);
  const back = now >= cue.back;
  const u = cue.duration ? Math.max(
    0,
    Math.min(1, (now - (back ? cue.back : cue.start)) / cue.duration),
  ) : 1;
  const middle = at(a, b, 0.5);
  const marks = fightMarks(homes, cue);
  const poses = new Map();
  for (const { id } of actors) {
    const home = homes.get(id);
    if (!home) continue;
    const side = home.x < middle.x || (home.x === middle.x && id === cue.first) ? -1 : 1;
    const target = marks.get(id);
    if (id !== cue.first && id !== cue.second) {
      poses.set(id, { point: target, restTurn: -side * 1.1 - .2 });
      continue;
    }
    const open = a.open ?? b.open, axis = open ? home.open ? [0, 0] : open : [side, 0];
    const start = cue.from.get(id) ?? home, length = distance(start, target);
    const pose = walk(back ? home : cue.regroup ? target : start, target, u, back);
    pose.pivot *= Math.min(1, 2 * length);
    if (axis[0] * (target.x - start.x) + axis[1] * (target.z - start.z) > 0) {
      pose.turn += Math.PI;
      pose.distance = length - pose.distance;
    }
    pose.restTurn = home.open ? Math.atan2(...open) : open ? Math.atan2(-open[0], -open[1])
      : (cue.toward ?? -side) * Math.PI / 2;
    const hit = cue.strike;
    if (hit && u === 1 && !back) {
      const elapsed = (now - hit.start) / hit.scale;
      const { lunge, recoil, hitStop, back: recover } = hit.timing;
      const linger = id === hit.actor || cue.guarded ? 0 : 120;
      const settle = 1 - smooth((elapsed - recoil - hitStop - linger) / recover);
      const step = strikeStep(cue.weapon);
      const reach = id === hit.actor
        ? -step * smooth(elapsed / lunge)
        : (cue.guarded ? .035 : .16) * smooth((elapsed - recoil) / hitStop);
      pose.point.x += axis[0] * reach * settle;
      pose.point.z += axis[1] * reach * settle;
    }
    poses.set(id, pose);
  }
  return poses;
}

function sideWalk(actor, home, camera, rect, floor, now, homes, actors) {
  const motion = actor.exit ?? actor.arrival;
  const foot = projectFoot(home, camera, rect.width, rect.height, floor);
  const edge = motion.from ?? {
    ...home,
    x: home.x + (rect.width + 0.65 * foot.pixels - foot.left) / foot.pixels,
  };
  if (actor.figure.dataset.shorePending == null) motion.start ??= now + (motion.delay ?? 0);
  const duration = Math.min(2600, 400 + 510 * distance(home, edge));
  const u = Math.min(1, Math.max(0, now - (motion.start ?? now)) / duration);
  const pose = actor.exit ? walk(home, edge, u) : walk(edge, home, u);
  const span = [rect.width, rect.height].join();
  if (motion.span !== span) {
    const [a, b] = actor.exit ? [home, edge] : [edge, home];
    const others = actors.filter(o => o !== actor && !o.leaving && homes.has(o.id));
    const partner = motion.from && others.find(o => o.arrival?.from && distance(o.arrival.from, home) < .3);
    const stand = others.filter(o => o !== partner).map(o => homes.get(o.id));
    motion.course = stepAround(a, b, stand, partner && (q => at(partner.arrival.from, homes.get(partner.id), q)));
    motion.span = span;
  }
  if (motion.course && u < 1) {
    const { x, y, z, heading, gone } = motion.course.mark("vale", 0, smooth(u));
    Object.assign(pose, { point: { ...pose.point, x, y, z }, turn: heading, distance: gone });
  }
  if (u === 1) {
    if (actor.exit) actor.gone = true;
    else actor.arrival = null;
  }
  return pose;
}

export const sceneryFigure = id => ({
  dataset: { shoreModel: id }, style: { setProperty() {} }, classList: { contains: () => false },
  hasAttribute: () => false, matches: () => false, getAttribute: () => null, closest: () => null, querySelector: () => null,
});

export function companyHome(site, actor, close) {
  if (actor.home) return { ...actor.home };
  const { region } = site;
  if (!region.streamed && region.pack !== "greek-drama") {
    const lane = ["vale", "moth", "keeper"].includes(actor.id) ? actor.id : actor.id === "boardyai" ? "keeper" : actor.slot ? "keeper" : "vale";
    return region.mark(lane, site.leg, site.u, close);
  }
  const p = region.mark("vale", site.leg, site.u);
  const row = Math.floor(actor.slot / 4);
  p.x += ((actor.slot % 4) + 0.48 * row) * (1.29 - 0.43 * close);
  p.z -= 0.16 * (actor.slot > 1) + 0.95 * row;
  if (site.id === "greek-harbor") {
    if (actor.slot === 1) p.x += .23 * close;
    if (actor.slot === 4) {
      p.x -= .64 - .49 * close;
      p.z -= .48;
    }
  }
  if (region.seat) {
    Object.assign(p, region.seat(actor.slot));
  } else if (region.streamed) {
    const space = 1.13 - .44 * close;
    p.x = -.9 + (actor.slot % 4 + row * .48) * space;
    p.z = row ? -.72 * row : actor.slot === 1 ? .31 : 0;
  } else if (site.id === "behind-station" && actor.id === "boardyai") {
    Object.assign(p, region.mark("keeper", site.leg, site.u, close));
  } else if (p.z < -9 && region.pack === "greek-drama") p.y = roadHeight(p.x);
  return p;
}

export function residentCast(previous, state, input, scenes, closed) {
  const { site, terrain, traveler, actors } = state;
  const cells = new Map();
  function include(base, offset, phase) {
    const region = base.region;
    if (region.streamed) {
      cells.set(base.id, { site: base, offset, phase });
      return;
    }
    const center = region.mark("vale", base.leg, base.u);
    for (const other of scenes.values()) {
      if (region !== other.region || other.id === "forest-cottage") continue;
      if (distance(center, region.mark("vale", other.leg, other.u)) >= 24 &&
        !region.paths.some(path =>
          (path.from === base.id && path.to === other.id) ||
          (path.to === base.id && path.from === other.id))) continue;
      cells.set(other.id, { site: other, offset, phase: cells.has(other.id) ? 0 : phase });
    }
  }
  const trip = terrain.trip;
  const local = !trip && state.departure;
  include(site, [0, 0, 0], local ? 2 : trip?.entering);
  if (local) include(local, [0, 0, 0], 1);
  if (trip) include(trip.route.a, trip.route.shift, trip.leaving);
  for (const cell of terrain.neighbors) include(cell.site, cell.offset, cell.scenery);
  for (const cell of terrain.doorways ?? []) include(cell.site, cell.offset, 0);
  cells.delete(site.id);
  const active = new Set(actors.map(a => a.id));
  const remote = [];
  const seats = { residents: previous?.residents, actors: [] };
  for (const cell of cells.values()) {
    if (closed(cell.site.id)) continue;
    const region = cell.site.region;
    const company = region.streamed || region.pack === "greek-drama";
    const visiting = input.residents(cell.site.id).filter(a =>
      !active.has(a.id) && sceneRig(a.id, company));
    if (!visiting.length) continue;
    for (const actor of companyCast(seats, visiting, cell.site, traveler, null, true, input.world)) {
      const prior = previous?.residents?.find(a => a.id === actor.id);
      const figure = prior?.figure ?? input.residentFigure();
      const from = prior?.remote.site;
      const origin = local && from?.region === region && !region.streamed
        ? from.id !== cell.site.id ? placement.get(figure)?.point : prior.origin
        : null;
      figure.dataset.facing = actor.facing;
      remote.push({ ...actor, figure, origin, remote: cell, lamp: !!actor.lamp, lit: !!actor.lit });
      active.add(actor.id);
    }
  }
  return remote;
}

export function companionEnds(state, trip, close) {
  const actor = state.company && state.actors.find(a => a.id === trip.companion && !a.leaving);
  if (!actor) return null;
  const from = trip.origins?.get(actor.id), [x, y, z] = trip.route?.shift ?? [0, 0, 0];
  return { from: from && { x: from.x + x, y: from.y + y, z: from.z + z }, to: companyHome(state.site, actor, close) };
}

export function bystanders(state, trip, close) {
  const walking = id => id === state.traveler || id === trip.companion || (!state.company && trip.from.has(id));
  const near = state.actors.filter(actor => !walking(actor.id)).map(actor => actor.leaving
    ? actor.origin ?? placement.get(actor.figure)?.point : companyHome(state.site, actor, close));
  const far = state.residents.filter(actor => !walking(actor.id)).map(actor => {
    const { x, z } = companyHome(actor.remote.site, actor, close), [dx, , dz] = actor.remote.offset;
    return { x: x + dx, z: z + dz };
  });
  return [...near, ...far].filter(Boolean);
}

export function advanceResidents(state, camera, floor, t, rect) {
  const { width, height } = rect;
  const close = groupClose(width, height, floor);
  for (const actor of state.residents) {
    const { id, figure, remote: { site, offset: [x,y,z], phase } } = actor;
    const home = companyHome(site, actor, close);
    const mark = { x: home.x + x, y: home.y + y, z: home.z + z };
    const motion = actor.origin && t < 1 ? walk(actor.origin, mark, t) : null;
    const point = deckPoint(state.deck?.id === site.id ? state.deck : null, motion?.point ?? mark);
    const foot = projectFoot(point, camera, width, height, floor);
    const near = foot.depth <= 0.45;
    const presence = near ? 0 : phase === 1 ? 1 - smooth((t - .55) / .4) :
      phase === 2 ? smooth((t - .05) / .4) : 1;
    placement.set(figure, {
      point, home: point, metres: actorHeight(id), presence,
      ray: foot.ray, yaw: foot.yaw, projection: foot.projection,
      offscreen: near || foot.left < -2 * foot.pixels || foot.left > width + 2 * foot.pixels,
      walking: !!motion?.walking, stride: motion?.stride ?? 0, pivot: motion?.pivot ?? 0,
      turn: (motion?.turn ?? 0) + foot.yaw, time: (motion?.distance ?? 0) / .97,
      restTurn: -.97, feet: placement.get(figure)?.feet,
    });
  }
}

export function advanceCompany(state, trip, camera, floor, t, rect, cast, now) {
  const { width, height, left, top } = rect;
  const area = cast.getBoundingClientRect();
  const { site, region, actors } = state;
  const close = groupClose(width, height, floor);
  const homes = new Map();
  const step = trip?.step?.done === false && trip.step;
  for (const actor of actors) {
    if (actor.leaving) continue;
    const p = companyHome(site, actor, close);
    homes.set(actor.id, p);
  }
  const resting = site.id === "greek-harbor" && !trip && !state.frame &&
    actors.some(a => !a.leaving && a.slot === 1 && a.rest === "Sleep");
  const gathering =
    !trip && state.meeting
      ? gather(actors, homes, state.meeting, now)
      : null;
  if (!gathering) state.meeting = null;
  const fighting = state.meeting?.kind === "fight";
  // Two people fill the shot, so anyone standing past its edge fades rather than leaving a stray arm.
  const framed = state.talk?.shot ?? state.frame;
  const shot = !trip && !fighting && framed?.subject && framed.partner ? framed : null;
  const pair = !trip && !gathering && state.frame?.kind === "pair" && state.frame.subject && state.frame.partner
    ? [state.frame.subject, state.frame.partner] : null;
  for (const actor of actors) {
    const { id, figure } = actor;
    const prior = placement.get(figure);
    const home = homes.get(id);
    const traveler = id === state.traveler || id === trip?.companion;
    let pose = gathering?.get(id);
    const facing = pair?.indexOf(id) ?? -1;
    if (facing >= 0 && home && homes.get(pair[1 - facing]) && !actor.leaving) {
      const side = home.x < homes.get(pair[1 - facing]).x ? -1 : 1;
      pose = { point: home, restTurn: -side * 1.18 - 0.34 };
    }
    const parting = actor.leaving && !(step && id === state.traveler);
    if (parting || (trip?.finish && !traveler)) {
      const point = actor.origin ?? prior?.point ?? home;
      pose = actor.exit
        ? sideWalk(actor, point, camera, rect, floor, now, homes, actors)
        : { point };
    } else if (step && traveler) {
      const { u, q = step.s, gait } = step;
      const point = (trip.course ?? trip.route ?? region).mark(id === state.traveler ? "vale" : "keeper", trip.leg, u, close);
      if (trip.route && !trip.course && id !== state.traveler) {
        const gap = Math.min(.09, .28 / point.length);
        if (u < gap || 1 - u < gap) {
          const start = u < gap;
          const end = start ? trip.origins?.get(id) : home;
          if (end) {
            const [x,y,z] = trip.route.shift;
            const anchor = start ? { x: end.x + x, y: end.y + y, z: end.z + z } : end;
            Object.assign(point, at(anchor, point, smooth((start ? u : 1 - u) / gap)));
          }
        }
      }
      const steps = trip.plan?.steps?.[id === state.traveler ? "vale" : "keeper"]?.at?.(q);
      if (steps) point.y = mix(point.y, steps.y, steps.weight);
      pose = {
        point,
        walking: true,
        turn: point.heading + (trip.reverse ? Math.PI : 0),
        distance: point.gone == null ? point.length * q : trip.reverse ? point.whole - point.gone : point.gone,
        steps,
        stride: gait,
        pivot: gait,
      };
    } else if (gathering) {
      actor.arrival = null;
    } else if (!trip && actor.arrival) {
      pose = sideWalk(actor, home, camera, rect, floor, now, homes, actors);
    }
    let point = pose?.point ?? home;
    if (trip?.route && parting && actor.origin) {
      const [x,y,z] = trip.route.shift;
      point.x = actor.localOrigin.x + x;
      point.y = actor.localOrigin.y + y;
      point.z = actor.localOrigin.z + z;
    }
    if (state.deck) {
      const { offset: [x,,z], id: ship } = state.deck;
      const aboard = step && traveler && trip.route?.link?.plank
        ? Math.abs((point.x-x)/5.12)**2.8 + ((point.z-z)/1.87)**2 <= 1
        : (actor.leaving ? trip?.route?.a.id : site.id) === ship;
      if (aboard) point = deckPoint(state.deck, point);
    }
    const foot = projectFoot(point, camera, width, height, floor);
    const metres = actorHeight(id);
    const walking = !!pose?.walking;
    const stride = playable(id) ? 0.9 : 0.85;
    const watching = resting && !gathering && !walking &&
      (actor.slot === 0 || actor.slot === 2);
    const direction = actor.slot === 0 ? .79 : -.97;
    const transition = state.terrain?.trip;
    const offscreen = foot.depth <= 0.45;
    const beyond = shot && id !== shot.subject && id !== shot.partner
      ? Math.max(-foot.left, foot.left - width) / foot.pixels / Math.max(1, metres / 1.7) : -Infinity;
    const presence = offscreen ? 0 : shot ? 1 - smooth((beyond + .08) / .08) : !trip?.route || traveler ? 1 : actor.leaving
      ? transition?.leaving ? 1 - smooth((t - .55) / .4) : 1
      : transition?.entering ? smooth((t - .05) / .4) : 1;
    placement.set(figure, {
      point, home,
      climb: point.climb,
      steps: pose?.steps,
      metres,
      shielded: bearsShield(actor),
      offscreen,
      presence,
      ray: foot.ray,
      yaw: foot.yaw,
      projection: foot.projection,
      reach: pose?.reach,
      trading: state.meeting?.kind === "trade" &&
        (id === state.meeting.first || id === state.meeting.second),
      transfer: pose?.transfer,
      screen: pose?.transfer && {
        x: foot.left, y: foot.top, height: foot.pixels * metres / 0.815,
      },
      walking,
      stride: pose?.stride ?? 0,
      pivot: pose?.pivot ?? 0,
      distance: pose?.distance,
      time: (28 / 24) * (pose?.steps ? pose.steps.phase / 2 + .27 : (pose?.distance ?? 0) / (stride * 1.26)),
      turn: (pose?.turn ?? 0) + foot.yaw,
      nod: pose?.nod ?? (watching ? 1.95 : 0),
      keyLight: resting && actor.slot !== 1 ? (actor.slot < 3 ? -.45 : -.85) : 0,
      restTurn: (fighting && pose?.restTurn != null ? pose.restTurn + foot.yaw : pose?.restTurn) ?? stanceTurn(actor, home, homes.get(state.traveler), direction) ??
        direction * (watching ? 1.24 : 1),
      feet: prior?.feet,
    });
    if (walking) figure.dataset.traversing = id;
    else delete figure.dataset.traversing;
    if (pose?.offering) figure.dataset.offering = id;
    else delete figure.dataset.offering;
    if (figure.dataset.grounded !== id) figure.dataset.grounded = id;
    const style = figure.style;
    style.setProperty("--foot-presence", presence < 1 ? presence.toFixed(3) : "");
    style.setProperty(
      "--foot-x",
      (foot.left + left - area.left - area.width / 2).toFixed(2) + "px",
    );
    style.setProperty(
      "--foot-y",
      (foot.top + top - area.top).toFixed(2) + "px",
    );
    style.setProperty(
      "--foot-scale",
      ((Math.max(0, foot.pixels) * metres) / (height * 0.52 * 0.815)).toFixed(
        5,
      ),
    );
    style.setProperty("--foot-depth", String(Math.round(100 * foot.ray[2])));
  }
}
