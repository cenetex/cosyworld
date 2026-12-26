import { bark, effects, foliage } from "../shore-materials.mjs";
import { noise } from "./relief.mjs";

const tau = Math.PI * 2;
const flat = [1, 1, 1, 1];

function ridge({ quad }, sample, { z, from, to, step, height, top, foot, teeth, effect = effects.base }) {
  const crest = (x) => height(x) * (0.78 + 0.3 * noise(sample, x / 7, z) + 0.16 * noise(sample, x / 2.1, z + 9));
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const high = rgb(top), low = rgb(foot);
  for (let x = from, i = 0; x < to; x += step, i++) {
    const a = crest(x), b = crest(x + step);
    quad("#ffffff", [[x, a, z], [x + step, b, z], [x + step, -0.1, z], [x, -0.1, z]], undefined, flat, effect,
      [high, high, low, low]);
    if (!teeth) continue;
    for (let k = 0; k < 2; k++) {
      const u = x + step * (k * 0.5 + 0.15 + 0.35 * sample(i, k + 3));
      const base = a + ((b - a) * (u - x)) / step - 0.1;
      const tall = teeth * (0.35 + 0.95 * sample(i, k + 5) ** 2);
      const wide = tall * 0.24;
      const tip = [u, base + tall, z + 0.02];
      quad("#ffffff", [tip, tip, [u + wide, base + tall * 0.2, z + 0.02], [u - wide, base + tall * 0.2, z + 0.02]],
        undefined, flat, effect, [high, high, high, high]);
      quad("#ffffff", [[u - wide * 0.6, base + tall * 0.42, z + 0.03], [u + wide * 0.6, base + tall * 0.42, z + 0.03],
        [u + wide * 1.5, base - 0.05, z + 0.03], [u - wide * 1.5, base - 0.05, z + 0.03]], undefined, flat, effect,
        [high, high, high, high]);
    }
  }
}

export function distance(kit, layer, berth) {
  const sample = layer("pond-ridges");
  const dip = (x, at, wide) => Math.exp(-(((x - at) / wide) ** 2));
  const east = berth ? 8 : 46;
  ridge(kit, sample, {
    z: -30.4, from: -46, to: east, step: 1.2, top: "#46587e", foot: "#6f84a6",
    height: (x) => 5.6 - 3.4 * dip(x, 2.6, 5) + 2.4 * dip(x, -9, 7) + 2 * dip(x, 16, 7),
  });
  ridge(kit, sample, {
    z: -27.2, from: -44, to: east, step: 0.9, top: "#233553", foot: "#465b7b", teeth: 0.95,
    height: (x) => 2.6 - 1.55 * dip(x, 5, 6) + 2.3 * dip(x, -8, 6) + 2.6 * dip(x, 17, 6),
  });
  ridge(kit, sample, {
    z: -22.6, from: -42, to: -1, step: 0.7, top: "#122135", foot: "#2a3d55", teeth: 1.3,
    height: (x) => 2.2 * Math.min(1, Math.max(0, (-1 - x) / 6)),
  });
  if (!berth)
    ridge(kit, sample, {
      z: -22.4, from: 12.5, to: 40, step: 0.7, top: "#111e31", foot: "#263850", teeth: 1.5,
      height: (x) => 3.4 * Math.min(1, Math.max(0, (x - 12.5) / 5)),
    });
}

export function pine({ quad, cylinder }, [x, root, z], h, wide, detail, hue) {
  const sides = detail ? 6 : 4, tiers = detail ? 5 : 3;
  const tones = [["#0f2227", "#172c2e"], ["#12262c", "#1b3234"], ["#0c1c25", "#142532"]][hue % 3];
  if (detail) cylinder(bark.color, [x, root - 0.15, z], h * 0.7, h * 0.024, 0, undefined, 0.55, 4);
  const lean = 0.05 * h * Math.sin(x * 3.1 + z);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = root + h * (0.19 + 0.62 * t), r = h * wide * (1.06 - 0.8 * t) * (i % 2 ? 0.82 : 1.06);
    const apex = [x + lean * (t + 0.12), y + h * ((detail ? 0.24 : 0.33) - 0.05 * t), z];
    const rim = (k) => {
      const j = (k + 2 * sides) % (2 * sides);
      const a = ((j / 2 + i * 0.41) * tau) / sides;
      const point = j % 2 === 0;
      const reach = r * (point ? 1.1 + 0.42 * Math.sin(j * 5 + i * 3 + x) : 0.46);
      return [x + lean * t + Math.cos(a) * reach,
        y - h * (point ? 0.04 + 0.03 * Math.sin(j + i + z) : -0.04), z + Math.sin(a) * reach];
    };
    for (let k = 0; k < sides; k++) {
      const light = 0.82 + 0.26 * Math.max(0, Math.cos(((k + i * 0.41) * tau) / sides - 2.3));
      quad(tones[(k + i) % 2], [apex, rim(2 * k + 1), rim(2 * k), rim(2 * k - 1)],
        [[0.5, 0.02], [1, 0.14], [0.5, 0.2], [0, 0.14]], [light * 1.1, light * 0.85, light, light * 0.85], effects.pine);
    }
  }
}

