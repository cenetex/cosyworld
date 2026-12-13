import { heightField, noise, samples, scatter } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

// The channel opens towards the moon. Only the far shore and the eastern
// headland can rise here. The station, walkway and mirror keep their sites.
export function pondBasin(seed) {
  const layer = samples(seed, "reflected-shore");
  const bends = layer("bends"),
    crags = layer("crags");
  const field = heightField(
    { left: -40, right: 40, back: -36, front: 4, step: 0.75 },
    (x, z) => {
      const inlet = noise(bends, x / 5, z / 6) - 0.5;
      const broken = noise(crags, x / 1.6, z / 1.6) - 0.5;
      const far = -z - 14.8 + 3.8 * inlet + 0.84 * broken;
      const cape = Math.min(x - 6.9 + 2.2 * inlet, -z - 0.85 + 1.9 * inlet);
      const inland = Math.max(far, cape);
      const valley = smoothStep(Math.abs(x - 1) / 12);
      const ridge = (1.18 + 2.8 * valley) * (1 + 0.8 * inlet + 0.38 * broken);
      return (
        -0.32 +
        0.63 * smoothStep((inland + 1.1) / 2) +
        ridge * smoothStep(inland / 8)
      );
    },
  );
  return { field, layer };
}

export function woodland(kit, { field, layer }, pine, reeds) {
  field.draw(kit, {
    material: "pond",
    uv: [0.207, 0.756, 0.299, 0.845],
    light: 1.04,
  });
  const cover = layer("groves");
  scatter(
    field,
    layer("pines"),
    { left: -13, right: 14, back: -12, front: 0, spacing: 2.12 },
    ({ x, y, z, slope }, roll) => {
      if (y < 0.13 || slope > 0.85 || (x < -3 && z > -18)) return;
      const stand = noise(cover, x / 4, z / 5);
      if (stand < 0.23 || roll < 0.17) return;
      const gap = smoothStep(Math.abs(x - 1) / 8.5);
      const h = (1.3 + 4.9 * gap) * (0.46 + 0.45 * roll + 0.47 * stand);
      pine(x, z, h, 0.19 + 0.095 * stand, y);
    },
  );
  scatter(
    field,
    layer("littoral"),
    { left: -22, right: 31, back: -30, front: 3, spacing: 0.84 },
    ({ x, y, z, slope }, r) => {
      if (y > 0.31 || x < -2.4 || slope > 0.58) return;
      if (r < 0.52) {
        const w = 0.24 + 1.32 * r;
        kit.rock(
          "pond",
          [x, y, z],
          [1.48 * w, w, 1.16 * w],
          [0.207, 0.756, 0.299, 0.845],
          0.84,
          r * 7,
        );
      } else reeds(x, y, z, r);
    },
  );
}
