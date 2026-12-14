import { scatter } from "./relief.mjs";
import { clearance, trailDistance } from "./valley.mjs";

const bark = { color: "#594134", effect: 25 };
const foliage = color => ({ color, effect: 26 });
const green = ["#325836", "#528039", "#86a442"];
const pink = ["#ac5267", "#e77c8c", "#ffbbbc"];
const willow = ["#547036", "#719437", "#9fbb4f"];

function crown(kit, x, y, z, size, colors) {
  for (let k = 0; k < 6; k++) {
    const a = k * 2.4 + x,
      r = k === 5 ? 0 : size * 0.46;
    const w = size * (k === 5 ? 1.55 : 1.32);
    kit.rock(
      foliage(colors[Math.floor(k / 2)]),
      [x + r * Math.sin(a), y + k * size * 0.11, z + r * Math.cos(a)],
      [w, w * 0.79, w],
      undefined,
      1,
      a,
    );
    for (let j = 0; j < 15; j++) {
      const theta = a + j * 2.4;
      const u = x + r * Math.sin(a) + w * 0.49 * Math.sin(theta);
      const v = y + k * size * 0.11 - w * (0.31 + 0.13 * Math.sin(j * 7));
      const d = z + r * Math.cos(a) + w * 0.49 * Math.cos(theta);
      const s = w * (0.062 + 0.026 * Math.cos(13 * theta));
      const point = (i, h) => [u + s * (i + h * Math.sin(theta)), v + s * h, d - s * h * 0.67];
      kit.quad(foliage(colors[j % 2]), [point(-0.7,0),point(0,2),point(0.7,0),point(0.42,-1.3)]);
    }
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
  const reach = Math.min(1.23 * s, trailDistance(x, z) - 1.77);
  for (const sign of [-1, 1]) {
    kit.beam(
      bark,
      [x, y + 1.4 * s, z],
      [x + sign * s, y + 3.14 * s, z - 0.18],
      0.31 * s,
    );
    if (reach > 0.26)
      kit.beam(
        bark,
        [x, y + 0.42 * s, z],
        [x + sign * reach, y - 0.12, z + 0.25],
        0.28 * s,
      );
  }
  crown(kit, x, y + 3.46 * s, z, 2.24 * s, colors);
  for (let i = 0; i < 7 && reach > 0.53 * s; i++) {
    const a = i * 2.4 + x;
    const foot = (r, h) => [x + r * Math.cos(a), y + s * h, z + r * Math.sin(a)];
    const knee = foot(0.48 * s, 0.11);
    kit.beam(bark, foot(0.29 * s, 0.61), knee, 0.17 * s);
    kit.beam(bark, knee, foot(Math.min(reach, 0.85 * s), -0.08), 0.13 * s);
  }
  if (colors === willow) {
    for (let k = 0; k < 52; k++) {
      const u = Math.sin(2.4 * k),
        v = Math.cos(2.4 * k);
      const p = (a, h, d) => [x + u * d + a, y + h, z + v * d];
      const bottom = p(0, 0.4 + (k % 7) * 0.19, 1.94);
      kit.quad(foliage(willow[k % 3]), [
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
  for (let tier = 0; tier < 4; tier++) {
    const radius = h * (0.225 - 0.029 * tier);
    const base = y + h * (0.18 + 0.165 * tier);
    const tip = [x, base + 0.339 * h, z];
    function rim(index, snowcap) {
      const angle = ((index % 14) * Math.PI) / 7 + x + tier;
      const depth = index % 2 ? 0.76 : 1.04 + 0.12 * Math.sin(angle * 5);
      const r = depth * radius * (snowcap ? 0.96 : 1);
      return [
        x + r * Math.sin(angle),
        base + (1 - depth) * radius * 0.9 + (snowcap ? 0.045 * h : 0),
        z + r * Math.cos(angle),
      ];
    }
    for (let j = 0; j < 14; j++) {
      const tone =
        0.68 + 0.055 * tier + 0.18 * Math.cos((j * Math.PI) / 7 + x + tier);
      kit.quad(
        foliage("#275c4e"),
        [tip, tip, rim(j, false), rim(j + 1, false)],
        undefined,
        tone,
      );
      if (snow)
        kit.quad(
          "#daedff",
          [tip, tip, rim(j, true), rim(j + 1, true)],
          undefined,
          tone + 0.1,
        );
    }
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

const reserves = [
  [-15.23, -27.2, 3.4],
  [-18.8, -6, 3.8],
  [3.3, -1.6, 2],
  [-3.4, -1.6, 2],
];
function trees(kit, { layer, field, climateAt, lotDistance }, shade) {
  for (const [x, z, size, colors] of featured) {
    shade(x, z, 2.8 * size);
    oak(kit, field.surface(x, z), size, colors);
  }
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
        reserves.some(([a, b, d]) => Math.hypot(x - a, z - b) < d) ||
        featured.some(([a, b]) => Math.hypot(x - a, z - b) < 3.2)
      )
        return;
      const { biome } = climateAt(x, z);
      if (biome === "alpine" && r < 0.32) return;
      if (biome === "tundra" || biome === "meadow" || biome === "tarn") {
        if (r < 0.76) return;
      }
      shade(x, z, 1.55 + r * 0.81);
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
  const shade = new Map();
  const key = (x, z) => Math.round(2 * x) + 1024 * Math.round(2 * z);
  trees(kit, land, (x, z, r) => {
    for (let i = Math.floor((x - r) * 2); i <= (x + r) * 2; i++)
      for (let j = Math.floor((z - r) * 2); j <= (z + r) * 2; j++) {
        const d = ((i / 2 - x) ** 2 + (j / 2 - z) ** 2) / r ** 2;
        if (d >= 1) continue;
        const cell = key(i / 2, j / 2);
        shade.set(
          cell,
          Math.min(shade.get(cell) ?? 1, 1 - 0.55 * (1 - d) ** 2),
        );
      }
  });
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
  return (x, z, y) => {
    const light = shade.get(key(x, z)) ?? 1;
    return land.pigment(x, z, y).map((k) => k * light);
  };
}
