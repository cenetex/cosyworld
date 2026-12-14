import {
  actorHeight,
  playable,
  groupClose,
  placement,
  progress,
  projectFoot,
} from "./shore-route.mjs";
import { smoothStep as smooth } from "./landscape/surfaces.mjs";
import { roadHeight } from "./shore-escort.mjs";

const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const mix = (a, b, u) => a + (b - a) * u;
const at = (a, b, u) => ({
  x: mix(a.x, b.x, u),
  y: mix(a.y, b.y, u),
  z: mix(a.z, b.z, u),
});
const role = (id) => id === "greek-ismene" || id === "greek-tiresias";

export function companyCast(
  previous,
  actors,
  site,
  traveler,
  crossing,
  reduced,
) {
  const same = previous?.company && previous.site.id === site.id;
  const old = new Map(
    previous?.company ? previous.actors.map((a) => [a.figure, a]) : [],
  );
  const occupied = new Set([0]);
  const cast = actors.map((actor) => {
    const was =
      old.get(actor.figure) ??
      (actor.id === "greek-tiresias"
        ? previous?.actors.find((a) => a.id === "greek-ismene")
        : undefined);
    if (was) old.delete(was.figure);
    const slot = actor.id === traveler ? 0 : same && was?.slot ? was.slot : undefined;
    if (slot != null) occupied.add(slot);
    return {
      ...actor,
      slot,
      arrival: actor.pose !== "sleep" && same && !reduced && !crossing ? (was ? was.arrival : {}) : null,
    };
  });
  for (const actor of cast
    .slice()
    .sort((a, b) => Number(role(b.id)) - Number(role(a.id)))) {
    if (actor.slot != null) continue;
    let slot = 1;
    while (occupied.has(slot)) slot++;
    occupied.add(slot);
    actor.slot = slot;
  }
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
        origin,
        arrival: null,
        exit: crossing ? null : (actor.exit ?? {}),
      });
  }
  return cast;
}

export function meeting(actors, first, second, kind, start, speed = 1) {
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
  const duration =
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
    back: end + { talk: 1750, give: 2250, trade: 3090, fight: Infinity }[kind],
  };
}

export function sitBeside(state, targetId, now) {
  if (state?.id !== "greek-harbor" || state.meeting || targetId === state.traveler) return;
  const present = id => state.actors.find(a => a.id === id && !a.leaving && a.figure.dataset.shoreModel === id);
  const actor = present(state.traveler), resident = present(targetId);
  if (!actor || actor.pose === "sleep" || resident?.rest !== "Sleep") return;
  return {
    kind: "sit", first: actor.id, second: resident.id, turn: state.turn + 1,
    start: now, duration: state.reduced ? 0 : 600,
    back: now + (state.reduced ? 2400 : 4040),
  };
}

function sitNear(a, b, cue, now) {
  // Leave room for the lantern on the post behind the pair.
  const seat = { x: b.x - .93, y: b.y, z: b.z + .24 };
  if (!cue.duration) return { point: seat, sit: 1, restTurn: .28 };
  const back = now >= cue.back;
  const elapsed = now - (back ? cue.back : cue.start);
  const u = Math.max(0, Math.min(1, elapsed / cue.duration));
  const pose = walk(a, seat, u, back);
  pose.sit = smooth(Math.min(now - cue.start - cue.duration, cue.back - now) / 720);
  pose.restTurn = mix(.79, .28, pose.sit);
  return pose;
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
    z: pose.point.z + 0.045,
    weight: lift * (1 - lower),
    hold: giver ? 1 - smooth((elapsed - 1650) / 540) : smooth(elapsed / 480),
  };
}

