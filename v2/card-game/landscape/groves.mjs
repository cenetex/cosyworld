import { bark, foliage } from "../shore-materials.mjs";
import { scatter } from "./relief.mjs";
import { clearance, grade, greatTree, trailDistance } from "./valley.mjs";

const green = ["#234d46", "#467238", "#93b64a"];
const pink = ["#a04460", "#ec8696", "#ffd2c4"];
const willow = ["#3b6955", "#7b9e44", "#b8c657"];

export function crown({ quad }, x, y, z, size, colors, lumps = 9) {
  for (let k = 0; k < lumps; k++) {
    const a = k * 2.4 + x,
      reach = k === lumps - 1 ? 0 : size * (0.58 + 0.17 * Math.cos(a));
    const w = size * (k === lumps - 1 ? 0.8 : 0.58 + 0.1 * Math.sin(a * 4));
    const center = [
      x + reach * Math.sin(a),
      y + size * (k * 0.113 * 9 / lumps - 0.24 + 0.16 * Math.cos(k * 4)),
      z + reach * Math.cos(a),
    ];
    const point = (i, r, h) => {
      const t = a + (i * Math.PI) / 4;
      return [
        center[0] + w * r * Math.sin(t),
        center[1] + w * h,
        center[2] + w * r * Math.cos(t),
      ];
    };
    const lump = (i) => Math.sin(a * 5 + (i % 8) * 2.3);
    const rim = (i) => point(i, 1.02 + 0.13 * lump(i), -0.06 + 0.12 * lump(i + 3));
    const shoulder = (i) => point(i + 0.5, 0.7 + 0.1 * lump(i + 5), 0.43 + 0.07 * lump(i));
    const top = point(0, 0.1, 0.68),
      bottom = point(1, 0.16, -0.56);
    const sun = 0.98 + 0.18 * Math.cos(a);
    const body = foliage(colors[k < 3 ? 0 : 1]),
      cap = foliage(colors[k < 3 ? 1 : 2]);
    for (let i = 0; i < 8; i++) {
      quad(cap, [rim(i), rim(i + 1), shoulder(i), shoulder(i - 1)], undefined, [
        0.74 * sun,
        0.74 * sun,
        1.08 * sun,
        1.08 * sun,
      ]);
      if (i % 2) continue;
      quad(cap, [shoulder(i - 1), shoulder(i), shoulder(i + 1), top], undefined, [
        1.04 * sun,
        1.08 * sun,
        1.04 * sun,
        1.3 * sun,
      ]);
      quad(body, [rim(i), rim(i + 1), rim(i + 2), bottom], undefined, [
        0.66,
        0.7,
        0.66,
        0.4,
      ]);
      quad(
        foliage(colors[(i / 2) % 3]),
        [rim(i), point(i + 0.45, 1.3, -0.34), rim(i + 1), point(i + 0.55, 1.02, 0.22)],
        undefined,
        [0.68, 0.9, sun, 1.1],
      );
    }
  }
}

export function birch(kit, x, y, z) {
  const lean = 0.29 * Math.sin(x * 9 + z);
  const height = 4.16 + 0.35 * Math.cos(7 * x);
  const limb = (h, i) => {
    const a = (i * Math.PI) / 3,
      r = 0.16 - 0.028 * h;
    return [
      x + (lean * h) / height + r * Math.sin(a),
      y + h,
      z + r * Math.cos(a),
    ];
  };
  for (let i = 0; i < 6; i++) {
    const tone = 0.8 + 0.22 * Math.cos(i + 0.24);
    kit.quad(
      "#ede3c9",
      [limb(-0.2, i), limb(-0.2, i + 1), limb(height, i + 1), limb(height, i)],
      undefined,
      [tone * 0.6, tone * 0.61, tone, tone],
    );
  }
  for (let i = 0; i < 12; i++) {
    const h = 0.22 + 0.225 * i + 0.11 * Math.sin(i * 47 + x),
      t = 1.4 * Math.cos(i * 63 + x);
    const point = (u, v) => {
      const p = limb(h + v, t + u);
      p[2] += 0.014;
      return p;
    };
    kit.quad("#5c4344", [
      point(-0.72, 0.02),
      point(0, 0.051),
      point(0.75, 0.084),
      point(0.26, -0.016),
    ]);
  }
  for (const sign of [-1, 1]) {
    kit.beam(
      "#c6bda9",
      limb(height * 0.57, 0),
      [x + lean + sign * 0.82, y + height * 0.97, z + 0.12],
      0.088,
    );
  }
  crown(kit, x + lean, y + height, z, 1.36, ["#386d4b", "#74a73a", "#baca50"]);
}

