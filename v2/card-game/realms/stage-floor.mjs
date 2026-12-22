import { bankHeight } from "../landscape/surfaces.mjs";
import { project, unprojectFloor, mark } from "./pond-camera.mjs";
import { geometry, objectModel } from "./pond-world.mjs";

export function floorMarks(stage, elements) {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  const cast = stage.querySelector("#cast");
  const avoid = [], lanes = [];
  const bankLamp = elements.some(el => el.dataset.item === "lamp") &&
    stage.querySelector(":scope > [data-ink-pond]");
  if (elements.length && cast) {
    const rect = cast.getBoundingClientRect();
    const left = rect.left - stage.getBoundingClientRect().left;
    for (const el of cast.querySelectorAll(".portrait:not([data-removing])")) {
      const mark = Number.parseFloat(el.style.getPropertyValue("--stage-x"));
      const at = (rect.width * mark) / 100;
      const x = el.style.left.endsWith("px") ? parseFloat(el.style.left) : at;
      const shown = el.getAttribute("aria-hidden") !== "true";
      if (w > 700 ? Number.isFinite(at) : shown && Number.isFinite(x))
        avoid.push((left + (w > 700 ? at : x)) / w);
      if (bankLamp && shown && Number.isFinite(x)) lanes.push((left + x) / w);
    }
  }
  return elements
    .filter((el) => el.offsetWidth > 0)
    .map((el) => ({
      id: el.dataset.item, detail: el.dataset.cardDetail !== undefined,
      avoid,
      lanes: bankLamp && el.dataset.item === "lamp" ? lanes : undefined,
      variant: el.dataset.variant,
      lit: el.dataset.lit === "true",
      x: el.offsetLeft / w,
      lift: Number(getComputedStyle(el).getPropertyValue("--lift")),
      span: el.offsetWidth / h,
    }));
}

function anchor(point, camera, aspect, place) {
  const pond = place === "pond";
  const scale = pond
    ? aspect
    : Math.min(aspect, ((place === "train" ? 6.38 : 8.22) * camera[4]) / Math.hypot(camera[0], camera[2]));
  const p = unprojectFloor(point, camera, scale, pond ? mark[1] : 0.65);
  if (pond) p[1] = bankHeight(p[2]);
  else if (place === "train" && Math.abs(p[0]) > 1.36) {
    p[2] += (Math.abs(p[0]) - 1.8) * 1.34;
    p[0] = Math.sign(p[0]) * 1.91;
  }
  return p;
}

function pose(model, at, size, yaw, tilt) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const r = Math.cos(tilt),
    t = Math.sin(tilt);
  let base = Infinity;
  for (const [a, b, d] of model.triangles) {
    for (const v of [a, b, d]) base = Math.min(base, r * v[1] + t * v[2]);
  }
  return ([x, y, z]) => {
    const d = z * r - y * t;
    return [
      at[0] + size * (x * c + d * s),
      at[1] + size * (y * r + z * t - base),
      at[2] + size * (d * c - x * s),
    ];
  };
}

const actorRoom = aspect => Math.min(0.16, 0.18 * aspect) / aspect;

function besideActors(point, camera, aspect, avoid, height, centers) {
  const [u, v] = project(point, camera, aspect);
  const room = actorRoom(aspect);
  const actor = avoid.find(x => Math.abs(u - x) < room);
  if (actor === undefined) return point;
  const side = u < actor ? -1 : 1;
  for (const next of [actor + side * room, actor - side * room]) {
    const free = !centers.some(([, other]) => {
      const [a, b] = project(other, camera, aspect);
      return Math.hypot((next - a) * aspect, v - b) < height * 0.68;
    });
    if (free && next > 0.08 && next < 0.92) return unprojectFloor([next, v], camera, aspect, point[1]) ?? point;
  }
  return point;
}

function openBank(x, lanes, aspect) {
  const narrow = aspect < 1;
  const room = Math.min(0.14 / aspect, 0.126);
  if (!lanes?.some(at => Math.abs(at - x) < room)) return null;
  const positions = lanes.slice().sort((a, b) => a - b);
  const gaps = [];
  for (let i = 1; i < positions.length; i++) {
    const a = positions[i - 1], b = positions[i];
    if (b - a >= 2 * room) gaps.push(a + (b - a) * (narrow ? 0.4 : 0.5));
  }
  const nearest = gaps.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
  if (nearest == null || Math.abs(nearest - x) > 0.26) return null;
  return [nearest, narrow ? 0.68 : 0.735];
}

