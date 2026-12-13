const white = [1, 1, 1];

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
const corners = [
  [-1, 1, 1],
  [1, 1, 1],
  [1, -1, 1],
  [-1, -1, 1],
  [-1, 1, -1],
  [1, 1, -1],
  [1, -1, -1],
  [-1, -1, -1],
];
const faces = [
  [0, 1, 2, 3],
  [5, 4, 7, 6],
  [4, 0, 3, 7],
  [1, 5, 6, 2],
  [4, 5, 1, 0],
  [3, 2, 6, 7],
];
const shades = [1, 0.83, 0.91, 0.74, 1.08, 0.58];
const triangles = [0, 1, 2, 0, 2, 3];

export function buildTerrain(build, state = {}) {
  const batches = new Map();
  function quad(
    material,
    points,
    rect = [0, 0, 1, 1],
    brightness = 1,
    effect = 0,
    pigments,
  ) {
    if (typeof material === "object") {
      effect = material.effect;
      material = material.color;
    }
    const solid = material.startsWith("#");
    const key = solid ? "" : material;
    const color = solid ? rgb(material) : white;
    const tint = state.tint ?? white;
    if (!batches.has(key)) batches.set(key, []);
    const data = batches.get(key);
    const [u, v, s, t] = rect;
    const coords = Array.isArray(u)
      ? rect
      : [
          [u, v],
          [s, v],
          [s, t],
          [u, t],
        ];
    for (const i of triangles) {
      const k = Array.isArray(brightness) ? brightness[i] : brightness;
      const dye = pigments?.[i] ?? white;
      data.push(
        ...points[i],
        ...coords[i],
        color[0] * k * dye[0] * tint[0],
        color[1] * k * dye[1] * tint[1],
        color[2] * k * dye[2] * tint[2],
        effect,
      );
    }
  }
  function prism(material, p, x, y, z, uv, light) {
    const verts = corners.map(([i, j, k]) =>
      add(add(add(p, scale(x, i)), scale(y, j)), scale(z, k)),
    );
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
  build({ quad, box, beam, cylinder, grid, rock }, state);
  return Array.from(batches, ([material, data]) => {
    const vertices = new Float32Array(data);
    if (vertices.length % 54 || !vertices.every(Number.isFinite))
      throw Error("Invalid terrain batch " + material);
    return { material, vertices };
  });
}
