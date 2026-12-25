import { clamp } from "./math.mjs";
import { projectFoot } from "./shore-route.mjs";
import { hides } from "./walk-shots.mjs";
import { smoothStep } from "./landscape/surfaces.mjs";

export function cardShot(world, viewer, id, holder, play) {
  const here = world.actors[viewer].place;
  const local = key => world.actors[key]?.place === here;
  if (!id) return null;
  if (play && local(id) && id !== viewer)
    return { kind: "pair", subject: id, partner: viewer };
  if (local(id)) return { kind: play ? "reaction" : "face", subject: id };
  if (local(holder)) return { kind: "hands", subject: holder, item: id };
  if (holder === here) return { kind: "detail", item: id };
  return { kind: "vista" };
}

export function selectionShot(world, viewer, ids, holderOf = () => null, play = false) {
  const keys = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(Boolean))];
  if (!keys.length) return null;
  const here = world.actors[viewer]?.place;
  const local = key => Boolean(key && world.actors[key]?.place === here);
  const first = keys.at(-2), second = keys.at(-1);
  if (!first || (!local(first) && !local(second)))
    return cardShot(world, viewer, second, holderOf(second), play);
  const pair = (subject, partner) => ({ kind: "pair", subject, partner, preview: !play, tight: Boolean(play) });
  if (local(first) && local(second))
    return second === viewer ? pair(first, second) : pair(second, first);
  const [person, item] = local(first) ? [first, second] : [second, first];
  const holder = holderOf(item);
  if (holder === person || holder === here) return { kind: "hands", subject: person, item };
  if (local(holder)) return { ...pair(person, holder), item, bias: .14 };
  if (person === viewer) return { kind: "vista" };
  return play ? pair(person, viewer) : { kind: "face", subject: person };
}

const portraitLens = 1.16;
const stageRange = 3.1;

export function twoShot(base, a, b, w, h, floor, bias = 0, tight = false) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const axis = Math.atan2(dz, dx) - base[3];
  const angle = Math.atan(Math.tan(axis));
  const yaw = base[3] + angle - Math.max(-.66, Math.min(.66, angle * .58));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const span = dx * c + dz * s;
  const depth = dx * s - dz * c;
  const t = .5 - clamp(bias, -.25, .25);
  const range = Math.max(stageRange, Math.abs(depth) * 2.5) * portraitLens * (tight ? .95 : 1);
  const shift = span * depth / (4 * range);
  const mid = { x: a.x * (1 - t) + b.x * t, z: a.z * (1 - t) + b.z * t, y: Math.max(a.y, b.y) };
  const camera = [mid.x - s * range - c * shift, mid.y, mid.z + c * range - s * shift, yaw];
  const lens = projectFoot(mid, camera, w, h, floor);
  const top = h < 480 ? 32 : Math.max(64, h * .119);
  const pixels = Math.min(h * .7, w * (w < h ? .495 : .45) / Math.max(.68, Math.abs(span)),
    (h * .54 - top) / (.36 + Math.abs(a.y - b.y)));
  const headroom = (top - lens.top) / pixels;
  camera[1] = Math.max(mid.y - 1.03, a.y + headroom * (1 - t * depth / range),
    b.y + headroom * (1 + (1 - t) * depth / range));
  camera[4] = pixels / lens.pixels;
  return camera;
}

