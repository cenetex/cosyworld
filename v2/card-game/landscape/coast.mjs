import { crag, meadow, paving } from "../shore-materials.mjs";
import { heightField, noise, samples, scatter } from "./relief.mjs";
import { quayHeight, smoothStep } from "./surfaces.mjs";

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

// A warm bounce on the slabs nearest the lantern. Refine only those slabs,
// leaving gaps, shadows and light from the moving cast in the surface pass.
function lanternPool(kit, slab, a, b, z, end, lamp, sheen) {
  const bounce = ([x, , depth]) => {
    const dx = (x - lamp[0] - .49) / 1.19;
    const dz = (depth - lamp[2] - .32) / .81;
    const k = smoothStep(1 - dx * dx - dz * dz);
    return [1 + .78 * k, 1 + .31 * k, 1 - .32 * k];
  };
  const step = (x, y, i, n) => x + (y - x) * i / n;
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 4; j++) {
      const corners = slab(step(a, b, i, 7), step(a, b, i+1, 7),
        step(z, end, j, 4), step(z, end, j+1, 4), 0);
      kit.quad(paving, corners, undefined, sheen, 0, corners.map(bounce));
    }
  }
}

export function coastline(kit, { seed, night, quayLamp }, cypress) {
  const { field, layer } = promontory(seed);
  field.draw(kit, { material: crag, uv: [0, 0, 1, 1], light: 0.92 });
  scatter(
    field,
    layer("scrub"),
    { left: 10, right: 38, back: -8, front: 0, spacing: 0.61 },
    ({ x, y, z, slope }, r) => {
      if (y < 0.16 || r < 0.29 || slope > 1.65) return;
      const w = 0.35 + 0.54 * r;
      kit.rock(
        meadow,
        [x, y + 0.08, z],
        [1.36 * w, 0.88 * w, w],
        undefined,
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
          crag,
          [x, y, z],
          [1.85 * w, w, 1.25 * w],
          undefined,
          0.78 + 0.26 * r,
          r * 5,
        );
      }
    },
  );
  const patina = layer("limestone");
  const face = night ? "#252c46" : "#80644f";
  function pave(left, right, back, front, rows) {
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
        const sheen = 0.86 + 0.22 * patina(i + 1, row);
        if (night && quayLamp && b > quayLamp[0] - 1 && a < quayLamp[0] + 1.7 &&
            end > quayLamp[2] - .6 && z < quayLamp[2] + 1.3)
          lanternPool(kit, slab, a, b - .009, z, end - .009, quayLamp, sheen);
        else kit.quad(paving, slab(a, b - .009, z, end - .009, 0), undefined, sheen);
      }
    }
  }
  pave(-16, 16, 4.2, 14.45, 14);
  pave(-16, -4.4, -2, 4.2, 9);
  pave(-16, -4.4, -9.6, -2, 11);
}