export function floorMesh(marks, target, aspect, place, support) {
  const mesh = geometry(),
    contacts = [],
    centers = [];
  let wick = null;
  for (const { id, variant, x, lift, span, lit, avoid, lanes, detail, anchorPoint, shape } of marks) {
    const model = shape ?? objectModel(id, variant);
    if (!model) continue;
    const height = Math.min(0.123, aspect * 0.166, span * 1.24) * (detail ? 1.38 : 1);
    const center = Math.max((height * 0.68) / aspect, Math.min(1 - (height * 0.68) / aspect, x));
    const bank = place === "pond" && id === "lamp" && openBank(center, lanes, aspect);
    const desired = anchorPoint ?? anchor(
      bank || [center, (place === "pond" ? 0.818 : 0.763) - lift * 0.009],
      target,
      aspect,
      place,
    );
    const at = support ? support(desired, target, aspect, height, bank ? [] : avoid, centers)
      : anchorPoint && aspect < 1 ? besideActors(desired, target, aspect, avoid, height, centers) : desired;
    const size = height / project(at, target, aspect)[2];
    const facing = Math.atan2(target[0] - at[0], target[2] - at[2]);
    const paper = /map|pass|card|sketch|notebook|writ|routes|tag|weaving/.test(id);
    const disk = /shield|seal|token|wayfinder|ring-|gorgon/.test(id);
    const angle = (x < 0.5 ? 1 : -1) * (paper ? 0.25 : 0.17);
    const point = pose(model, at, size, facing + angle, paper ? 0.61 : disk ? 0.42 : 0);
    const foot = [at[0], at[1], at[2], size];
    for (const [a, b, d, k] of model.triangles) {
      const flame = id === "lamp" && (k === "#ffdc79" || k === "#fff4bf");
      mesh.triangle(point(a), point(b), point(d), flame && !lit ? "#825031" : k, flame && lit ? 3 : 7);
    }
    for (const path of model.paths)
      mesh.stroke(path.points.map(point), path.color, Math.min(1.65, path.width * 0.67));
    if (model.wick && lit) wick = point(model.wick);
    contacts.push(...foot);
    centers.push([id, at]);
  }
  return { ...mesh.pack(), contacts: new Float32Array(contacts), centers, wick };
}

export function floorSupport(vertices, place) {
  const pond = place === "pond";
  const rise = place === "train" ? 0.8 : 0.24;
  const ground = pond ? mark[1] : 0.65;
  const faces = [];
  for (let i = 0; i < vertices.length; i += 21) {
    const x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    if (
      Math.max(y, vertices[i + 8], vertices[i + 15]) <= ground + 0.001 ||
      Math.min(y, vertices[i + 8], vertices[i + 15]) > ground + 3 ||
      Math.max(z, vertices[i + 9], vertices[i + 16]) < (pond ? mark[2] : 0) - 1.6
    )
      continue;
    faces.push(
      x,
      y,
      z,
      vertices[i + 7] - x,
      vertices[i + 8] - y,
      vertices[i + 9] - z,
      vertices[i + 14] - x,
      vertices[i + 15] - y,
      vertices[i + 16] - z,
    );
  }
  const data = new Float32Array(faces);
  function firstHit([x, y, z], dx, dy, dz, groundTest = false) {
    let nearest = 1;
    for (let i = 0; i < data.length; i += 9) {
      const a = data[i + 3],
        b = data[i + 4],
        c = data[i + 5];
      const d = data[i + 6],
        e = data[i + 7],
        f = data[i + 8];
      if (groundTest && Math.abs(c * d - a * f) < Math.hypot(b * f - c * e, a * e - b * d)) continue;
      const px = dy * f - dz * e,
        py = dz * d - dx * f,
        pz = dx * e - dy * d;
      const det = a * px + b * py + c * pz;
      if (Math.abs(det) < 1e-8) continue;
      const s = x - data[i],
        t = y - data[i + 1],
        r = z - data[i + 2];
      const u = (s * px + t * py + r * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = t * c - r * b,
        qy = r * a - s * c,
        qz = s * b - t * a;
      const v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || v + u > 1) continue;
      const hit = (d * qx + e * qy + f * qz) / det;
      if (hit >= 0 && hit < nearest) nearest = hit;
    }
    return nearest;
  }

  return ([x, y, z], camera, aspect, height, avoid = [], centers = []) => {
    let best,
      score = -Infinity;
    for (const [across, forward] of [
      [0, 0],
      [0, 0.36],
      [-0.3, 0],
      [0.3, 0],
      [0, 0.78],
      [-0.56, 0.32],
      [0.56, 0.32],
      [0, 1.13],
      [-0.91, 0],
      [0.91, 0],
    ]) {
      const groundY = pond ? bankHeight(z + forward) : y;
      const p = [x + across, groundY + rise, z + forward];
      p[1] -= firstHit(p, 0, -rise, 0, true) * rise;
      best ??= p;
      const [u, v, scale] = project(p, camera, aspect);
      const inset = (0.48 * height) / aspect;
      if (u < inset || u > 1 - inset || v > (pond ? 0.845 : 0.83)) continue;
      const size = height / scale;
      let clear = 0;
      for (const [side, h] of [
        [0, 0.12],
        [0, 0.4],
        [-0.16, 0.21],
        [0.16, 0.21],
      ]) {
        if (
          firstHit(
            camera,
            p[0] + side * size - camera[0],
            p[1] + h * size - camera[1],
            p[2] - camera[2],
          ) === 1
        )
          clear++;
      }
      if (avoid.some((x) => Math.abs(u - x) < actorRoom(aspect))) clear -= 3;
      if (
        centers.some(([, point]) => {
          const [a, b] = project(point, camera, aspect);
          return Math.hypot((u - a) * aspect, v - b) < height * 0.68;
        })
      )
        clear -= 3;
      if (clear === 4) return p;
      if (clear > score) {
        score = clear;
        best = p;
      }
    }
    return best;
  };
}