export function cardCamera(base, shot, a, b, w, h, floor) {
  if (!shot) return base;
  if (shot.kind === "vista") return [...base.slice(0, 4), .89];
  if (shot.kind === "detail") {
    const [x, y, z, yaw] = base;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const mark = a ?? { x: x + s * stageRange, y, z: z - c * stageRange };
    const camera = [x, y, z, yaw, .96];
    const before = projectFoot(mark, camera, w, h, floor);
    const depth = 1 / before.ray[2];
    if (!Number.isFinite(depth) || depth <= 0) return camera;
    const detailLens = 1.08;
    const retreat = depth * (detailLens - 1);
    camera[0] -= retreat * s;
    camera[2] += retreat * c;
    camera[4] *= detailLens;
    camera[1] += (before.top - projectFoot(mark, camera, w, h, floor).top) / before.pixels;
    return camera;
  }
  if (!a) return base;
  if (shot.kind === "line") {
    const head = projectFoot(a, base, w, h, floor);
    if (head.pixels <= 0) return base;
    const drift = .115 * (head.left - .5 * w) / head.pixels;
    return [base[0] + Math.cos(base[3]) * drift, base[1] + .029,
      base[2] + Math.sin(base[3]) * drift, base[3], 1.058];
  }
  if (shot.kind === "pair")
    return b ? twoShot(base, a, b, w, h, floor, shot.bias ?? 0, Boolean(shot.tight)) : base;
  if (shot.kind === "reaction" && b) {
    const frame = twoShot(base, a, b, w, h, floor, .14, true);
    const listener = projectFoot(b, frame, w, h, floor);
    if (listener.left < .17 * w || listener.left > .83 * w)
      return twoShot(base, a, b, w, h, floor, .06, true);
    return frame;
  }
  const hands = shot.kind === "hands";
  const pip = shot.subject === "moth";
  const side = shot.side ?? (shot.left ? -1 : 1);
  const scale = hands ? .45 : shot.kind === "reaction" ? .73 : pip ? .81 : 1.24;
  const pixels = Math.min(h * (h < 480 ? scale * .65 : scale), w * (hands ? .87 : pip ? 1.22 : 1.46));
  const top = h < 480 ? 30 : Math.max(65, h * (w < h ? .135 : pip ? .082 : .088));
  const yaw = base[3] + (hands ? .1 : shot.swing ?? .165) * side;
  const range = hands ? 3.15 : 2.48 * (shot.kind === "face" ? portraitLens : 1);
  const offset = side * (w < h ? .04 : .084) * w / pixels;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const camera = [a.x - s * range - c * offset, a.y, a.z + c * range - s * offset, yaw];
  const lens = projectFoot(a, camera, w, h, floor);
  camera[1] += (top - lens.top) / pixels;
  camera[4] = pixels / lens.pixels;
  return camera;
}

export function faceCamera(base, shot, a, b, w, h, floor, others) {
  const side = shot.side ?? 1;
  const first = cardCamera(base, shot, a, b, w, h, floor);
  if (shot.kind !== "face" || !a) return first;
  const open = camera => !others.some(p => hides(p, camera, a));
  if (open(first)) return first;
  for (const swing of [.165, .5]) for (const way of [side, -side]) {
    const camera = cardCamera(base, { ...shot, side: way, swing }, a, b, w, h, floor);
    if (open(camera)) return camera;
  }
  return first;
}

export const closeUpPush = (elapsed, seconds = 4.5) => 1 + .04 * (1 - (1 - clamp(elapsed / seconds, 0, 1)) ** 2);

export function cameraMove(duration = 510) {
  let key, from, current, start;
  const pad = (camera, n) => camera.length < n
    ? Array.from({ length: n }, (_, i) => camera[i] ?? +(i === 4)) : camera;
  const move = (next, target, now, reduced) => {
    if (!current || reduced) from = null;
    else if (key !== next) {
      from = current;
      start = now;
    }
    key = next;
    const u = from ? smoothStep((now - start) / duration) : 1;
    if (u === 1) from = null;
    if (!from) return (current = target);
    const size = Math.max(from.length, target.length);
    const a = pad(from, size), b = pad(target, size);
    current = b.map((n, i) => a[i] + (n - a[i]) * u);
    if (size >= 5) {
      const turn = b[3] - a[3];
      current[3] = a[3] + Math.atan2(Math.sin(turn), Math.cos(turn)) * u;
      current[4] = a[4] * (b[4] / a[4]) ** u;
    }
    return current;
  };
  move.shift = (offset) => {
    current &&= current.map((n, i) => n + (offset[i] ?? 0));
  };
  return move;
}