function oak(kit, { x, y, z }, s, colors = green) {
  const reach = Math.min(1.17 * s, trailDistance(x, z) - 1.62);
  const ring = (i, r, h, lean) => {
    const a = ((i % 14) * Math.PI) / 7 + h * 0.19 + x;
    return [x + lean * s + r * Math.cos(a), y + h * s, z + r * Math.sin(a)];
  };
  const root = (i) =>
    ring(i, i % 2 ? 0.37 * s : Math.max(0.45 * s, reach), -0.09, 0);
  const knee = (i) => ring(i, i % 2 ? 0.28 * s : 0.45 * s, 0.47, -0.04);
  const fork = (i) => ring(i, 0.31 * s, 1.58, 0.12);
  for (let i = 0; i < 14; i++) {
    const strip = (a, b, lo, hi) =>
      kit.quad(bark, [a(i), a(i + 1), b(i + 1), b(i)], undefined, [
        lo,
        lo,
        hi,
        hi,
      ]);
    const glow = (i % 2 ? 1.1 : 0.82) + 0.1 * Math.sin(i + x);
    strip(root, knee, 0.55 * glow, glow);
    strip(knee, fork, glow, 0.73 * glow);
    strip(fork, (j) => ring(j, 0.19 * s, 3.4, -0.18), 0.73 * glow, 0.52);
  }
  for (const sign of [-1, 1]) {
    const elbow = [
      x + sign * 0.74 * s,
      y + (1.87 + 0.15 * sign) * s,
      z + 0.28 * sign * s,
    ];
    const branch = (end, radius, i) => {
      const a = (i * Math.PI) / 3,
        r = s * radius;
      return [
        end[0] + r * Math.cos(a),
        end[1] - sign * r * 0.62 * Math.cos(a),
        end[2] + r * Math.sin(a),
      ];
    };
    const base = [x + 0.11 * s, y + 1.32 * s, z],
      tip = [x + sign * 1.2 * s, y + 3.42 * s, z + 0.44 * sign * s];
    for (let i = 0; i < 6; i++) {
      const u = branch(elbow, 0.16, i),
        v = branch(elbow, 0.16, i + 1);
      kit.quad(
        bark,
        [branch(base, 0.23, i), branch(base, 0.23, i + 1), v, u],
        undefined,
        0.78,
      );
      kit.quad(
        bark,
        [u, v, branch(tip, 0.08, i + 1), branch(tip, 0.08, i)],
        undefined,
        0.68,
      );
    }
  }
  crown(kit, x, y + 3.46 * s, z, 2.24 * s, colors);
  if (colors === willow) {
    for (let k = 0; k < 34; k++) {
      const a = 2.4 * k,
        reach = 1.68 + 0.36 * Math.sin(3 * a) + 0.76 * Math.min(0, Math.sin(a));
      const point = (d, h, t) => [
        x + s * (Math.cos(a) * d + t),
        y + s * h,
        z + s * Math.sin(a) * d,
      ];
      const tip = 1.22 + 0.42 * Math.sin(a * 5) + 0.33 * Math.cos(k * 13);
      let l = point(1.19, 3.78, -0.18),
        r = point(1.19, 3.78, 0.18);
      for (let j = 1; j <= 4; j++) {
        const f = j / 4,
          w = (1 - f) * 0.169 + 0.009;
        const end = (t) =>
          point(
            1.19 + (reach - 1.19) * Math.sin(f * 2),
            3.78 + (tip - 3.78) * f,
            t + 0.22 * Math.sin(f * 5 + a),
          );
        const u = end(-w),
          v = end(w);
        kit.quad(
          foliage(willow[k % 3]),
          [l, r, v, u],
          undefined,
          [0.72, 0.96, 1.12, 1],
        );
        for (const dir of [-1, 1]) {
          const b = end(dir * (w + 0.132));
          b[1] -= 0.21;
          const mid = end(dir * (w + 0.1));
          mid[1] += 0.06;
          kit.quad(
            foliage(willow[(k + j) % 3]),
            [dir === 1 ? r : l, mid, b, end(w * dir)],
            undefined,
            [0.68, 0.94, 1.28, 0.7],
          );
        }
        l = u;
        r = v;
      }
    }
  }
}