export function shrub({ quad }, [x, y, z], w, roll) {
  const color = ["#0f2027", "#14272b", "#192c2a"][Math.floor(roll * 3)];
  for (let n = 0; n < 2; n++) {
    const cx = x + w * 0.6 * Math.cos(roll * 9 + n * 2.6), cz = z + w * 0.35 * Math.sin(roll * 9 + n * 2.6);
    const r = w * (0.66 - 0.14 * n), top = [cx, y + w * (0.7 + 0.5 * ((roll * 7 + n) % 1)), cz];
    const rim = (i) => {
      const a = (i * tau) / 8 + roll * 5, d = r * (i % 2 ? 0.55 : 1.2);
      return [cx + d * Math.cos(a), y + w * (i % 2 ? 0.42 : 0.05), cz + d * Math.sin(a)];
    };
    for (let i = 0; i < 4; i++)
      quad(color, [top, rim(2 * i), rim(2 * i + 1), rim(2 * i + 2)], undefined, [1.15, 0.85, 1, 0.85]);
  }
}

function limb(quad, points, from, to, sides = 6) {
  const rings = points.map(([x, y, z], i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const run = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / run, ny = (b[0] - a[0]) / run;
    const r = (from + ((to - from) * i) / (points.length - 1)) / 2;
    return Array.from({ length: sides }, (_, k) => {
      const turn = (k * tau) / sides, knot = r * (1 + 0.16 * Math.sin(k * 2.6 + i * 1.7));
      return [x + nx * knot * Math.cos(turn), y + ny * knot * Math.cos(turn), z + knot * Math.sin(turn)];
    });
  });
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides, light = (k % 2 ? 0.82 : 1) * (0.72 + 0.3 * Math.max(0, Math.sin(((k + 0.5) * tau) / sides)));
      quad(bark, [rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k]], undefined, light);
    }
}

const leaves = ["#28453f", "#35564b", "#47675a", "#203937", "#5b7764"];

export function willow({ quad }, sample) {
  const trunk = [[-4.52, 0.1, 5.75], [-4.34, 0.75, 5.82], [-4.5, 1.5, 5.72], [-4.22, 2.35, 5.76], [-3.9, 3.05, 5.68]];
  limb(quad, trunk, 0.52, 0.28, 8);
  for (const [knee, tip] of [[[-4.12, 0.28, 6.02], [-3.8, 0.1, 6.25]], [[-4.86, 0.26, 5.98], [-5.3, 0.1, 6.1]], [[-4.34, 0.25, 5.38], [-4.2, 0.12, 5.05]]])
    limb(quad, [[-4.46, 0.66, 5.78], knee, tip], 0.24, 0.05, 5);
  const limbs = [
    [[-3.9, 3.05, 5.68], [-3.2, 3.55, 5.55], [-2.35, 3.62, 5.45], [-1.55, 3.4, 5.35], [-0.95, 3.05, 5.3]],
    [[-4.22, 2.35, 5.76], [-3.75, 2.76, 5.95], [-3.15, 2.82, 6.02], [-2.65, 2.62, 6.0]],
    [[-3.9, 3.05, 5.68], [-4.2, 3.9, 5.5], [-3.6, 4.55, 5.35], [-2.6, 4.75, 5.25], [-1.6, 4.55, 5.15]],
    [[-4.5, 1.5, 5.72], [-5.05, 2.3, 5.9], [-5.7, 2.65, 5.95]],
  ];
  let n = 0;
  for (const points of limbs) {
    limb(quad, points, 0.22, 0.05, 5);
    for (let s = 1; s < points.length; s++)
      for (let k = 0; k < 4; k++) {
        n++;
        const t = (k + sample(n, 1)) / 5;
        const [x, y, z] = points[s - 1].map((v, i) => v + (points[s][i] - v) * t);
        const length = 0.45 + 0.85 * sample(n, 2) ** 1.5;
        const out = 0.2 * (sample(n, 3) - 0.35), deep = 0.45 * (sample(n, 4) - 0.5);
        const at = (q) => [x + out * Math.sin(q * 1.7), y + 0.1 * Math.sin(q * 3) - length * q * q * 0.45 - length * q * 0.55,
          z + deep * Math.min(1, q * 2)];
        const color = leaves[Math.floor(sample(n, 5) * 5)];
        for (let q = 0; q < 3; q++) {
          const a = at(q / 3), b = at((q + 1) / 3);
          quad(foliage("#394638"), [a, [a[0] + 0.009, a[1], a[2]], [b[0] + 0.009, b[1], b[2]], b]);
        }
        for (let j = 0; j < 10; j++) {
          const q = (j + 0.6) / 10.5;
          const p = at(q), side = j % 2 ? 1 : -1;
          const size = (0.085 + 0.045 * sample(n, j + 6)) * (1.12 - 0.45 * q);
          quad(foliage(color), [p, [p[0] + side * size * 0.52, p[1] - size * 0.42, p[2] + 0.02],
            [p[0] + side * size * 0.58, p[1] - size * 1.45, p[2]], [p[0] + side * size * 0.05, p[1] - size * 0.72, p[2] - 0.02]],
            undefined, [0.8, 1.05, 1.25, 0.9]);
        }
      }
  }
}

