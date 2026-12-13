import { heightField, noise, samples, scatter, tile } from "./relief.mjs";
import { quayHeight, smoothStep } from "./surfaces.mjs";

const limestone = [0.135, 0.878, 0.16, 0.92];
const scrub = [0.485, 0.505, 0.521, 0.551];
const soil = [0.018, 0.826, 0.847, 0.994];

export function promontory(seed) {
  const layer = samples(seed, "theban-coast");
  const reef = layer("reef"),
    rock = layer("outcrops");
  const field = heightField(
    { left: 9, right: 56, back: -10, front: 5, step: 0.5 },
    (x, z) => {
      const bend = noise(reef, x / 3.8, z / 2.4);
      const ridge = 1 - Math.hypot((x - 15.2) / 8.5, (z + 2.18) / 2.25);
      const relief = noise(rock, x / 1.26, z / 1.36);
      return (
        -0.35 +
        smoothStep((ridge + 0.25 * (bend - 0.5)) / 0.68) *
          (1.22 + 2.32 * bend + 1.04 * relief)
      );
    },
  );
  return { field, layer };
}

export function coastline(kit, { seed, night }, cypress) {
  const { field, layer } = promontory(seed);
  field.draw(kit, { material: "road", uv: limestone, light: 0.92 });
  scatter(
    field,
    layer("scrub"),
    { left: 10, right: 38, back: -8, front: 0, spacing: 0.61 },
    ({ x, y, z, slope }, r) => {
      if (y < 0.16 || r < 0.29 || slope > 1.65) return;
      const w = 0.35 + 0.54 * r;
      kit.rock(
        "road",
        [x, y + 0.08, z],
        [1.36 * w, 0.88 * w, w],
        scrub,
        0.68 + 0.5 * r,
        4 * r,
      );
    },
  );
  scatter(
    field,
    layer("headland"),
    { left: 5, right: 21, back: -4, front: 2, spacing: 1.22 },
    ({ x, y, z, slope }, r) => {
      if (y > 0.63 && slope < 0.94 && r > 0.37) {
        cypress(x, z, 1.26 + 2.32 * r, y);
      } else {
        const w = 0.34 + 0.76 * r;
        kit.rock(
          "road",
          [x, y, z],
          [1.85 * w, w, 1.25 * w],
          limestone,
          0.78 + 0.26 * r,
          r * 5,
        );
      }
    },
  );
  const patina = layer("limestone");
  const face = night ? "#252c46" : "#80644f";
  function pave(mat, left, right, back, front, crop, rows) {
    const point = (x, z, dy = 0) => [x, quayHeight(z) + dy, z];
    const slab = (a, b, c, d, dy) => [
      point(a, c, dy),
      point(b, c, dy),
      point(b, d, dy),
      point(a, d, dy),
    ];
    kit.quad(face, slab(left, right, back, front, -0.006));
    for (let j = 0; j < rows; j++) {
      const z = back + ((front - back) * j) / rows;
      const end = back + ((front - back) * (j + 1)) / rows;
      const row = Math.round(z * 100);
      const width = 1.18 + 0.43 * patina(0, row);
      for (let i = 0; ; i++) {
        const x = left + (i - (j % 2) * 0.5) * width;
        if (x >= right) break;
        const a = Math.max(x, left),
          b = Math.min(x + width, right);
        if (b - a < 0.025) continue;
        const sheen = patina(i + 1, row);
        const [u, v, s, t] = tile(crop, i, j);
        const start = 0.68 * patina(i + 1, row + 1);
        const uv = [u + (s - u) * start, v, u + (s - u) * (start + 0.32), t];
        kit.quad(
          mat,
          slab(a, b - 0.009, z, end - 0.009, 0),
          uv,
          0.86 + 0.22 * sheen,
        );
      }
    }
  }
  pave("harbor", -16, 16, 4.2, 14.45, soil, 14);
  const road = [0.213, 0.677, 0.953, 0.879];
  pave("road", -16, -4.4, -2, 4.2, road, 9);
  pave("road", -16, -4.4, -9.6, -2, road, 11);
}
