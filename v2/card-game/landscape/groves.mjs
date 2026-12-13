import { scatter } from "./relief.mjs";
import { clearance, trailDistance } from "./valley.mjs";

const bark = "#594134";
const green = ["#325836", "#528039", "#86a442"];
const pink = ["#ac5267", "#e77c8c", "#ffbbbc"];
const willow = ["#547036", "#719437", "#9fbb4f"];

function crown(kit, x, y, z, size, colors) {
  for (let k = 0; k < 6; k++) {
    const a = k * 2.4 + x,
      r = k === 5 ? 0 : size * 0.46;
    const w = size * (k === 5 ? 1.55 : 1.32);
    kit.rock(
      colors[Math.floor(k / 2)],
      [x + r * Math.sin(a), y + k * size * 0.11, z + r * Math.cos(a)],
      [w, w * 0.79, w],
      undefined,
      1,
      a,
    );
  }
}

function oak(kit, { x, y, z }, s, colors = green) {
  kit.cylinder(
    bark,
    [x, y - 0.34, z],
    3.62 * s,
    0.46 * s,
    0.25 * s,
    undefined,
    1,
    7,
  );
  for (const sign of [-1, 1]) {
    kit.beam(
      bark,
      [x, y + 1.4 * s, z],
      [x + sign * s, y + 3.14 * s, z - 0.18],
      0.31 * s,
    );
    kit.beam(
      bark,
      [x, y + 0.42 * s, z],
      [x + sign * 1.23 * s, y - 0.12, z + 0.25],
      0.28 * s,
    );
  }
  crown(kit, x, y + 3.46 * s, z, 2.24 * s, colors);
  if (colors === willow) {
    for (let k = 0; k < 52; k++) {
      const u = Math.sin(2.4 * k),
        v = Math.cos(2.4 * k);
      const p = (a, h, d) => [x + u * d + a, y + h, z + v * d];
      const bottom = p(0, 0.4 + (k % 7) * 0.19, 1.94);
      kit.quad(willow[k % 3], [
        p(-0.21, 3.88, 1.47),
        p(0.21, 3.88, 1.47),
        bottom,
        bottom,
      ]);
    }
  }
}

function conifer(kit, { x, y, z }, h, snow) {
  kit.cylinder(
    bark,
    [x, y - 0.3, z],
    h * 0.63,
    0.038 * h,
    0.01 * h,
    undefined,
    1,
    5,
  );
  for (let j = 0; j < 3; j++) {
    const r = h * (0.24 - j * 0.037),
      v = y + h * (0.18 + j * 0.2);
    kit.cylinder(
      "#235044",
      [x, v, z],
      0.42 * h,
      r,
      0,
      undefined,
      0.82 + j * 0.16,
      8,
    );
    if (snow)
      kit.cylinder(
        "#d8edfa",
        [x, v + h * 0.05, z],
        0.36 * h,
        r * 0.94,
        0,
        undefined,
        0.85 + j * 0.07,
        8,
      );
  }
}

const featured = [
  [-3.58, 8.45, 1.2],
  [-15.63, 9.37, 1.12],
  [-11.57, 17.5, 1.3],
  [-25.28, 20.9, 1.55],
  [9.3, 8.63, 1.04, willow],
  [8.08, 8.27, 0.94, pink],
  [3.12, 20.85, 1.35],
];

function trees(kit, { layer, field, climateAt, lotDistance }) {
  for (const [x, z, size, colors] of featured)
    oak(kit, field.surface(x, z), size, colors);
  scatter(
    field,
    layer("canopy"),
    { left: -10, right: 10, back: -11, front: 8, spacing: 3.25 },
    (p, r) => {
      const { x, y, z, slope } = p;
      if (
        y < 0.25 ||
        slope > 1.3 ||
        clearance(x, z) < 2.63 ||
        lotDistance(x, z) < 1.1 ||
        featured.some(([a, b]) => Math.hypot(x - a, z - b) < 3.2)
      )
        return;
      const { biome } = climateAt(x, z);
      if (biome === "tundra" || biome === "meadow" || biome === "tarn") {
        if (r < 0.76) return;
      }
      if (biome === "woodland" && r < 0.26) oak(kit, p, 0.68 + r * 1.1);
      else conifer(kit, p, 2.45 + r * 3.45, biome === "alpine");
    },
  );
}

function bloom({ quad }, x, y, z, r, color) {
  const w = 0.038 + r * 0.04,
    h = y + 0.16 + r * 0.24;
  quad("#527931", [
    [x - 0.022, y - 0.05, z],
    [x + 0.022, y - 0.05, z],
    [x + 0.05, h, z],
    [x + 0.035, h, z],
  ]);
  for (let i = 0; i < 2; i++) {
    const a = w * Math.cos(i * 1.57 + r),
      b = w * Math.sin(i * 1.57 + r);
    quad(color, [
      [x + 0.04 - a, h - b, z],
      [x + 0.04 + b, h - a, z - w],
      [x + 0.04 + a, h + b, z],
      [x + 0.04 - b, h + a, z + w],
    ]);
  }
}

export function groves(kit, land) {
  const { layer, field, climateAt, lotDistance } = land;
  trees(kit, land);
  scatter(
    field,
    layer("undergrowth"),
    { left: -41, right: 33, back: -46, front: 43, spacing: 0.62 },
    (p, r) => {
      const { x, y, z, slope } = p,
        d = trailDistance(x, z);
      if (
        d < 1.56 ||
        d > 5.4 ||
        lotDistance(x, z) < 0.12 ||
        land.doorDistance(x, z) < 0.75 ||
        slope > 1.3
      )
        return;
      const { biome } = climateAt(x, z);
      const stone = biome === "alpine" || biome === "tundra" || y < 0.22;
      if (stone && r < 0.17) {
        const w = 0.18 + 3.5 * r;
        kit.rock(
          biome === "alpine" ? "#8495a2" : "#817766",
          [x, y, z],
          [w, 0.84 * w, 1.18 * w],
          undefined,
          0.8 + 2 * r,
          13 * r,
        );
        return;
      }
      if (biome === "alpine") return;
      if (
        r < 0.08 ||
        (biome === "meadow" && r < 0.37) ||
        (x < -9 && z > 21 && r < 0.45)
      ) {
        bloom(
          kit,
          x,
          y,
          z,
          r * 2,
          ["#fff4c6", "#fbad37", "#b984ed", "#fa9191"][Math.floor(43 * r) % 4],
        );
      } else if (r > 0.55 || y < 0.22) {
        const h = (y < 0.22 ? 0.58 : 0.28) * r;
        const color =
          biome === "tundra"
            ? "#bf6545"
            : biome === "meadow"
              ? "#85a337"
              : "#578536";
        for (const side of [-1, 0, 1]) {
          const u = x + side * 0.057,
            v = z + 0.048 * Math.sin(side);
          const tip = [
            u + side * h * 0.48,
            y + h * (side ? 0.86 : 1.17),
            v - 0.08,
          ];
          kit.quad(
            color,
            [[u - 0.046, y - 0.066, v], [u + 0.046, y - 0.066, v], tip, tip],
            undefined,
            0.95 + 0.28 * side,
          );
        }
      }
    },
  );
}
