import { projectFoot } from "./shore-route.mjs";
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

export function cardCamera(base, shot, a, b, w, h, floor) {
  if (!shot) return base;
  if (shot.kind === "vista") return [...base.slice(0, 4), .89];
  if (shot.kind === "detail") return [...base.slice(0, 4), .96];
  if (!a) return base;
  const pair = shot.kind === "pair" && b;
  const hands = shot.kind === "hands";
  const side = shot.side;
  const span = pair ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
  const mark = pair ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2,
    y: Math.max(a.y, b.y) } : a;
  const pixels = pair ? Math.min(h * .64, w * .46 / Math.max(.72, span))
    : Math.min(h * (hands ? .46 : shot.kind === "reaction" ? .78 : h < 480 ? .82 : 1.06), w * (hands ? .91 : 1.35));
  const x = pair ? .5 : .5 + side * (hands ? .14 : w < h ? .075 : .125);
  const top = h < 480 && !pair ? 30 : Math.max(62, h * (pair || w < h ? .135 : .094));
  const yaw = base[3] + (pair ? 0 : .08 * side);
  const range = pair ? 3.45 : 2.75;
  const offset = (x - .5) * w / pixels;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const camera = [mark.x - s * range - c * offset, mark.y,
    mark.z + c * range - s * offset, yaw];
  const lens = projectFoot(mark, camera, w, h, floor);
  camera[1] += (top - lens.top) / pixels;
  camera[4] = pixels / lens.pixels;
  return camera;
}

export function cameraMove() {
  let key, from, current, start;
  return (next, target, now, reduced) => {
    if (!current || reduced) from = null;
    else if (key !== next) {
      from = current;
      start = now;
    }
    key = next;
    const u = from ? smoothStep((now - start) / 510) : 1;
    if (u === 1) from = null;
    current = from ? target.map((n, i) => from[i] + (n - from[i]) * u) : target;
    return current;
  };
}