function trade(pose, cue, elapsed, first, middle, side) {
  if (elapsed < 1210) {
    pose.transfer = {
      giver: true,
      item: first ? cue.itemId : cue.receiveId,
      to: first ? cue.to : cue.fromFigure,
    };
  }
  if (elapsed < -430 || elapsed > 3510) return;
  const pass = direction => ({
    x: middle.x - direction * .096,
    y: middle.y + (direction < 0 ? 1.12 : 1.415),
    z: pose.point.z + direction * .11,
  });
  const chest = { x: pose.point.x - side * .22, y: pose.point.y + 1.24, z: pose.point.z };
  const reach = smooth((elapsed - (first ? 60 : 200)) / 690) *
    (1 - smooth((elapsed - 1450) / 610));
  pose.reach = {
    ...at(chest, pass(side), reach),
    weight: smooth((elapsed + 430) / 400) * (1 - smooth((elapsed - 3090) / 420)),
    receive: {
      ...at(pass(-side), chest, smooth((elapsed - 1660) / 610)),
      weight: smooth((elapsed - (first ? 310 : 180)) / 690) *
        (1 - smooth((elapsed - 2490) / 570)),
    },
    inRight: elapsed >= 1210 && elapsed < 2380,
  };
}

function gather(actors, homes, cue, now, close) {
  const a = homes.get(cue.first),
    b = homes.get(cue.second);
  if (!a || !b || now >= cue.back + cue.duration) return;
  if (cue.kind === "sit")
    return new Map([[cue.first, sitNear(a, b, cue, now)]]);
  const combat = cue.kind === "fight";
  const back = now >= cue.back;
  const u = Math.max(
    0,
    Math.min(1, (now - (back ? cue.back : cue.start)) / cue.duration),
  );
  const middle = at(a, b, 0.5);
  const gift = cue.kind === "give";
  const trading = cue.kind === "trade";
  const gap = trading ? .76 : gift ? .94 : Math.min(Math.abs(a.x - b.x) * .79, combat ? .87 : 1.02);
  const poses = new Map();
  for (const { id } of actors) {
    const home = homes.get(id);
    if (!home) continue;
    const side = home.x < middle.x ? -1 : 1;
    const partner = id === cue.first || id === cue.second;
    const target = { ...home };
    if (partner) {
      target.x = middle.x + (side * gap) / 2;
      target.z = middle.z + (combat ? 0.58 : 0.45) - 0.14 * close;
      target.y = middle.y;
    } else if (Math.abs(home.x - middle.x) < gap / 2 + 0.7) {
      target.x = middle.x + side * (gap / 2 + 0.83);
      target.z -= 0.45;
    }
    const pose = walk(
      back ? home : (cue.from.get(id) ?? home),
      target,
      u,
      back,
    );
    if (partner) {
      pose.restTurn = -side * (combat ? 1.43 : 1.32) - 0.38;
      if (trading) {
        pose.restTurn = -side * 1.45 - .30;
        trade(pose, cue, now - cue.start - cue.duration, id === cue.first, middle, side);
      }
      if (gift && !back)
        offer(pose, cue, now - cue.start - cue.duration, id === cue.first, middle);
      const hit = cue.strike;
      if (hit && u === 1 && !back) {
        const elapsed = (now - hit.start) / hit.scale;
        const { lunge, recoil, hitStop, back: recover } = hit.timing;
        const settle = 1 - smooth((elapsed - recoil - hitStop) / recover);
        const reach =
          id === hit.actor
            ? -0.24 * smooth(elapsed / lunge)
            : 0.09 * smooth((elapsed - recoil) / hitStop);
        pose.point.x += side * reach * settle;
      }
      if (!combat && !back && u === 1) {
        const reply = (now - cue.start - cue.duration) / 1000;
        pose.nod = Math.sin(
          Math.PI * smooth((reply - (id === cue.first ? 0.04 : 0.82)) / 0.7),
        );
      }
    }
    poses.set(id, pose);
  }
  return poses;
}

