import { buildTerrain, rgb } from "../shore-terrain.mjs";
import { buildShore } from "../shore-forest.mjs";
import { bankHeight } from "../landscape/surfaces.mjs";
import { samples } from "../landscape/relief.mjs";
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

const lights = [
  [-4.85, 1.89, 4.46, 0.87],
  [-6.67, 1.44, 2.84, 0.87],
  [-5.69, 2.25, -5, 0.77],
  [-7.23, 2.81, -3.41, 0.96],
  [-2.69, 2.84, -3.88, 0.83],
];
export function landscape(
  seed = 143,
  station = true,
  display = false,
  back = station,
) {
  const g = geometry(),
    random = samples(seed, "reflected-shore")("bank-ink");
  const forest = buildTerrain(buildShore, {
    seed,
    station,
    back,
    lights: station ? lights : [],
  });
  function reeds(x, y, z, r, i) {
    for (let j = 0; j < 19; j++) {
      const n = 23 * i + j,
        bend = (random(n, 1) - 0.5) * r * 0.66;
      const a = x + (random(n, 2) - 0.5) * r * 1.3,
        b = z + random(n, 3) * 0.19;
      const h = (0.12 + 0.85 * random(n, 4)) * r;
      const blade = (t) => [
        a + bend * t * t,
        y + h * (t - 0.14 * t * t),
        b + 0.045 * t,
      ];
      const base = blade(0),
        tip = blade(1),
        middle = blade(0.55);
      const side = [middle[0] + 0.017 * r, middle[1], middle[2]];
      const tone = j % 4 ? "#5b5a5a" : "#bd8e61";
      g.triangle(base, middle, side, tone, 5);
      g.triangle(tip, middle, side, tone, 5);
      if (j % 3 === 0)
        g.stroke(
          [base, blade(0.45), blade(0.73), tip],
          j % 2 ? "#c28f63" : "#25223b",
          1.4,
        );
      if (j % 6 === 1) g.stroke([blade(0.85), tip, blade(1.12)], "#c78951", 4);
    }
  }
  let dial;
  for (const { material, vertices: v } of forest) {
    for (let i = 0; i < v.length; i += 54) {
      const effect = v[i + 8];
      if (effect === 5 || effect === 6) continue;
      const p = (j) => [v[i + 9 * j], v[i + 9 * j + 1], v[i + 9 * j + 2]];
      const a = p(0),
        b = p(1),
        c = p(2),
        d = p(5);
      if (effect === 4) {
        dial = c;
        g.triangle(a, b, c, "#edb578", 4);
        continue;
      }
      if (material === "reeds") {
        reeds((a[0] + b[0]) * 0.5, d[1], d[2], Math.abs(a[1] - d[1]), i / 54);
        continue;
      }
      const pine = effect === 7;
      const wood = material === "station";
      const surface =
        !wood &&
        !pine &&
        material === "pond" &&
        a[2] > 3.8 &&
        a[1] > 0.08 &&
        v[i + 4] > 0.7;
      const hue = !material
        ? [v[i + 5], v[i + 6], v[i + 7]]
        : pine
          ? [0.101, 0.198, 0.253]
          : wood
            ? [0.287, 0.19, 0.205]
            : material === "yard"
              ? [0.204, 0.204, 0.289]
              : surface
                ? [0.245, 0.218, 0.239]
                : [0.169, 0.185, 0.25];
      const tag = surface ? 1 : pine ? 2 : !material && v[i + 5] > 1 ? 4 : 0;
      function push(j, k, l) {
        const pigment = material
          ? hue.map(
              (t) => t * (v[i + j * 9 + 5] * 0.6 + v[i + k * 9 + 5] * 0.4),
            )
          : hue;
        g.triangle(p(j), p(k), p(l), pigment, tag);
      }
      push(0, 1, 2);
      push(3, 4, 5);
      if (pine && a[2] > -14) {
        for (let j = 0; j < 4; j++) {
          const t = (j + 0.5) / 4;
          const step = (u, v) => u.map((x, k) => x + (v[k] - x) * t);
          const base = step(a, b),
            edge = step(d, c);
          const reach = 0.1 + 0.27 * random(i + j, 35);
          const tip = edge.map((x, k) => x + (x - base[k]) * reach);
          const mid = edge.map((x, k) => (x + base[k]) * 0.5);
          const shade = j % 2 ? "#233a45" : "#284950";
          g.triangle(
            mid,
            edge,
            tip.map((x, k) => x + (k === 0 ? 0.14 : 0)),
            shade,
            2,
          );
          g.stroke([mid, edge, tip], j % 2 ? "#192c40" : "#446574", 1.43);
        }
      }
      if (wood && a[2] > -4.5 && i % 108 === 0)
        g.stroke([d, a, b], "#191930", 1.24);
      if (
        !wood &&
        !pine &&
        a[2] > 4 &&
        Math.abs(c[1] - d[1]) > 0.004 &&
        i % 162 === 0
      )
        g.stroke([a, b, c], "#262335", 1.25);
    }
  }
  for (let i = 0; i < 126; i++) {
    const z = 3.94 + random(i, 19) * 3.7,
      x = -1.94 - random(i, 21) * 1.52;
    reeds(
      x,
      bankHeight(z) - 0.012,
      z,
      0.1 + random(i, 23) ** 2 * 0.41,
      i + 3000,
    );
  }
  if (station) {
    function board(x, y, w, h, z, tone) {
      const a = [x, y, z],
        b = [x + w, y, z],
        c = [x + w, y + h, z],
        d = [x, y + h, z];
      g.triangle(a, b, c, tone);
      g.triangle(a, d, c, tone);
      const dy = dial ? Math.abs(y - dial[1]) : Infinity;
      if (dy < 0.37 && x < dial[0] && x + w > dial[0]) {
        const r = Math.sqrt(0.37 ** 2 - dy ** 2);
        g.stroke([a, [dial[0] - r, y, z]], "#191b32", 1.45);
        g.stroke([[dial[0] + r, y, z], b, c], "#191b32", 1.45);
      } else g.stroke([a, b, c], "#191b32", 1.45);
    }
    for (let i = 0; i < 19; i++)
      board(
        -8.1,
        0.607 + i * 0.15,
        5.89,
        0.15,
        -4.02,
        i % 3 ? "#4e323b" : "#412e3a",
      );
    for (let i = 0; i < 5; i++)
      board(-6.25 + i * 0.934, 0.61, 0.08, 2.83, -3.97, "#352737");
    for (const y of [1.125, 2.42, 3.28])
      board(-6.33, y, 3.98, 0.077, -3.85, "#6a4540");
    if (dial) {
      const [x, y, z] = dial;
      const pin = [x, y, z + 0.024];
      g.stroke(
        [[x - 0.147, y + 0.113, pin[2]], pin, [x + 0.265, y, pin[2]]],
        "#381e38",
        3.5,
      );
    }
    for (let i = 0; i < 15; i++) {
      const x = -6.17 + i * 0.247,
        z = -3.94;
      for (let j = 0; j < 3; j++) {
        const y = 1.2 + j * 0.42;
        const a = [x, y, z],
          b = [x + 0.215, y, z],
          c = [x + 0.215, y + 0.38, z],
          d = [x, y + 0.38, z];
        const tone = random(i, j) > 0.31 ? "#efab60" : "#7d514b";
        g.triangle(a, b, c, tone, 4);
        g.triangle(a, d, c, tone, 4);
        g.stroke([d, a, b], "#2d2035", 1.16);
      }
    }
    for (let i = 0; i < 39; i++) {
      const z = 0.145 - i * 0.124;
      g.stroke(
        [
          [-5.48, 4.72, z],
          [-3.55, 4.044, z],
          [-1.77, 3.44, z],
        ],
        i % 3 ? "#313145" : "#806359",
        1.8,
      );
    }
  }
  for (let i = 0; i < 485; i++) {
    const x = random(i, 2) * 12.2 - 2.7,
      z = random(i, 3) * 16.4 - 9.15;
    const l = 0.05 + random(i, 4) ** 4 * 0.5;
    g.stroke(
      [
        [x, 0.014, z],
        [x + l, 0.014, z + 0.007],
        [x + l * 1.7, 0.014, z + 0.003],
      ],
      i % 7 ? "#697e99" : "#f4b979",
      0.66 + random(i, 7) * 1.1,
    );
  }
  if (display) {
    const base = [
      [-0.175, 0.142, 6.77],
      [0.85, 0.142, 6.77],
      [0.87, 0.142, 7.265],
      [-0.175, 0.142, 7.265],
    ];
    g.triangle(base[0], base[1], base[2], "#655056");
    g.triangle(base[0], base[2], base[3], "#655056");
    for (let i = 0; i < 4; i++) {
      const a = base[i],
        b = base[(i + 1) % 4],
        c = [a[0], 0, a[2]],
        d = [b[0], 0, b[2]];
      g.triangle(a, c, b, "#382c3e");
      g.triangle(c, d, b, "#382c3e");
      g.stroke([a, b], "#c28c69", 1.4);
    }
    for (let i = 0; i < 22; i++) {
      const x = random(i, 8) * 0.81 - 0.13,
        z = 6.78 + random(i, 9) * 0.46;
      g.stroke(
        [
          [x, 0.1423, z],
          [x + 0.075, 0.1423, z + 0.005],
          [x + 0.167, 0.1423, z],
        ],
        "#392836",
        1.1,
      );
    }
  }
  return g.pack();
}