export function cottages({ box, quad, beam }, field) {
  const wood = "#5a3438", roof = "#3b2c46", light = { color: "#ffbc6a", effect: effects.clock };
  for (const [x, z, size] of [[3.4, -17.4, 0.8], [6.1, -18.9, 1.1], [9.1, -18, 0.87], [11.6, -20, 0.76]]) {
    const y = field.surface(x, z).y;
    const at = (u, v, w) => [x + u * size, y + v * size, z + w * size];
    const block = (color, u, v, w, a, b, c) => box(color, at(u, v, w), [a * size, b * size, c * size]);
    block(wood, 0, 0.35, 0, 2.32, 2.21, 1.62);
    block(roof, 0, 0.06, 0, 2.58, 0.27, 1.96);
    block(wood, 0.66, 2, -0.3, 0.33, 1.4, 0.36);
    block(roof, 0.66, 2.69, -0.3, 0.43, 0.16, 0.46);
    for (const d of [-1, 1]) {
      quad(wood, [at(0, 1.44, 0.8), at(1.18 * d, 1.44, 0.8), at(0.04 * d, 2.42, 0.8), at(0, 2.42, 0.8)]);
      quad(roof, [at(0, 2.46, 1.1), at(1.42 * d, 1.26, 1.1), at(1.42 * d, 1.26, -1), at(0, 2.46, -1)]);
      beam("#b56645", at(0, 2.46, 1.1), at(1.42 * d, 1.26, 1.1), 0.098);
      block(light, 0.62 * d, 0.93, 0.825, 0.54, 0.56, 0.05);
      block(wood, 0.62 * d, 0.93, 0.865, 0.064, 0.6, 0.05);
    }
    block(light, 0, 1.76, 0.83, 0.36, 0.34, 0.06);
  }
}

export function depths({ quad }, sample) {
  const drift = 0.7 * (sample(0, 0) - 0.5);
  const spine = (t) => [0.2 + drift + 4.6 * t, 0.9 - 0.55 * Math.sin(Math.PI * (0.1 + 0.8 * t)), -4.2 + 1.4 * t];
  const band = (path, width, color, parts) => {
    for (let i = 0; i < parts; i++) {
      const a = path(i / parts), b = path((i + 1) / parts);
      const u = width(i / parts), v = width((i + 1) / parts);
      quad(color, [[a[0], a[1] - u, a[2]], [b[0], b[1] - v, b[2]], [b[0], b[1] + v, b[2]], [a[0], a[1] + u, a[2]]],
        undefined, flat, effects.reflection);
    }
  };
  band(spine, (t) => 0.012 + 0.06 * Math.sin(Math.PI * t), "#5a8883", 26);
  for (let k = 0; k < 5; k++) {
    const t = 0.08 + 0.21 * k + 0.02 * sample(k, 1);
    const [x, y, z] = spine(t);
    const long = 1.3 + 1.5 * Math.sin(Math.PI * t);
    const rib = (q) => [x - 0.85 * Math.sin(q * 2.1) + 0.2 * q, y + 0.04 + long * q ** 1.35, z + 0.25 * q];
    band(rib, (q) => 0.13 * (1 - q) * Math.sin(Math.PI * t) + 0.016, "#4f7b7b", 9);
    const bead = (q) => [x - 0.13 + 0.26 * q, y - 0.04 - 0.03 * Math.sin(Math.PI * q), z + 0.01];
    band(bead, (q) => 0.07 * Math.sin(Math.PI * q), "#86ad9c", 4);
  }
}