function sideWalk(actor, home, camera, rect, floor, now) {
  const motion = actor.exit ?? actor.arrival;
  const foot = projectFoot(home, camera, rect.width, rect.height, floor);
  const edge = {
    ...home,
    x: home.x + (rect.width + 0.65 * foot.pixels - foot.left) / foot.pixels,
  };
  if (actor.figure.dataset.shorePending == null) motion.start ??= now;
  const duration = Math.min(2600, 400 + 510 * distance(home, edge));
  const u = Math.min(1, Math.max(0, now - (motion.start ?? now)) / duration);
  const pose = actor.exit ? walk(home, edge, u) : walk(edge, home, u);
  if (u === 1) {
    if (actor.exit) actor.gone = true;
    else actor.arrival = null;
  }
  return pose;
}

export function advanceCompany(state, trip, camera, floor, t, rect, cast, now) {
  const { width, height, left, top } = rect;
  const area = cast.getBoundingClientRect();
  const { site, region, actors } = state;
  const close = groupClose(width, height, floor);
  const homes = new Map();
  const moving = trip && t < 1;
  for (const actor of actors) {
    if (actor.leaving) continue;
    const p = region.mark("vale", site.leg, site.u);
    const row = Math.floor(actor.slot / 4);
    p.x += ((actor.slot % 4) + 0.48 * row) * (1.29 - 0.43 * close);
    p.z -= 0.16 * (actor.slot > 1) + 0.95 * row;
    if (p.z < -9) p.y = roadHeight(p.x);
    homes.set(actor.id, p);
  }
  const gathering =
    !trip && state.meeting
      ? gather(actors, homes, state.meeting, now, close)
      : null;
  if (!gathering) state.meeting = null;
  for (const actor of actors) {
    const { id, figure } = actor;
    const prior = placement.get(figure);
    const home = homes.get(id);
    const traveler = id === state.traveler || id === trip?.companion;
    let pose = gathering?.get(id);
    if (actor.leaving || (trip?.finish && !traveler)) {
      const point = actor.origin ?? prior?.point ?? home;
      pose = actor.exit
        ? sideWalk(actor, point, camera, rect, floor, now)
        : { point };
    } else if (moving && traveler) {
      const u = progress(t, trip.reverse);
      const point = region.mark(id === state.traveler ? "vale" : "keeper", trip.leg, u, close);
      pose = {
        point,
        walking: true,
        turn: point.heading + (trip.reverse ? Math.PI : 0),
        distance: point.length * (trip.reverse ? 1 - u : u),
        stride: smooth(t / 0.115) * smooth((1 - t) / 0.1),
        pivot: smooth(t / 0.088) * smooth((1 - t) / 0.091),
      };
    } else if (gathering?.has(id)) {
      actor.arrival = null;
    } else if (!trip && actor.arrival) {
      pose = sideWalk(actor, home, camera, rect, floor, now);
    }
    const point = pose?.point ?? home;
    const foot = projectFoot(point, camera, width, height, floor);
    const metres = actorHeight(id);
    const walking = !!pose?.walking;
    const stride = playable(id) ? 0.9 : 0.85;
    placement.set(figure, {
      point, home,
      metres,
      presence: 1,
      ray: foot.ray,
      yaw: foot.yaw,
      projection: foot.projection,
      reach: pose?.reach,
      sit: pose?.sit,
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
      time: ((pose?.distance ?? 0) * (28 / 24)) / (stride * 1.26),
      turn: (pose?.turn ?? 0) + foot.yaw,
      nod: pose?.nod ?? 0,
      restTurn: pose?.restTurn ?? (actor.slot === 0 ? 0.79 : -0.97),
      feet: prior?.feet,
    });
    if (walking) figure.dataset.traversing = id;
    else delete figure.dataset.traversing;
    if (pose?.offering) figure.dataset.offering = id;
    else delete figure.dataset.offering;
    if (figure.dataset.grounded !== id) figure.dataset.grounded = id;
    const style = figure.style;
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
