import { heightField, noise, samples, scatter, tile } from "./relief.mjs";
import { quayHeight, smoothStep } from "./surfaces.mjs";

const stone = [0.297, 0.6, 0.385, 0.659];
const block = [0.389, 0.827, 0.57, 0.904];
const soil = [0.018, 0.826, 0.847, 0.994];

// A sheltered, rocky spur on the open-water side of the breakwater.
// Taper it below the waterline on all sides, clear of the berth and road.
export function promontory(seed) {
  const layer = samples(seed, "theban-coast");
  const reef = layer("reef"),
    rock = layer("outcrops");
  const field = heightField(
    { left: 11, right: 59, back: -10, front: 7, step: 0.5 },
    (x, z) => {
      const bend = noise(reef, x / 3.8, z / 2.4);
      const ridge = 1 - Math.hypot((x - 18.6) / 10.8, (z + 1.42) / 2.76);
      const relief = noise(rock, x / 1.26, z / 1.36);
      return (
        -0.35 +
        smoothStep((ridge + 0.31 * (bend - 0.5)) / 0.8) *
          (1.37 + 2.94 * bend + 1.33 * relief)
      );
    },
  );
  return { field, layer };
}

export function coastline(kit, { seed, night }, cypress) {
  const { field, layer } = promontory(seed);
  field.draw(kit, { material: "harbor", uv: stone, light: 1.02 });
  scatter(
    field,
    layer("headland"),
    { left: 6, right: 24, back: -4, front: 2, spacing: 1.22 },
    ({ x, y, z, slope }, r) => {
      if (y > 0.63 && slope < 0.94 && r > 0.37) {
        cypress(x, z, 1.43 + 2.84 * r, y);
      } else {
        const w = 0.34 + 0.76 * r;
        kit.rock(
          "harbor",
          [x, y, z],
          [1.32 * w, w, 1.1 * w],
          block,
          0.78 + 0.26 * r,
          r * 5,
        );
      }
    },
  );
  const patina = layer("limestone");
  const face = night ? "#252c46" : "#80644f";
  // Continuous mortar beneath staggered blocks. Cut every row at changes
  // of grade so the floor and the trail agree, even on the uphill bend.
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
        const uv = tile(crop, i, j);
        kit.quad(
          mat,
          slab(a, b - 0.009, z, end - 0.009, 0),
          uv,
          0.87 + 0.19 * sheen,
        );
      }
    }
  }
  pave("harbor", -16, 16, 4.2, 14.45, soil, 14);
  const road = [0.213, 0.677, 0.953, 0.879];
  pave("road", -16, -4.4, -2, 4.2, road, 9);
  pave("road", -16, -4.4, -9.6, -2, road, 11);
}
