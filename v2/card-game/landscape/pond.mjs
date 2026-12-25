import { heightField, noise, samples, scatter } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";
import { stone } from "./pond-shore.mjs";
import { shrub } from "./pond-wood.mjs";

function railwayClearance(x, z) {
  return smoothStep(Math.max(-8.25 - x, x + 2.35, -19.75 - z, z + 3) / 3.4);
}

export function pondBasin(seed, campus = false, berth = false) {
  const layer = samples(seed, "reflected-shore");
  const bends = layer("bends"),
    crags = layer("crags");
  const field = heightField(
    { left: -30, right: 30, back: -27, front: 3, step: 1 },
    (x, z) => {
      const inlet = noise(bends, x / 5, z / 6) - 0.5;
      const broken = noise(crags, x / 1.6, z / 1.6) - 0.5;
      const far = -z - 14.8 + 3.8 * inlet + 0.84 * broken;
      const cape = Math.min(x - 6.9 + 2.2 * inlet, -z - 0.85 + 1.9 * inlet);
      const inland = Math.max(far, cape);
      const valley = smoothStep(Math.abs(x - 1) / 12);
      const ridge = (1.18 + 2.8 * valley) * (1 + 0.8 * inlet + 0.38 * broken);
      const height =
        -0.32 +
        0.63 * smoothStep((inland + 1.1) / 2) +
        ridge * smoothStep(inland / 8);
      const shore = (
        Math.min(height, 0.25) +
        Math.max(0, height - 0.25) * railwayClearance(x, z)
      );
      if (berth && x > 4) return shore - (shore + 0.32) * smoothStep((x - 4) / 4);
      return campus ? shore - (shore + 0.32) * smoothStep((-5.5 - x) / 6.5) : shore;
    },
  );
  return { field, layer, berth };
}

export function woodland(kit, { field, layer, berth }, pine, reeds) {
  const grain = layer("floor");
  field.draw(kit, {
    material: "#ffffff",
    uv: [0, 0, 1, 1],
    light: 0.9,
    follow: true,
    pigment: (x, z, y) => {
      const n = noise(grain, x / 1.9, z / 1.9);
      if (y < 0.13) return [0.085, 0.09, 0.12];
      return [0.09 + 0.07 * n, 0.14 + 0.08 * n, 0.15 + 0.02 * n];
    },
  });
  const cover = layer("groves");
  scatter(
    field,
    layer("understory"),
    { left: -18, right: 20, back: -14, front: 0, spacing: 2.4 },
    ({ x, y, z, slope }, r) => {
      if (y < 0.06 || slope > 0.97 || railwayClearance(x, z) < 0.24) return;
      const stand = noise(cover, x / 4, z / 5);
      if (r < 0.36 - 0.3 * stand) return;
      shrub(kit, [x, y - 0.05, z], 0.45 + r * 0.6, r);
    },
  );
  scatter(
    field,
    layer("pines"),
    { left: -13, right: 14, back: -12, front: 0, spacing: 2.65 },
    ({ x, y, z, slope }, roll) => {
      if (y < 0.13 || slope > 0.85 || railwayClearance(x, z) < 0.12) return;
      const stand = noise(cover, x / 4, z / 5);
      if (stand < 0.23 || roll < 0.17 || (x > -6.4 && x < -1.8 && z < -3.4)) return;
      const gap = smoothStep(Math.abs(x - 1) / 8.5);
      const h = (1.3 + 4.9 * gap) * (0.46 + 0.45 * roll + 0.47 * stand);
      pine(x, z, h, 0.19 + 0.095 * stand, y);
    },
  );
  scatter(
    field,
    layer("far-pines"),
    { left: -12, right: 12, back: -11, front: -6, spacing: 2.5 },
    ({ x, y, z }, roll) => {
      if (y < 0.13 || (berth && x > 4) || (x > -12 && x < 12) || roll < 0.22) return;
      pine(x, z, 1.8 + 2.6 * roll, 0.22, y);
    },
  );
  scatter(
    field,
    layer("littoral"),
    { left: -10, right: 17, back: -19, front: 3, spacing: 1.36 },
    ({ x, y, z, slope }, r) => {
      if ((berth && x > 8) || y > 0.31 || x < -1.2 || slope > 0.58) return;
      if (r < 0.52) {
        const w = 0.2 + 0.72 * r;
        stone(kit.quad, [x, y, z], [w * 1.3, w * 0.55, w], "#3c4456", r * 17, r > 0.4, 6);
      } else if (r > 0.72) reeds(x, y, z, r);
    },
  );
}
