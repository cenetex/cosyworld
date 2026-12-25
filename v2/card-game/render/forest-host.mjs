import { add, spline, steps, turned, unit } from "./supple-mesh.mjs";
import { boxy, brow, browMark, ear, eye } from "./forest-face.mjs";
import { limbOf } from "./rest-life.mjs";

const sides = [-1, 1];
const fur = "#dfa77f", light = "#efc49c", pink = "#e08c80";
const hair = "#5b3730", hairLight = "#7d4c38", hairDark = "#41262a";
const wool = "#35599a", woolDark = "#264278";
const mustard = "#cb8a30", mustardDark = "#a96a28", linen = "#dccbae", linenDark = "#bda98d";
const leather = "#6f4230", leatherDark = "#4d2e28", brass = "#d5a24a";

function skirt(g, [y0, y1], [r0, r1], folds, depth, shift, tint, drape = 0.86, n = 48) {
  const radius = (t, a) => r0 + (r1 - r0) * t ** 0.8 + depth * t * Math.cos(folds * a + shift + 0.6 * Math.sin(3 * a)) + 0.4 * depth * t ** 4 * Math.cos(2 * folds * a);
  const point = (t, a, lift = 0) => [(radius(t, a) + lift) * Math.sin(a), y0 + (y1 - y0) * t, (radius(t, a) + lift) * drape * Math.cos(a)];
  g.skin(steps(5, (t) => Array.from({ length: n }, (_, j) => point(t, j * 2 * Math.PI / n))), tint);
  return point;
}

function scarf(g, y, asleep) {
  for (const [dy, rx, rz, w, h, tilt, turn] of [[0, 0.15, 0.135, 0.05, 0.047, 0.16, 0], [0.058, 0.128, 0.118, 0.045, 0.044, 0.06, 1.7]]) {
    g.skin(steps(24, (t) => {
      const a = t * 2 * Math.PI;
      return Array.from({ length: 12 }, (_, j) => {
        const b = j * Math.PI / 6, ridge = 1 + 0.13 * Math.cos(3 * b + 4 * a + turn);
        const out = w * ridge * Math.cos(b);
        return [(rx + out) * Math.sin(a), y + dy + h * ridge * Math.sin(b) - tilt * 0.24 * Math.cos(a) + 0.008 * Math.sin(3 * a + turn), (rz + out) * Math.cos(a)];
      });
    }), (_, v) => (Math.floor(v * 12) % 4 === 3 ? woolDark : wool));
  }
  g.ball([0.07, y - 0.025, 0.178], [0.052, 0.045, 0.036], wool, [0.2, 0.3, 0.2], 12);
  const drop = asleep ? 0.2 : 0.34;
  for (const [x, z, long, wide] of [[0.11, 0.2, drop, 0.056], [0.05, 0.205, drop * 0.7, 0.05]]) {
    const path = [[0.07, y - 0.03, 0.185], [x, y - 0.13, z], [x + 0.03, y - long * 0.7, z - 0.01], [x + 0.045, y - long, z + 0.008]];
    g.loft(path.map((p, i) => [...p, wide * [0.6, 0.95, 1, 1.1][i], 0.017]), (u, v, i) => (i > 8 && i % 3 === 0 ? "#6e92c4" : wool), { n: 10, rows: 12, hint: [0, 0, 1], shape: (a) => 1 + 0.1 * Math.cos(4 * a) });
    for (let i = 0; i < 5; i++) {
      const fx = x + 0.045 + (i - 2) * wide * 0.44;
      g.lock([[fx, y - long, z + 0.008], [fx + 0.004, y - long - 0.035, z + 0.012], [fx + 0.012 * (i - 2), y - long - 0.07, z + 0.012]], 0.011, i % 2 ? woolDark : wool, { n: 4, rows: 2, flat: 0.8 });
    }
  }
}

