import { effects, theban } from "./shore-materials.mjs";
import { shoreFocals } from "./realms/stage-meta.mjs";
const white = [1, 1, 1];
const batchFloats = 54 * 32768;

export function rgb(hex) {
  if (!/^#[0-9a-f]{6}$/iu.test(hex)) throw Error("Invalid scene color " + hex);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

const add = (a, b) => a.map((n, i) => n + b[i]);
const delta = (a, b) => a.map((n, i) => n - b[i]);
const scale = (a, s) => a.map((n) => n * s);
const cross = ([a, b, c], [x, y, z]) => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const unit = (a) => scale(a, 1 / Math.hypot(...a));
export const corners = [
  [-1, 1, 1],
  [1, 1, 1],
  [1, -1, 1],
  [-1, -1, 1],
  [-1, 1, -1],
  [1, 1, -1],
  [1, -1, -1],
  [-1, -1, -1],
];
export const faces = [
  [0, 1, 2, 3],
  [5, 4, 7, 6],
  [4, 0, 3, 7],
  [1, 5, 6, 2],
  [4, 5, 1, 0],
  [3, 2, 6, 7],
];
export const shades = [1, 0.83, 0.91, 0.74, 1.08, 0.58];
const triangles = [0, 1, 2, 0, 2, 3];
const masonry = new Set([theban.marble, theban.masonry, theban.lime, theban.pillar].map((m) => m.effect));
const lerp = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

const span = (a, b) => Math.hypot(...delta(b, a));
const dapple = ([x, , z]) => {
  const n = 0.5 + 0.25 * (Math.sin(0.62 * x + 0.37 * z) + Math.sin(0.81 * z - 0.29 * x + 1.7));
  const t = Math.min(1, Math.max(0, (n - 0.27) / 0.16));
  return lerp([0.86, 0.89, 1.02], [1.1, 1.05, 0.96], t * t * (3 - 2 * t));
};

const tones = new Float64Array(12);
function formLight([a, b, c, d], sided) {
  const ux = d[0] - b[0], uy = d[1] - b[1], uz = d[2] - b[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (!length) return false;
  if (Math.abs(ny) > 0.6 * length) {
    if (sided) for (let i = 0; i < 12; i += 3) tones.set([1.02, 1.01, 0.97], i);
    return sided;
  }
  const key = Math.min(1, Math.max(0, 0.5 + (0.45 * Math.abs(nz) - 0.51 * nx) / length));
  const r = sided ? 0.82 + 0.27 * key : 1, g = sided ? 0.86 + 0.18 * key : 1,
    blue = sided ? 1.02 - 0.07 * key : 1;
  const low = Math.min(a[1], b[1], c[1], d[1]);
  const height = Math.max(a[1], b[1], c[1], d[1]) - low;
  const deep = Math.min(1, Math.max(0, height - 0.3) / 1.2);
  for (let i = 0; i < 4; i++) {
    const t = height ? ((i < 2 ? (i ? b : a) : i === 2 ? c : d)[1] - low) / height : 0;
    tones[3 * i] = r * (1 + deep * (-0.26 + 0.31 * t));
    tones[3 * i + 1] = g * (1 + deep * (-0.24 + 0.27 * t));
    tones[3 * i + 2] = blue * (1 + deep * (-0.11 + 0.1 * t));
  }
  return true;
}

const pooled = new Float64Array(12);
const dayTones = [[1, 1, 1], [1.15, 1.04, 0.91]], nightTones = [[0.66, 0.7, 0.92], [2.2, 1.5, 0.8]];
function poolLight(points, pools, night) {
  const [dark, lit] = night ? nightTones : dayTones, far = night ? 6 : 4;
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = points[i];
    let near = 0;
    for (let p = 0; p < pools.length; p += 4) {
      const dx = x - pools[p];
      if (dx > far || dx < -far) continue;
      const dz = z - pools[p + 2], dy = night ? (y - pools[p + 1]) * 0.35 : 0;
      const square = dx * dx + dy * dy + dz * dz;
      if (square >= far * far) continue;
      const reach = 1 - Math.min(1, Math.max(0, Math.sqrt(square) - 1) / (far - 1));
      near = Math.max(near, reach * pools[p + 3]);
    }
    const t = near * near * (3 - 2 * near);
    for (let c = 0; c < 3; c++) pooled[3 * i + c] = dark[c] + (lit[c] - dark[c]) * t;
  }
}

export function buildTerrain(build, state = {}) {
  const { kit, finish } = terrainKit(state);
  build(kit, state);
  return finish();
}

export function breather(check, pace = {}) {
  const start = () => performance.now() + 6;
  let until = start();
  return async () => {
    if (performance.now() < until) return;
    await new Promise(resume => {
      if (pace.idle && globalThis.requestIdleCallback) globalThis.requestIdleCallback(resume, { timeout: 100 });
      else setTimeout(resume);
    });
    until = start();
    check?.();
  };
}

export function inSteps(steps) {
  const build = (kit, state) => {
    const work = steps(kit, state);
    while (!work.next().done);
  };
  return Object.assign(build, { steps });
}

export async function growTerrain(steps, breathe, state = {}) {
  const { kit, finish } = terrainKit(state), work = steps(kit, state);
  while (!work.next().done) await breathe();
  return finish();
}

export async function growRegion(cache, id, state, build, breathe) {
  const grown = build.steps && !cache.holds?.(id, state) && await growTerrain(build.steps, breathe, state);
  return cache(id, state, () => grown || buildTerrain(build, state));
}

function terrainKit(state) {
  const lamps = state.lights ?? [];
  const stops = !state.quayLamp ? lamps : !state.night ? shoreFocals : [...lamps, ...shoreFocals];
  const pools = stops.length ? Float64Array.from(stops.flatMap(([x, y, z], i) =>
    [x, y, z, state.quayLamp && state.night && i >= lamps.length ? 0.7 : 1])) : null;
  const batches = new Map(), palette = new Map();
  let phase = 0;
  function quad(
    material,
    points,
    rect = [0, 0, 1, 1],
    brightness = 1,
    effect = effects.base,
    pigments,
  ) {
    if (typeof material === "object") {
      effect = material.effect;
      material = material.color;
    }
    if (effect === theban.paving.effect && !pigments) {
      const [a, b, c, d] = points;
      const columns = Math.min(8, Math.ceil(span(a, b) / 1.8)),
        rows = Math.min(8, Math.ceil(span(a, d) / 1.8));
      if (columns > 1 || rows > 1) {
        const at = (u, v) => lerp(lerp(a, b, u), lerp(d, c, u), v);
        for (let i = 0; i < columns; i++)
          for (let j = 0; j < rows; j++) {
            const part = [at(i / columns, j / rows), at((i + 1) / columns, j / rows),
              at((i + 1) / columns, (j + 1) / rows), at(i / columns, (j + 1) / rows)];
            quad(material, part, rect, brightness, effect, part.map(dapple));
          }
        return;
      }
    }
    const solid = material.startsWith("#");
    const key = solid ? "" : material;
    if (solid && !palette.has(material)) palette.set(material, rgb(material));
    const color = solid ? palette.get(material) : white;
    const tint = state.tint ?? white;
    let batch = batches.get(key);
    if (!batch) {
      batch = { data: new Float32Array(54 * 64), used: 0 };
      batches.set(key, batch);
    }
    let { data, used } = batch;
    if (used === data.length) {
      data = new Float32Array(data.length * 2);
      data.set(batch.data);
      batch.data = data;
    }
    const horizon = effect === effects.sky || effect === theban.hills.effect;
    const cornersUV = Array.isArray(rect[0]);
    const sided = solid && effect === effects.base;
    const shade = (sided || masonry.has(effect)) && !Array.isArray(brightness) && brightness <= 1.3 &&
      formLight(points, sided);
    const lit = pools && !horizon && (shade || effect === theban.paving.effect) && effect !== effects.sky;
    if (lit) poolLight(points, pools, state.night);
    for (const i of triangles) {
      const k = Array.isArray(brightness) ? brightness[i] : brightness;
      const dye = pigments?.[i] ?? white;
      const point = horizon ? scale(points[i], 3) : points[i];
      data[used++] = point[0];
      data[used++] = point[1];
      data[used++] = point[2];
      data[used++] = cornersUV ? rect[i][0] : rect[i === 1 || i === 2 ? 2 : 0];
      data[used++] = cornersUV ? rect[i][1] : rect[i < 2 ? 1 : 3];
      data[used++] = color[0] * k * dye[0] * tint[0] * (shade ? tones[3 * i] : 1) * (lit ? pooled[3 * i] : 1);
      data[used++] = color[1] * k * dye[1] * tint[1] * (shade ? tones[3 * i + 1] : 1) * (lit ? pooled[3 * i + 1] : 1);
      data[used++] = color[2] * k * dye[2] * tint[2] * (shade ? tones[3 * i + 2] : 1) * (lit ? pooled[3 * i + 2] : 1);
      data[used++] = effect + phase * 64;
    }
    batch.used = used;
  }
  function prism(material, p, x, y, z, uv, light) {
    const verts = corners.map(([i, j, k]) => [
      p[0] + i * x[0] + j * y[0] + k * z[0],
      p[1] + i * x[1] + j * y[1] + k * z[1],
      p[2] + i * x[2] + j * y[2] + k * z[2],
    ]);
    faces.forEach((face, index) =>
      quad(
        material,
        face.map((i) => verts[i]),
        uv,
        light * shades[index],
      ),
    );
  }
  function box(material, center, [w, h, d], uv, light = 1, yaw = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    prism(
      material,
      center,
      [(w * c) / 2, 0, (-w * s) / 2],
      [0, h / 2, 0],
      [(d * s) / 2, 0, (d * c) / 2],
      uv,
      light,
    );
  }
  function beam(material, a, b, width, uv, light = 1) {
    const axis = scale(delta(b, a), 0.5);
    const f = unit(axis);
    const side = unit(cross(f, Math.abs(f[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1]));
    prism(
      material,
      add(a, axis),
      scale(side, width / 2),
      axis,
      scale(cross(side, f), width / 2),
      uv,
      light,
    );
  }
  function cylinder(material, base, h, r0, r1, uv, light = 1, sides = 10) {
    const top = add(base, [0, h, 0]);
    function ring(i, r, p) {
      const a = (i * Math.PI * 2) / sides;
      return add(p, [r * Math.sin(a), 0, r * Math.cos(a)]);
    }
    for (let i = 0; i < sides; i++) {
      const a = ring(i, r1, top),
        b = ring(i + 1, r1, top);
      quad(
        material,
        [a, b, ring(i + 1, r0, base), ring(i, r0, base)],
        uv,
        light * (0.84 + 0.19 * Math.cos((i * 2 * Math.PI) / sides + 0.6)),
      );
      if (r1) quad(material, [top, top, b, a], uv, light * 1.08);
    }
  }
  function rock(material, center, [w, h, d], uv, light = 1, yaw = 0) {
    const [x, y, z] = center;
    const side = (i, r, t) => {
      const a = yaw + ((i % 7) * Math.PI * 2) / 7;
      const radius =
        r * (0.94 + 0.15 * Math.cos(a * 3 + z) + 0.11 * Math.sin(a * 5 + x));
      return [
        x + w * radius * Math.cos(a),
        y + h * (t + 0.067 * Math.cos(a * 2)),
        z + d * radius * Math.sin(a),
      ];
    };
    for (let i = 0; i < 7; i++) {
      const a = side(i, 0.344, 0.263),
        b = side(i + 1, 0.344, 0.263);
      quad(
        material,
        [a, b, side(i + 1, 0.57, -0.56), side(i, 0.57, -0.56)],
        uv,
        light * (0.78 + 0.12 * Math.sin(yaw + i)),
      );
      const top = [x + 0.05 * w, y + h * 0.46, z + 0.07 * d];
      quad(
        material,
        [top, top, b, a],
        uv,
        light * (0.96 + 0.14 * Math.sin(yaw + i)),
      );
    }
  }
  function grid(material, columns, rows, sample, uv, light = 1) {
    const row = (j) =>
      Array.from({ length: columns + 1 }, (_, i) =>
        sample(i / columns, j / rows),
      );
    let prior = row(0);
    for (let j = 0; j < rows; j++) {
      const next = row(j + 1);
      for (let i = 0; i < columns; i++)
        quad(
          material,
          [prior[i], prior[i + 1], next[i + 1], next[i]],
          typeof uv === "function" ? uv(i, j) : uv,
          light,
        );
      prior = next;
    }
  }
  const kit = { quad, box, beam, cylinder, grid, rock, phase(value) { phase = value; } };
  const finish = () => Array.from(batches).flatMap(([material, { data, used }]) => {
    const parts = [];
    for (let i = 0; i < used; i++)
      if (!Number.isFinite(data[i])) throw Error("Invalid terrain batch " + material);
    for (let start = 0; start < used; start += batchFloats)
      parts.push({ material, vertices: used > batchFloats ? data.slice(start, Math.min(used, start + batchFloats)) : data.subarray(0, used) });
    return parts;
  });
  return { kit, finish };
}

export function landscapeCache(limit = 24 * 1024 * 1024) {
  const recent = new Map();
  let used = 0;
  const name = (id, style) => id + JSON.stringify(style);
  const keep = (id, style, generate) => {
    const key = name(id, style);
    const found = recent.get(key);
    if (found) {
      recent.delete(key);
      recent.set(key, found);
      return found.parts;
    }
    const parts = generate();
    let size = 0;
    for (const { vertices, strokes, lights } of parts)
      size += vertices.buffer.byteLength + (strokes?.buffer.byteLength ?? 0) + (lights?.buffer.byteLength ?? 0);
    if (!size || size > limit) return parts;
    while (recent.size && (recent.size >= 6 || used + size > limit)) {
      const oldest = recent.keys().next().value;
      used -= recent.get(oldest).size;
      recent.delete(oldest);
    }
    recent.set(key, { parts, size });
    used += size;
    return parts;
  };
  keep.holds = (id, style) => recent.has(name(id, style));
  return keep;
}
