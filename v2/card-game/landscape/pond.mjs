import { heightField, noise, samples, scatter } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

function railwayClearance(x, z) {
  return smoothStep(Math.max(-8.25 - x, x + 2.35, -19.75 - z, z + 3) / 3.4);
}

export function pondBasin(seed, campus = false, berth = false) {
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
  field.draw(kit, {
    material: "pond",
    uv: [0.207, 0.756, 0.299, 0.845],
    light: 0.82,
    follow: true,
  });
  const cover = layer("groves");
  scatter(
    field,
    layer("understory"),
    { left: -18, right: 24, back: -22, front: 0, spacing: 1.15 },
    ({ x, y, z, slope }, r) => {
      if (y < 0.06 || slope > 0.97 || railwayClearance(x, z) < 0.12) return;
      const stand = noise(cover, x / 4, z / 5);
      if (r < 0.32 - 0.3 * stand) return;
      const w = 0.52 + r * 0.6;
      if (z < -13 || x > 6 || x < -15) {
        const edge = (i) => [
          x + w * 0.83 * Math.cos(i),
          y - 0.29,
          z + w * 0.71 * Math.sin(i),
        ];
        const tip = [x + 0.31 * w * (r - 0.5), y + 0.59 * w, z];
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3;
          kit.quad(
            "pond",
            [tip, edge(a), edge(a + Math.PI / 3), edge(a + (2 * Math.PI) / 3)],
            [0.384, 0.075, 0.436, 0.222],
            [1.42 + stand, 1.07, 0.99, 0.77],
          );
        }
        return;
      }
      kit.rock(
        "pond",
        [x, y + 0.08, z],
        [1.56 * w, w * 0.78, 1.32 * w],
        [0.384, 0.075, 0.436, 0.222],
        1.05 + 0.48 * stand,
        r * 6,
      );
    },
  );
  scatter(
    field,
    layer("pines"),
    { left: -13, right: 14, back: -12, front: 0, spacing: 2.12 },
    ({ x, y, z, slope }, roll) => {
      if (y < 0.13 || slope > 0.85 || railwayClearance(x, z) < 0.12) return;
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
      if ((berth && x > 8) || y > 0.31 || x < -2.4 || slope > 0.58) return;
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