function head(g, center, asleep) {
  const at = (x, y, z) => add(center, [x, y, z]);
  const front = brow(center, [0.2, 0.187, 0.182]);
  g.ball(center, [0.2, 0.187, 0.182], (u, v) => (u < 0.5 && (v < 0.17 || v > 0.83) ? light : fur), [], 24);
  g.ball(at(0, -0.066, 0.142), [0.084, 0.054, 0.072], light, [-0.1, 0, 0], 16);
  g.ball(at(0, -0.04, 0.213), [0.021, 0.015, 0.014], "#c25f62", [], 10);
  for (const s of sides) {
    g.on(limbOf.eyes, () => eye(g, front, s, { x: 0.083, y: 0.014, w: 0.046, h: 0.056, slant: 0.03, iris: "#d9822f", deep: "#7a3722", iw: 0.74, tall: 1.02, gaze: -0.08, asleep }));
    browMark(g, front, s, [[0.044, 0.108, 0.003], [0.07, 0.113, 0.008], [0.105, 0.102, 0.008], [0.136, 0.078, 0.002]], hairDark);
    g.line([at(0, -0.066, 0.217), at(s * 0.014, -0.084, 0.211), at(s * 0.044, -0.082, 0.202), at(s * 0.068, -0.058, 0.19)], "#6a2f2f", 1.9);
    for (let j = 0; j < 2; j++)
      g.line([at(s * 0.075, -0.058 - j * 0.014, 0.19), at(s * 0.15, -0.054 - j * 0.03, 0.19), at(s * 0.225, -0.036 - j * 0.05, 0.15)], "#f3dcc0", 1.1);
    const blush = Array.from({ length: 12 }, (_, i) => front(s * 0.128 + 0.03 * Math.cos(i * Math.PI / 6), -0.05 + 0.015 * Math.sin(i * Math.PI / 6), 0.0014).p);
    g.decal(blush, [0.4 * s, 0, 0.9], "#e58d74", 6);
    g.on(s < 0 ? limbOf.earRight : limbOf.earLeft, () =>
      ear(g, at(s * 0.2, 0.148, -0.03), [0.122, 0.128], [-0.08, s * 0.42, -s * 0.2], fur, pink, { turned }));
  }
  g.on(limbOf.mouth, () => g.ball(at(0, -0.086, 0.182), [0.032, 0.031, 0.024], "#7b2c34", [], 10, { tag: 3 }));
  g.ball(at(0, 0.036, -0.042), [0.216, 0.196, 0.186], hair, [], 20);
  const lock = (points, w, k, options) => g.lock(points.map((p) => at(...p)), w, k, { n: 7, rows: 7, flat: 0.5, ...options });
  for (const [points, w, k] of [
    [[[0.03, 0.222, 0.04], [-0.07, 0.205, 0.13], [-0.15, 0.125, 0.145], [-0.19, 0.03, 0.115]], 0.062, hair],
    [[[0.04, 0.224, 0.04], [0.1, 0.2, 0.125], [0.165, 0.13, 0.125], [0.197, 0.02, 0.105]], 0.058, hair],
    [[[0.0, 0.226, 0.05], [-0.03, 0.2, 0.15], [-0.075, 0.135, 0.187], [-0.112, 0.082, 0.172]], 0.045, hairLight],
    [[[0.04, 0.224, 0.05], [0.055, 0.195, 0.15], [0.03, 0.14, 0.185], [-0.012, 0.075, 0.197]], 0.04, hairLight],
    [[[0.05, 0.22, 0.04], [0.095, 0.19, 0.14], [0.11, 0.135, 0.17], [0.09, 0.09, 0.182]], 0.034, hair],
    [[[0.0, 0.215, 0.0], [-0.04, 0.27, 0.02], [-0.09, 0.268, 0.05], [-0.115, 0.235, 0.06]], 0.03, hairLight],
  ]) lock(points, w, k);
  const long = asleep ? 0.4 : 0.54;
  for (const s of sides) for (let j = 0; j < 5; j++) {
    const phase = j * 1.7 + (s > 0 ? 0.6 : 0), reach = 0.05 + 0.006 * j, depth = 0.075 - 0.058 * j;
    const path = steps(9, (t) => [
      s * (0.178 - 0.012 * j + 0.085 * t ** 0.8 * (1.15 - 0.6 * j / 4) + reach * t ** 0.5 * Math.cos(t * 12.5 + phase)),
      0.1 - (long + 0.05 * Math.sin(j * 2.3)) * t,
      depth - 0.05 * t + reach * t ** 0.5 * Math.sin(t * 12.5 + phase)]);
    lock(path, 0.05 + 0.005 * (j % 2), j === 0 ? hairLight : j % 2 ? hair : hairDark, { rows: 17, n: 6, flat: 0.75, root: 0.9, swell: 0.55 });
  }
  for (let j = -1; j <= 1; j++) {
    const path = steps(8, (t) => [0.08 * j + 0.055 * t ** 0.5 * Math.cos(12 * t + 2 * j), 0.08 - (long + 0.09) * t, -0.17 - 0.06 * Math.sin(t * 2.6) + 0.045 * t * Math.sin(12 * t + 2 * j)]);
    lock(path, 0.078, j ? hairDark : hair, { rows: 14, n: 6, flat: 0.62, root: 0.9, swell: 0.5 });
  }
  const knot = at(-0.215, 0.03, 0.075);
  for (const [dx, dy, dz, w] of [[0.05, 0.1, 0.05, 0.052], [-0.105, 0.045, 0.02, 0.055], [0.015, -0.16, 0.05, 0.034], [-0.065, -0.15, 0.03, 0.03]])
    g.lock([knot, add(knot, [dx * 0.6, dy * 0.6, dz + 0.02]), add(knot, [dx, dy, dz])], w, dy > 0 ? "#4a74b8" : wool, { n: 6, rows: 5, flat: 0.5, swell: 0.7, root: 0.3 });
  g.ball(add(knot, [-0.008, 0, 0.018]), [0.026, 0.028, 0.026], woolDark, [], 8);
}

