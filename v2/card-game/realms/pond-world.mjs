import { rgb } from "../shore-terrain.mjs";
import { lookingGlass } from "./looking-glass.mjs";
import { keepsakeModel } from "./keepsakes.mjs";
import { relicModel } from "./relics.mjs";
import { itemModel } from "./pond-items.mjs";
import { stillLife } from "./pond-camera.mjs";

function paintBuffer(stride) {
  let data = new Float32Array(stride * 64), used = 0;
  return {
    reserve() {
      if (used === data.length) {
        const larger = new Float32Array(used * 2);
        larger.set(data);
        data = larger;
      }
      used += stride;
      return used - stride;
    },
    get data() { return data; },
    pack() { return data.subarray(0, used); },
  };
}

export function geometry() {
  const faces = paintBuffer(21),
    trees = [],
    lights = [],
    lamps = [],
    lines = paintBuffer(11),
    palette = new Map();
  let count = 0, moving, stone;
  const color = (k) => {
    if (typeof k !== "string") return k;
    if (!palette.has(k)) palette.set(k, rgb(k));
    return palette.get(k);
  };
  function triangle(a, b, c, k, tag = 0) {
    const tint = color(k);
    let i = faces.reserve();
    const data = faces.data;
    for (const v of [a, b, c]) {
      data[i++] = v[0];
      data[i++] = v[1];
      data[i++] = v[2];
      data[i++] = tint[0];
      data[i++] = tint[1];
      data[i++] = tint[2];
      data[i++] = tag;
    }
  }
  function stroke(points, k, width) {
    const col = color(k);
    const last = points.length - 1;
    const tip = (i) =>
      width *
      (last < 2
        ? 0.82
        : 0.16 + 0.84 * Math.pow(Math.max(0, Math.sin((i * Math.PI) / last)), 0.38));
    let widthAtStart = tip(0);
    for (let i = 0; i < last; i++) {
      const at = lines.reserve();
      const data = lines.data;
      const a = points[i], b = points[i + 1];
      for (let j = 0; j < 3; j++) {
        data[at + j] = a[j];
        data[at + 3 + j] = b[j];
        data[at + 6 + j] = col[j];
      }
      data[at + 9] = widthAtStart;
      widthAtStart = tip(i + 1);
      data[at + 10] = widthAtStart;
    }
    count++;
  }
  function model(
    { triangles, paths, grip },
    [x, y, z] = [0, 0, 0],
    size = 1,
    yaw = 0,
  ) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const point = ([a, b, d]) => [
      x + size * (a * c + d * s),
      y + size * b,
      z + size * (d * c - a * s),
    ];
    for (const [a, b, d, k] of triangles)
      triangle(
        point(a),
        point(b),
        point(d),
        k,
        k === "#ffdc79" || k === "#fff4bf" ? 3 : 6,
      );
    for (const path of paths)
      stroke(path.points.map(point), path.color, path.width);
    return grip && point(grip);
  }
  return {
    beginHull() { moving = [faces.pack().length, lines.pack().length]; },
    triangle,
    stroke,
    model,
    plant(x, y, z, r, h) {
      const vertex = faces.pack().length, stroke = lines.pack().length;
      return () => trees.push({ x, y, z, r, h, vertex, stroke, vertexEnd: faces.pack().length, strokeEnd: lines.pack().length });
    },
    light(x, y, z, power) {
      lights.push(x, y, z, power);
    },
    lamp: (...at) => lamps.push(at),
    stone(build, lights) { stone = { build, lights }; },
    pack: () => ({
      ...(lamps.length ? { lamps } : {}),
      ...(stone && { stone }),
      ...(moving && { moving }),
      ...(trees.length ? { trees } : {}),
      lights: new Float32Array(lights),
      vertices: faces.pack(),
      strokes: lines.pack(),
      count,
    }),
  };
}

export function objectModel(id, variant = "") {
  return relicModel(id) ?? keepsakeModel(id, variant) ?? itemModel(id);
}

export function objectMesh(id, solo = false, variant = "") {
  const g = geometry();
  let grip;
  if (id === "glass") g.model(lookingGlass());
  else {
    const size = { cloth: 0.345, oil: 0.257, lamp: 0.368 }[id];
    const origin = solo ? [0, 0, 0] : stillLife[id];
    grip = g.model(
      objectModel(id, variant),
      origin,
      solo ? 1 : size,
      id === "cloth" ? -0.37 : 0.14,
    );
    if (!solo)
      for (let i = 0; i < 18; i++) {
        const pt = (t) => [
          origin[0] + size * 0.42 * Math.sin(t),
          0.143,
          origin[2] + size * 0.3 * Math.cos(t),
        ];
        g.triangle(
          [origin[0], 0.143, origin[2]],
          pt(i * 0.35),
          pt((i + 1) * 0.35),
          "#18192b",
        );
      }
  }
  return { ...g.pack(), grip };
}