function conifer(kit, { x, y, z }, h, snow) {
  const tilt = 0.064 * Math.sin(x + z),
    tiers = 4 + Math.floor(1.9 * Math.abs(Math.sin(x)));
  const width = h * (0.206 + 0.059 * Math.cos(2 * x - z));
  kit.cylinder(
    bark,
    [x, y - 0.34, z],
    0.34 + h * 0.52,
    0.033 * h,
    0.01 * h,
    undefined,
    1,
    5,
  );
  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / tiers;
    const radius = width * (1 - 0.82 * f);
    const base = 0.118 + 0.77 * f;
    const at = (a, r, v) => [
      x + h * tilt * v + r * Math.sin(a),
      y + h * v,
      z + r * Math.cos(a),
    ];
    const tip = at(0, 0, Math.min(1, base + 0.32 - 0.054 * f));
    function rim(index, snowcap) {
      const angle = ((index % 12) * Math.PI) / 6 + x + tier;
      const depth = index % 2 ? 0.57 : 1 + 0.29 * Math.sin(angle * 5 + z);
      const r =
        depth *
        radius *
        (snowcap ? 0.9 : 1) *
        (1 + 0.18 * Math.sin(tier * 4 + z));
      const lift =
        (1 - depth) * 0.124 +
        0.038 * Math.sin(angle * 3 + x) +
        (snowcap ? 0.042 : 0);
      return at(angle, r, base + lift * (1 - 0.52 * f));
    }
    for (let j = 0; j < 12; j += 2) {
      const tone = 0.72 + 0.22 * f + 0.21 * Math.cos(j * 0.52 + x + tier);
      const fan = (cap) => [tip, rim(j, cap), rim(j + 1, cap), rim(j + 2, cap)];
      kit.quad(foliage("#266256"), fan(false), undefined, [
        tone * 1.24,
        tone,
        tone * 0.6,
        tone * 0.93,
      ]);
      if (snow)
        kit.quad("#c6d8f8", fan(true), undefined, [
          1.12,
          tone,
          0.75 * tone,
          tone * 1.09,
        ]);
    }
  }
}

const featured = [
  [-3.58, 8.45, 1.2],
  [-15.63, 9.37, 1.12],
  [-25.28, 20.9, 1.55],
  [9.77, 8.25, 1.04, willow],
  [8.67, 7.73, 0.94, pink],
  [3.12, 20.85, 1.35],
];

const reserves = [
  [-15.23, -27.2, 3.4],
  [-18.8, -6, 3.8],
  [3.3, -1.6, 2],
  [-3.4, -1.6, 2],
  [greatTree.x, greatTree.z, 7],
];
function trees(kit, { layer, field, climateAt, lotDistance }, shade) {
  shade(greatTree.x, greatTree.z + 1, greatTree.spread * 0.8);
  for (const [x, z, size, colors] of featured) {
    shade(x, z, 2.8 * size);
    const root = field.surface(x, z);
    oak(kit, root, size, colors);
    if (z > 15) {
      const side = x < -5 ? 1 : -1;
      const fork = [x + side * .67 * size, root.y + 1.96 * size, z + .26 * size];
      const tip = [x + side * 1.81 * size, root.y + 2.71 * size, z + .25];
      kit.beam(bark, fork, tip, .081 * size);
      crown(kit, ...tip, .93 * size, colors ?? green);
    }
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
      else
        conifer(
          kit,
          p,
          1.55 + r * 3.8 + 1.21 * Math.cos(x + z),
          biome === "alpine",
        );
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
  for (const dir of [-1, 1]) {
    const u = x + 0.018,
      v = y + (h - y) * (0.29 + 0.13 * dir);
    quad(
      "#629437",
      [
        [u, v, z],
        [u + 0.073 * dir, v + 0.066, z - 0.04],
        [u + 0.13 * dir, v + 0.088, z],
        [u + 0.066 * dir, v + 0.01, z + 0.04],
      ],
      undefined,
      [0.36, 0.89, 1.25, 0.69],
    );
  }
  const at = (a, scale, depth) => [
    x + 0.04 + w * scale * Math.cos(a + r),
    h + w * scale * Math.sin(a + r),
    z + w * depth,
  ];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    quad(
      color,
      [
        at(a, 0, 0),
        at(a - 0.52, 0.67, 0.16),
        at(a, 1.34, 0.44),
        at(a + 0.52, 0.67, 0.16),
      ],
      undefined,
      [0.57, 1, 1.22, 1],
    );
  }
  quad(
    "#ffcf54",
    [0, 1, 2, 3].map((i) => at(i * 1.57, 0.44, 0.33)),
  );
}

function cirque({ quad }, layer) {
  const roll = layer("cirque");
  for (const row of [0, 1]) {
    function seam(i) {
      const x = (i - 24) * 1.9,
        z = -50 + row * 7 + roll(i, row) * 3;
      const y =
        grade(z) + 2.13 + 0.14 * Math.abs(x) + 2.98 * roll(i, 2 + row) - row * 1.72;
      const r = 2 * roll(i, 6 + row) - 1;
      return [
        [x, -0.2, z + 4.2],
        [x + r, y * (0.49 + r * 0.16), z + 1.9],
        [x + r * 0.66, y, z],
      ];
    }
    for (let i = 0; i < 48; i++) {
      const [a, b, c] = seam(i),
        [d, e, f] = seam(i + 1);
      const sun = 0.68 + 0.33 * roll(i, 4 + row);
      quad(row ? "#536988" : "#8aa9c4", [a, d, e, b], undefined, [
        0.79,
        0.66,
        sun * 1.24,
        sun,
      ]);
      quad(row ? "#99b0cd" : "#ccd9e9", [b, e, f, c], undefined, [
        sun * 0.82,
        sun,
        1.14,
        1,
      ]);
    }
  }
}