function pouch(g, [x, y, z], yaw, size) {
  const at = turned([0, yaw, 0]), p = (a, b, c) => add([x, y, z], at([a * size, b * size, c * size]));
  g.loft([[...p(0, -0.075, 0), 0.062 * size, 0.034 * size], [...p(0, 0.02, 0), 0.07 * size, 0.04 * size], [...p(0, 0.06, 0), 0.062 * size, 0.034 * size]], leather, { n: 12, rows: 3, hint: at([0, 0, 1]), shape: boxy, blunt: [0.25, 0.25] });
  g.loft([[...p(0, 0.075, 0.002), 0.066 * size, 0.042 * size], [...p(0, 0.012, 0.006), 0.068 * size, 0.046 * size]], leatherDark, { n: 12, rows: 2, hint: at([0, 0, 1]), shape: boxy, blunt: [0.2, 0.1] });
  g.ball(p(0, 0.012, 0.055), [0.011, 0.012, 0.008], brass, [0, yaw, 0], 8);
}

export function rati(g, asleep) {
  const waist = asleep ? 0.35 : 0.84, lean = asleep ? 0.03 : 0;
  const up = (x, y, z) => [x, waist + y, z + lean];
  if (!asleep) for (const s of sides) {
    const toe = turned([0, s * 0.2, 0]), foot = (x, y, z) => add([s * 0.088, 0, 0.005], toe([x, y, z]));
    g.loft([[...foot(0, 0.4, 0), 0.05], [...foot(0, 0.25, 0), 0.046]], light, { n: 10, rows: 3 });
    g.loft([[...foot(0, 0.3, 0), 0.051], [...foot(0, 0.235, 0), 0.066], [...foot(0, 0.2, 0), 0.062]], "#d9cbb4", { n: 14, rows: 4, shape: (a) => 1 + 0.05 * Math.cos(7 * a) });
    g.loft([[...foot(0, 0.205, -0.004), 0.066, 0.07], [...foot(0, 0.15, -0.004), 0.058, 0.064], [...foot(0, 0.09, 0.008), 0.06, 0.076]], leather, { n: 14, rows: 6 });
    g.ball(foot(0, 0.062, 0.05), [0.066, 0.052, 0.118], leather, [0.05, s * 0.2, 0], 16);
    g.loft([[...foot(0, 0.0205, -0.055), 0.058, 0.02], [...foot(0, 0.0205, 0.05), 0.071, 0.02], [...foot(0, 0.0205, 0.12), 0.057, 0.02]], leatherDark, { n: 12, rows: 6, shape: (a) => Math.min(1.12, boxy(a)) });
    for (let j = 0; j < 4; j++) {
      const y = 0.116 + j * 0.024, z = 0.082 - j * 0.0065;
      g.line([foot(-0.024, y - 0.005, z - 0.004), foot(0, y + 0.006, z + 0.002), foot(0.024, y - 0.005, z - 0.004)], "#c49a6c", 1.7);
    }
  }
  const hem = asleep ? 0.02 : 0.365;
  if (!asleep) {
    skirt(g, [0.5, 0.335], [0.2, 0.312], 15, 0.012, 0, "#e2d6bf");
    skirt(g, [waist - 0.16, hem], [0.2, 0.36], 11, 0.022, 0.4, mustardDark);
  } else skirt(g, [waist - 0.09, hem], [0.2, 0.47], 11, 0.028, 0.4, mustardDark);
  const cloth = skirt(g, [waist + 0.005, asleep ? 0.09 : 0.485], [0.124, asleep ? 0.4 : 0.31], 9, 0.02, 0.2, mustard);
  const edge = (a) => 1 - 0.32 * Math.abs(a / 0.98) ** 2.6;
  const front = (t, a, lift) => { const p = cloth(t, a, lift); return p; };
  g.skin(steps(6, (t) => steps(18, (u) => front((asleep ? 0.94 : 0.92) * t * edge(1.96 * (u - 0.5)), 1.96 * (u - 0.5), 0.012))), linen, { wrap: false });
  g.skin([0, 0.4, 1].map((t) => steps(54, (u) => {
    const a = 1.96 * (u - 0.5), k = (asleep ? 0.94 : 0.92) * edge(a);
    return front(k + 0.13 * t, a * (1 + 0.05 * t), 0.013 + t * (0.016 + 0.01 * Math.cos(u * 88)));
  })), "#e6d8be", { wrap: false });
  const chest = [[-0.02, 0.125, 0.105], [0.08, 0.13, 0.11], [0.19, 0.152, 0.118], [0.26, 0.128, 0.098], [0.32, 0.062, 0.058]];
  g.loft(chest.map(([y, x, z]) => [...up(0, y, 0), x, z]), mustard, { n: 20, rows: 10 });
  const swell = (y) => { const i = chest.findIndex(([h]) => h > y), [a, b] = [chest[i - 1], chest[i]], t = (y - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  g.skin(steps(5, (t) => steps(8, (u) => {
    const y = 0.005 + 0.215 * t, [w, d] = swell(y), x = (u - 0.5) * (0.2 - 0.05 * t);
    return up(x, y, d * Math.sqrt(1 - (x / w) ** 2) + 0.009);
  })), linen, { wrap: false });
  g.loft(steps(20, (t) => t).map((t) => { const a = t * 2 * Math.PI; return [...up(0.137 * Math.sin(a), 0.004 - 0.012 * Math.cos(a), 0.12 * Math.cos(a)), 0.017, 0.01]; }), leather, { n: 6, rows: 28, blunt: [0, 0] });
  g.ball(up(0.0, -0.008, 0.13), [0.024, 0.02, 0.008], brass, [], 8);
  pouch(g, up(-0.17, -0.09, 0.1), -0.9, 1.05);
  pouch(g, up(0.178, -0.085, 0.08), 1.05, 1.15);
  for (let j = 0; j < 4; j++) {
    const x = 0.165 + 0.018 * j, z = 0.1 - 0.02 * j, top = 0.055 + 0.018 * (j % 2);
    g.lock([up(x, -0.05, z), up(x + 0.004 * j, top - 0.03, z + 0.006), up(x + 0.008 * j, top + 0.03, z + 0.01)], 0.012, j % 2 ? "#9a83c9" : "#8268b4", { n: 5, rows: 4, flat: 0.9, root: 0.2, swell: 0.7 });
  }
  for (const s of sides) {
    const shoulder = up(s * 0.128, 0.235, 0), elbow = up(s * 0.235, asleep ? 0.06 : 0.055, 0.045), wrist = up(s * 0.092, 0.035, 0.205), palm = up(s * 0.05, 0.035, 0.238);
    g.on(limbOf.arms, () => {
      g.loft([[...shoulder, 0.055, 0.062], [...add(shoulder, [s * 0.055, -0.07, 0.005]), 0.076, 0.078], [...add(elbow, [-s * 0.002, 0.012, 0]), 0.075, 0.078], [...add(elbow, [-s * 0.055, -0.022, 0.06]), 0.066, 0.07]], mustard, { n: 14, rows: 12, hint: [0, 0, 1], shape: (a, t) => 1 + 0.05 * Math.sin(3 * a + 7 * t) });
      const cuff = add(elbow, [-s * 0.058, -0.022, 0.064]);
      g.loft([[...cuff, 0.068], [...add(cuff, [-s * 0.026, 0.002, 0.028]), 0.066]], mustardDark, { n: 14, rows: 2, blunt: [0.3, 0.15] });
      g.loft([[...cuff, 0.04], [...wrist, 0.029], [...palm, 0.031]], fur, { n: 10, rows: 6 });
      g.ball(palm, [0.036, 0.027, 0.034], light, [0.2, 0, s * 0.3], 12);
      for (let j = 0; j < 4; j++)
        g.loft([[...add(palm, [s * (0.016 - 0.013 * j), 0.004 - 0.005 * j, 0.022]), 0.0115], [...add(palm, [s * (0.004 - 0.015 * j), -0.008 - 0.005 * j, 0.044]), 0.0105], [...add(palm, [-s * (0.012 + 0.012 * j), -0.02 - 0.004 * j, 0.04]), 0.008]], light, { n: 7, rows: 4 });
      g.loft([[...add(palm, [-s * 0.012, 0.018, 0.0]), 0.013], [...add(palm, [-s * 0.036, 0.024, 0.024]), 0.01]], light, { n: 7, rows: 3 });
    });
    g.loft([[...up(s * 0.066, 0.21, 0.115), 0.014, 0.006], [...up(s * 0.082, 0.285, 0.062), 0.014, 0.006], [...up(s * 0.08, 0.25, -0.08), 0.014, 0.006], [...up(s * 0.03, 0.02, -0.118), 0.014, 0.006]], linenDark, { n: 6, rows: 10, hint: unit([0, 0.2, 1]) });
  }
  g.on(limbOf.tail, () => {
    const path = asleep
      ? [[0.12, 0.05, -0.3], [0.4, 0.03, -0.32], [0.56, 0.03, -0.02], [0.44, 0.03, 0.3], [0.24, 0.03, 0.44], [0.12, 0.03, 0.42]]
      : [[0.08, 0.5, -0.18], [0.22, 0.32, -0.3], [0.44, 0.25, -0.33], [0.57, 0.4, -0.27], [0.53, 0.63, -0.22], [0.48, 0.82, -0.2], [0.58, 0.95, -0.17], [0.67, 0.87, -0.15], [0.63, 0.79, -0.14]];
    const tail = spline(path, 28);
    g.loft(tail.map((p, i) => [...p, 0.024 - 0.015 * i / 28]), pink, { n: 8, rows: 28 });
  });
  scarf(g, waist + 0.31, asleep);
  g.on(limbOf.head, () => head(g, up(0, 0.525, asleep ? 0.05 : 0.015), asleep));
  return {
    grip: asleep ? up(0.04, 0.04, 0.27) : up(0, 0.03, 0.285),
    life: {
      asleep, shift: 1.7, sway: 0.14, pace: 1.1, head: asleep ? [0.34, 0, 0.2] : [0.02, 0, 0.05],
      joints: {
        head: [...up(0, 0.34, 0), 0], tail: [0.1, asleep ? 0.05 : 0.42, -0.2, 0.7], eyes: [...up(0, 0.53, 0.02), 0],
        earLeft: [...up(0.16, 0.62, -0.02), 0], earRight: [...up(-0.16, 0.62, -0.02), 0], mouth: [...up(0, 0.44, 0.19), 0], arms: [...up(0, 0.235, 0), 0.2],
      },
    },
  };
}