function riverbank(kit, { field, brook, layer }) {
  const pick = layer("river fringe");
  for (let i = 0; i < 128; i++) {
    const z = -32 + (i + pick(i)) * 0.42;
    const side = i % 2 ? 1 : -1;
    const center = brook(z);
    let lo = 0,
      hi = 2;
    if (field.surface(center + side * hi, z).y < 0) continue;
    for (let j = 0; j < 5; j++) {
      const m = (lo + hi) / 2;
      if (field.surface(center + side * m, z).y < 0) lo = m;
      else hi = m;
    }
    const x = center + hi * side,
      y = field.surface(x, z).y;
    if (trailDistance(x, z) < 1.9) continue;
    const cold = z < -19;
    const w = 0.17 + pick(i, 1) * 0.37;
    const bank = cold ? "#c9e2f4" : "#688358";
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2;
      const corner = (t) => [
        x + w * 0.84 * Math.cos(t),
        -0.07,
        z + w * Math.sin(t),
      ];
      kit.quad(
        bank,
        [
          [x, y + 0.54 * w, z],
          corner(a),
          corner(a + Math.PI / 4),
          corner(a + Math.PI / 2),
        ],
        undefined,
        [1.24, 0.69, 0.51, 0.81],
      );
    }
    if (cold || pick(i, 2) < 0.37) continue;
    for (let k = -2; k <= 2; k++) {
      const a = k * 0.05,
        h = 0.25 + 0.47 * pick(i, k + 7);
      const u = x + 0.16 * side;
      kit.quad(
        "#789754",
        [
          [u + a, 0, z],
          [u + a - 0.028, 0.23, z - 0.05],
          [u + a * 2.7, h, z + a],
          [u + a + 0.026, 0.21, z],
        ],
        undefined,
        [0.43, 1, 1.54, 0.76],
      );
    }
  }
}

export function groves(kit, land) {
  const { layer, field, climateAt, lotDistance } = land;
  cirque(kit, layer);
  riverbank(kit, land);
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
        slope > 1.3 ||
        Math.hypot(x - greatTree.x, z - greatTree.z) < 3.4
      )
        return;
      const { biome } = climateAt(x, z);
      const stone = biome === "alpine" || biome === "tundra" || y < 0.22;
      if (stone && r < 0.16) {
        const w = Math.min(0.18 + 3.5 * r, (d - 1.34) / 0.65);
        const point = (i, f, h) => {
          const a = (i * Math.PI) / 3 + r * 23;
          return [x + w * f * Math.sin(a), y + w * h, z + w * f * Math.cos(a)];
        };
        const edge = (i) =>
          point(i, 0.55, 0.13 + 0.075 * Math.sin(2 * (i % 6) + x));
        const top = point(1, 0.14, 0.37);
        for (let i = 0; i < 6; i++) {
          const flint = biome === "alpine" ? "#7f889d" : "#736c64";
          kit.quad(
            flint,
            [
              edge(i),
              edge(i + 1),
              point(i + 1, 0.65, -0.34),
              point(i, 0.65, -0.34),
            ],
            undefined,
            0.8 + 0.23 * Math.sin(i + x),
          );
          if (i % 2 === 0)
            kit.quad(
              biome === "alpine" ? "#e2f2ff" : "#a4a876",
              [top, edge(i), edge(i + 1), edge(i + 2)],
              undefined,
              [1.04, 0.87, 0.72, 0.83],
            );
        }
        return;
      }
      if (biome === "alpine") return;
      if (
        r < 0.105 ||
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
        const h = Math.min((y < 0.22 ? 0.58 : 0.28) * r, d - 1.34);
        const color =
          biome === "tundra"
            ? "#bf6545"
            : biome === "meadow"
              ? "#85a337"
              : "#578536";
        for (const side of [-1, 0, 1]) {
          const a = side * 2.07 + 13 * r;
          const vx = 0.92 * h * Math.cos(a),
            vz = 0.8 * h * Math.sin(a);
          const foot = [x, y - 0.042, z];
          const tip = [
            x + vx,
            y + h * (0.88 + 0.32 * Math.cos(2 * a + x)),
            z + vz,
          ];
          const leaf = (k) => [
            x + 0.42 * vx + k * vz,
            y + 0.48 * h,
            z + 0.42 * vz - k * vx,
          ];
          kit.quad(
            color,
            [foot, leaf(-0.23), tip, leaf(0.18)],
            undefined,
            [0.47, 1, 1.6, 0.76],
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
