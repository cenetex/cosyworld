import { add, around, scale, spline, steps, sub, unit } from "./supple-mesh.mjs";
import { brow, browMark, eye } from "./forest-face.mjs";
import { limbOf } from "./rest-life.mjs";

const sides = [-1, 1];

function prickEar(g, base, tip, wide, [outside, inside, tuft], forward) {
  const mid = add(scale(add(base, tip), 0.5), [(tip[0] - base[0]) * 0.18, 0, 0]);
  g.loft([[...base, wide, wide * 0.42], [...mid, wide * 0.78, wide * 0.3], [...tip, 0.003, 0.003]], outside, { n: 10, rows: 6, hint: forward, blunt: [0.3, 0] });
  const near = (p, k, lift) => add(add(base, scale(sub(p, base), k)), scale(forward, lift));
  g.loft([[...near(mid, 0.12, wide * 0.36), wide * 0.6, wide * 0.12], [...near(mid, 0.95, wide * 0.27), wide * 0.48, wide * 0.1], [...near(tip, 0.84, wide * 0.1), 0.002, 0.002]], inside, { n: 8, rows: 5, hint: forward, blunt: [0.3, 0] });
  for (const k of [-0.3, 0.25])
    g.lock([near(base, 1, wide * 0.42), add(near(mid, 0.6, wide * 0.5), [k * wide, 0, 0]), add(near(mid, 1.25, wide * 0.36), [k * wide * 1.3, 0, 0])], wide * 0.24, tuft, { n: 5, rows: 3, hint: forward });
}

function paw(g, [x, y, z], [w, h, d], tint, claw, toes = 4) {
  g.ball([x, y, z], [w, h, d], tint, [0.08, 0, 0], 12);
  for (let j = 0; j < toes; j++) {
    const k = (j - (toes - 1) / 2) / (toes / 2), at = [x + k * w * 0.82, y - h * 0.22, z + d * (0.86 - 0.22 * k * k)];
    g.ball(at, [w * 0.29, h * 0.62, d * 0.36], tint, [0.2, 0, 0], 8);
    if (claw) g.lock([add(at, [0, 0, d * 0.24]), add(at, [0, -h * 0.1, d * 0.42]), add(at, [0, -h * 0.55, d * 0.52])], w * 0.12, claw, { n: 4, rows: 2, flat: 1 });
  }
}

function snooze(g, k, [fur, pale, dark], tail) {
  const ring = (t, r, y) => { const a = 0.6 + t * 5.1; return [r * k * Math.sin(a), y * k, r * k * Math.cos(a)]; };
  g.loft(steps(7, (t) => [...ring(0.05 + 0.62 * t, 0.17, 0.158), (0.1 + 0.055 * Math.sin(Math.PI * (0.15 + 0.7 * t))) * k, (0.105 + 0.05 * Math.sin(Math.PI * (0.15 + 0.7 * t))) * k]), (t, v, i) => (i % 5 === 3 && (v < 0.25 || v > 0.75) ? dark : fur), { n: 16, rows: 18, hint: [0, 1, 0] });
  for (const s of sides) paw(g, [(0.06 + s * 0.05) * k, 0.045 * k, (0.31 + 0.02 * s) * k], [0.042 * k, 0.036 * k, 0.07 * k], pale, null, 3);
  g.on(limbOf.tail, () => tail(steps(10, (t) => ring(0.62 + 0.5 * t, 0.17 + 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.1) * 0.62), 0.1 - 0.035 * t))));
}

const gold = "#dba047", cream = "#ead9b4", amber = "#c07c30", lightRibbon = "#93cbd4", navy = "#2f4a80";

function plume(g, path, width) {
  const tail = spline(path, 26), wide = (t) => width * Math.min(1, 0.42 + 2.1 * t) * Math.cos(Math.max(0, t - 0.55) / 0.45 * Math.PI / 2) ** 0.75;
  g.loft(tail.map((p, i) => [...p, Math.max(0.002, wide(i / 26)), Math.max(0.002, 0.8 * wide(i / 26))]),
    (t, v) => { const c = (v + 1.1 * t + 1) % 1; return c < 0.16 ? cream : c > 0.52 && c < 0.64 ? amber : t > 0.86 ? cream : gold; },
    { n: 12, rows: 28, shape: (a) => 1 + 0.07 * Math.cos(3 * a), twist: 1.3 });
  for (let j = 0; j < 14; j++) {
    const i = 3 + Math.floor(j * 1.35), { ahead, out } = around(tail, i), o = out(j * 2.4), w = wide(i / 26);
    g.lock([add(tail[i], scale(o, w * 0.5)), add(tail[Math.min(26, i + 2)], scale(o, w * 0.98)), add(add(tail[Math.min(26, i + 4)], scale(o, w * 1.02)), scale(ahead, w * 0.3))], w * 0.62, [gold, cream, gold, amber][j % 4], { n: 6, rows: 5, hint: o, flat: 0.5 });
  }
  const ribbon = tail.slice(2, 24).map((p, i) => {
    const t = (i + 2) / 26, w = wide(t) * 1.2 + 0.01;
    return [...add(p, scale(around(tail, i + 2).out(0.9 + 6.5 * t), w)), 0.026 * Math.sin(Math.PI * i / 21) + 0.002, 0.005];
  });
  g.loft(ribbon, lightRibbon, { n: 5, rows: 40, hint: [0, 0, 1], tag: 3, blunt: [0, 0] });
}

function kittenHead(g, center, asleep) {
  const at = (x, y, z) => add(center, [x, y, z]), size = [0.205, 0.176, 0.168], front = brow(center, size);
  g.ball(center, size, (u, v) => {
    const side = Math.min(v, 1 - v);
    if (u < 0.36 && side < 0.2) return cream;
    if (u > 0.62 && (side < 0.035 || (side > 0.09 && side < 0.13))) return amber;
    return side > 0.24 && side < 0.29 && u > 0.35 && u < 0.6 ? amber : gold;
  }, [], 26);
  g.ball(at(0, -0.062, 0.13), [0.071, 0.045, 0.056], cream, [], 14);
  g.ball(at(0, -0.036, 0.184), [0.0165, 0.0115, 0.01], "#d97f78", [], 8);
  g.on(limbOf.mouth, () => g.ball(at(0, -0.079, 0.166), [0.024, 0.026, 0.02], "#8a3038", [], 10, { tag: 3 }));
  for (const s of sides) {
    g.on(limbOf.eyes, () => eye(g, front, s, { x: 0.089, y: 0.012, w: 0.05, h: 0.052, slant: 0.12, iris: "#3fb9b4", deep: "#165d6c", iw: 0.84, tall: 0.98, gaze: -0.06, weight: 0.24, wing: 0.22, glint: "#f2fffb", asleep }));
    g.line([at(0, -0.05, 0.19), at(0, -0.066, 0.186), at(s * 0.018, -0.079, 0.181), at(s * 0.04, -0.072, 0.171), at(s * 0.05, -0.06, 0.163)], "#6b3426", 1.8);
    for (let j = 0; j < 3; j++) g.line([at(s * 0.06, -0.056 - 0.01 * j, 0.168), at(s * 0.17, -0.04 - 0.028 * j, 0.17), at(s * 0.27, 0.0 - 0.05 * j, 0.1)], "#fff0cf", 1.2);
    for (const [y, long, k] of [[0.01, 0.075, gold], [-0.04, 0.09, cream], [-0.085, 0.07, cream]])
      g.lock([at(s * 0.15, y + 0.01, 0.05), at(s * 0.198, y - 0.03, 0.035), at(s * (0.18 + long), y - 0.055, -0.01)], 0.046, k, { n: 6, rows: 4 });
    g.on(s < 0 ? limbOf.earRight : limbOf.earLeft, () =>
      prickEar(g, at(s * 0.112, 0.115, -0.01), at(s * 0.19, 0.325, -0.03), 0.082, [gold, "#dd9385", cream], unit([s * 0.3, 0.05, 1])));
  }
  for (const [points, w, k] of [
    [[[0.0, 0.165, 0.03], [-0.03, 0.22, 0.09], [-0.075, 0.19, 0.15], [-0.07, 0.125, 0.165]], 0.032, gold],
    [[[0.02, 0.165, 0.03], [0.05, 0.215, 0.09], [0.075, 0.175, 0.145], [0.052, 0.125, 0.162]], 0.028, cream],
    [[[0.01, 0.155, 0.0], [0.0, 0.225, 0.0], [0.045, 0.27, 0.01], [0.085, 0.25, 0.03], [0.07, 0.222, 0.04]], 0.03, gold],
    [[[-0.02, 0.155, 0.0], [-0.055, 0.21, 0.0], [-0.06, 0.26, 0.01], [-0.02, 0.285, 0.02], [0.0, 0.262, 0.03]], 0.022, cream],
  ]) g.lock(points.map((p) => at(...p)), w, k, { n: 6, rows: 10, flat: 0.6 });
}

function bell(g, at) {
  g.ball(at, [0.031, 0.031, 0.031], "#e0ab45", [], 12);
  g.ball(add(at, [0, -0.012, 0.024]), [0.005, 0.014, 0.008], "#5e3a24", [], 6);
}

function drift(g, high) {
  g.on(limbOf.ring, () => {
    for (let i = 0; i < 10; i++) {
      const low = i < 3, a = i * 2.4, r = low ? 0.26 + 0.07 * i : 0.4 + 0.08 * Math.sin(i * 5), y = low ? 0.012 : 0.16 + (high - 0.16) * (i - 3) / 6;
      const p = [r * Math.sin(a), y, r * Math.cos(a)], along = [Math.cos(a), low ? 0 : 0.35 * Math.sin(i), -Math.sin(a)];
      g.lock([add(p, scale(along, -0.045)), p, add(p, scale(along, 0.055))], 0.03, ["#c8892f", "#7f9440", "#e0a83f"][i % 3], { n: 5, rows: 4, flat: 0.14, hint: low ? [0, 1, 0] : [0.3, 0.9, 0.2], root: 0.2, swell: 0.45 });
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + 1, r = 0.5 + 0.09 * Math.sin(i * 7);
      g.ball([r * Math.sin(a), 0.1 + high * i / 9, r * Math.cos(a)], Array(3).fill(0.007 + 0.004 * (i % 3)), "#ffe28a", [], 8, { tag: 3 });
    }
  });
}

export function whiskerwind(g, asleep) {
  const sway = { asleep, sway: 0.16, pace: 1.5, orbit: asleep ? 0.12 : 0.3, hover: asleep ? 0.012 : 0.032 };
  if (asleep) {
    snooze(g, 1, [gold, cream, amber], (path) => plume(g, path.map(([x, y, z]) => [x, y + 0.085, z]), 0.09));
    drift(g, 0.6);
    g.on(limbOf.head, () => kittenHead(g, [0.1, 0.27, 0.2], true));
    return {
      grip: [0.02, 0.16, 0.42],
      life: { ...sway, head: [0.3, 0.1, 0.32], joints: { head: [0.1, 0.2, 0.12, 0], tail: [-0.12, 0.1, -0.12, 0.7], ring: [0, 0, 0, 0], eyes: [0.1, 0.27, 0.2, 0], earLeft: [0.21, 0.4, 0.2, 0], earRight: [-0.01, 0.4, 0.2, 0], mouth: [0.1, 0.2, 0.34, 0] } },
    };
  }
  g.loft([[0, 0.5, -0.02, 0.135, 0.13], [0, 0.6, 0, 0.165, 0.158], [0, 0.74, 0.03, 0.145, 0.142], [0, 0.88, 0.045, 0.112, 0.108], [0, 0.98, 0.04, 0.09, 0.09]],
    (t, v, i) => { const side = Math.min(v, 1 - v); return side < 0.13 ? cream : i % 4 === 2 && side > 0.2 && side < 0.46 ? amber : gold; }, { n: 20, rows: 14, hint: [0, 0, 1] });
  for (const s of sides) {
    g.ball([s * 0.115, 0.545, 0.03], [0.075, 0.115, 0.125], gold, [0.5, 0, s * 0.12], 14);
    g.loft([[s * 0.13, 0.47, 0.03, 0.04], [s * 0.125, 0.4, 0.09, 0.036], [s * 0.115, 0.36, 0.15, 0.034]], gold, { n: 10, rows: 5 });
    paw(g, [s * 0.112, 0.345, 0.18], [0.043, 0.038, 0.06], cream, null, 3);
    g.on(limbOf.arms, () => {
      g.loft([[s * 0.085, 0.82, 0.1, 0.058], [s * 0.098, 0.7, 0.17, 0.046], [s * 0.07, 0.615, 0.225, 0.037]], (t, v, i) => (i === 3 || i === 6 ? amber : gold), { n: 11, rows: 8 });
      paw(g, [s * 0.058, 0.59, 0.25], [0.042, 0.04, 0.044], cream, null, 3);
    });
  }
  for (const [x, y, w] of [[0, 0.84, 0.05], [-0.05, 0.86, 0.04], [0.05, 0.86, 0.04], [0, 0.74, 0.045]])
    g.lock([[x, y + 0.04, 0.12], [x * 1.2, y - 0.03, 0.185], [x * 1.1, y - 0.12, 0.175]], w, cream, { n: 6, rows: 4 });
  g.loft(steps(18, (t) => { const a = t * 2 * Math.PI; return [0.115 * Math.sin(a), 0.925 - 0.025 * Math.cos(a), 0.045 + 0.112 * Math.cos(a), 0.026, 0.024]; }), navy, { n: 8, rows: 22, blunt: [0, 0], shape: (a) => 1 + 0.1 * Math.cos(3 * a) });
  bell(g, [0, 0.872, 0.175]);
  g.on(limbOf.tail, () => {
    plume(g, [[0, 0.54, -0.1], [0.14, 0.33, -0.26], [0.42, 0.24, -0.34], [0.7, 0.42, -0.32], [0.77, 0.75, -0.28], [0.6, 1.02, -0.24], [0.36, 1.0, -0.21], [0.32, 0.8, -0.19], [0.47, 0.73, -0.18], [0.54, 0.84, -0.18]], 0.145);
  });
  for (const [side, drop, w] of [[-1, 0.02, 0.045], [-0.7, -0.09, 0.038]])
    g.loft([[side * 0.09, 0.92, -0.04, 0.018, 0.012], [side * 0.22, 0.93 + drop, -0.1, w, 0.009], [side * 0.34, 0.85 + drop, -0.14, w, 0.009], [side * 0.46, 0.87 + drop, -0.16, w * 0.9, 0.009]], (t, v, i) => (i === 9 ? "#d9b255" : navy), { n: 8, rows: 12, hint: [0, 0.3, 1] });
  g.loft([[-0.12, 0.98, -0.08, 0.004], [-0.3, 1.08, -0.12, 0.018], [-0.42, 1.25, -0.1, 0.02], [-0.34, 1.38, -0.08, 0.016], [-0.26, 1.31, -0.07, 0.01], [-0.3, 1.25, -0.07, 0.002]].map(([x, y, z, w]) => [x, y, z, w, 0.004]), lightRibbon, { n: 5, rows: 26, tag: 3, hint: [0, 0, 1] });
  drift(g, 1.3);
  g.on(limbOf.head, () => kittenHead(g, [0, 1.085, 0.07], false));
  return {
    grip: [0, 0.625, 0.315],
    life: { ...sway, head: [-0.1, 0, -0.09], joints: { head: [0, 0.96, 0.04, 0], tail: [0, 0.5, -0.1, 0.8], ring: [0, 0, 0, 0], eyes: [0, 1.097, 0.07, 0], earLeft: [0.11, 1.19, 0.06, 0], earRight: [-0.11, 1.19, 0.06, 0], mouth: [0, 1.0, 0.22, 0], arms: [0, 0.82, 0.1, 0.14] } },
  };
}

const coat = "#4b4b57", coatDark = "#34343f", coatWarm = "#6a6670", pale = "#c9bfb6", paleDark = "#a49a97", claw = "#2a2529";

function wolfHead(g, center, asleep) {
  const at = (x, y, z) => add(center, [x, y, z]), size = [0.178, 0.15, 0.165], front = brow(center, size);
  g.ball(center, size, (u, v) => { const side = Math.min(v, 1 - v); return u < 0.42 && side < 0.33 ? pale : coat; }, [], 20);
  g.loft([[...at(0, -0.018, 0.05), 0.13, 0.108], [...at(0, -0.04, 0.16), 0.09, 0.078], [...at(0, -0.054, 0.25), 0.066, 0.058], [...at(0, -0.056, 0.295), 0.058, 0.05]],
    (t, v) => (Math.min(v, 1 - v) < 0.13 ? coat : pale), { n: 16, rows: 9, blunt: [0, 0.8] });
  g.ball(at(0, -0.02, 0.332), [0.037, 0.027, 0.026], "#1d1a20", [0.2, 0, 0], 12);
  g.ball(at(0, -0.108, 0.19), [0.046, 0.012, 0.088], "#7a2b30", [], 10);
  for (const s of sides) g.lock([at(s * 0.03, -0.098, 0.285), at(s * 0.03, -0.112, 0.287), at(s * 0.029, -0.134, 0.284)], 0.009, "#f1e6d2", { n: 5, rows: 3, flat: 0.8 });
  g.on(limbOf.jaw, () => g.loft([[...at(0, -0.09, 0.1), 0.08, 0.036], [...at(0, -0.114, 0.2), 0.056, 0.026], [...at(0, -0.112, 0.28), 0.04, 0.018]], paleDark, { n: 10, rows: 5 }));
  for (const s of sides) {
    g.on(limbOf.eyes, () => eye(g, front, s, { x: 0.088, y: 0.032, w: 0.041, h: 0.028, slant: 0.36, iris: "#e79a2c", deep: "#7c4116", white: "#e9b04c", iw: 0.6, tall: 1.05, gaze: -0.12, low: 0.72, weight: 0.5, wing: 0.5, glint: "#fff3d0", asleep }));
    browMark(g, front, s, [[0.05, 0.079, 0.008], [0.076, 0.097, 0.019], [0.106, 0.1, 0.016], [0.128, 0.085, 0.004]], pale, 0.004);
    g.line([at(0, -0.047, 0.352), at(0, -0.08, 0.345), at(s * 0.035, -0.095, 0.305), at(s * 0.072, -0.09, 0.2), at(s * 0.1, -0.066, 0.13)], "#2b2027", 2);
    g.on(s < 0 ? limbOf.earRight : limbOf.earLeft, () =>
      prickEar(g, at(s * 0.105, 0.1, -0.03), at(s * 0.155, 0.283, -0.05), 0.072, [coatDark, "#8f7470", pale], unit([s * 0.34, 0.08, 1])));
    for (const [x, y, z, k, w] of [[0.15, 0.06, -0.03, coatDark, 0.075], [0.148, 0.01, 0.01, coatWarm, 0.075], [0.125, -0.03, 0.035, pale, 0.075], [0.09, -0.07, 0.05, pale, 0.07], [0.04, -0.1, 0.05, paleDark, 0.06]])
      g.lock([at(s * x * 0.86, y + 0.03, z + 0.02), at(s * (x + 0.045), y - 0.055, z - 0.005), at(s * (x + 0.05), y - 0.19, z - 0.07)], w, k, { n: 6, rows: 5, hint: unit([s, 0.2, 0.5]), flat: 0.5 });
  }
}

function mane(g, rings) {
  for (const [r, [y, z, w, h, count, long, wide]] of rings.entries()) for (let j = 0; j < count; j++) {
    const a = ((j + 0.5 * (r % 2)) / count) * 2 * Math.PI;
    if (r === rings.length - 1 && Math.cos(a) < -0.5) continue;
    const ahead = unit([0, 0.62, 0.72]), rise = [0, ahead[2], -ahead[1]];
    const out = add(scale([1, 0, 0], Math.sin(a) * w), scale(rise, Math.cos(a) * h)), o = unit(out);
    const p = add([0, y, z], scale(out, 0.86)), below = Math.cos(a) < -0.45;
    const flow = add(scale(ahead, -0.72), [0, -0.55, 0]);
    const wag = 0.025 * Math.sin(j * 2.7 + r);
    g.lock([p, add(add(p, scale(o, 0.055 * long / 0.24)), scale(flow, long * 0.45)), add(add(p, scale(o, 0.045)), add(scale(flow, long), [wag, 0, 0]))],
      wide, below ? (j % 3 ? pale : paleDark) : (r * 2 + j) % 5 === 0 ? coatWarm : (r + j) % 3 ? coat : coatDark, { n: 6, rows: 5, flat: 0.4, hint: o });
  }
}

function brush(g, path, wide) {
  const tail = spline(path, 16), size = (t) => wide * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t) ** 1.15) ** 0.7;
  const tone = (t) => (t > 0.72 ? pale : coat);
  g.loft(tail.map((p, i) => [...p, Math.max(0.004, size(i / 16)), Math.max(0.004, size(i / 16) * 0.92)]), tone, { n: 12, rows: 16 });
  for (let j = 0; j < 14; j++) {
    const i = 2 + Math.floor(j * 0.9), p = tail[i], ahead = unit(sub(tail[i + 1], tail[i - 1])), a = j * 2.4, w = size(i / 16);
    const side = unit([ahead[2], 0, -ahead[0]], [1, 0, 0]), rise = [-side[2] * ahead[1], side[2] * ahead[0] - side[0] * ahead[2], side[0] * ahead[1]];
    const o = add(scale(side, Math.sin(a)), scale(rise, Math.cos(a)));
    g.lock([add(p, scale(o, w * 0.6)), add(add(p, scale(o, w * 1.02)), scale(ahead, w * 0.9)), add(add(p, scale(o, w * 1.0)), scale(ahead, w * 2.2))], w * 0.66, i > 11 ? pale : j % 3 ? coat : coatDark, { n: 5, rows: 4 });
  }
}

export function skull(g, asleep) {
  const { grip, life } = asleep ? curledWolf(g) : standingWolf(g), back = asleep ? 0 : -0.3;
  g.slide(back);
  const slid = ([x, y, z, ...rest]) => [x, y, z + back, ...rest];
  return { grip: slid(grip), life: { ...life, asleep, joints: Object.fromEntries(Object.entries(life.joints).map(([name, at]) => [name, slid(at)])) } };
}

function curledWolf(g) {
  snooze(g, 2.05, [coat, pale, coatDark], (path) => brush(g, path.map(([x, y, z]) => [x, y + 0.05, z]), 0.12));
  for (let j = 0; j < 12; j++) {
    const a = 0.9 + j * 0.27, p = [0.35 * Math.sin(a), 0.5 - 0.02 * (j % 3), 0.35 * Math.cos(a)];
    g.lock([p, add(p, [0.09 * Math.sin(a + 0.7), 0.02, 0.09 * Math.cos(a + 0.7)]), add(p, [0.17 * Math.sin(a + 0.9), -0.09, 0.17 * Math.cos(a + 0.9)])], 0.07, j % 3 ? coatDark : coatWarm, { n: 6, rows: 4 });
  }
  g.on(limbOf.head, () => wolfHead(g, [0.12, 0.32, 0.46], true));
  return {
    grip: [0.1, 0.2, 0.86],
    life: { shift: 3.1, sway: 0.05, pace: 1, head: [0.2, -0.35, 0.16], joints: { head: [0.12, 0.28, 0.36, 0], tail: [-0.2, 0.2, -0.3, 0.8], eyes: [0.12, 0.35, 0.46, 0], earLeft: [0.2, 0.41, 0.43, 0], earRight: [0.04, 0.41, 0.43, 0], mouth: [0.12, 0.24, 0.7, 0], jaw: [0.12, 0.26, 0.55, 0] } },
  };
}

function standingWolf(g) {
  g.loft([[0, 0.88, -0.6, 0.1, 0.12], [0, 0.885, -0.48, 0.17, 0.19], [0, 0.88, -0.26, 0.17, 0.185], [0, 0.86, -0.02, 0.205, 0.235], [0, 0.85, 0.2, 0.235, 0.29], [0, 0.9, 0.37, 0.2, 0.25]],
    (t, v) => { const side = Math.min(v, 1 - v); return side > 0.38 ? pale : side < 0.1 ? coatDark : coat; }, { n: 20, rows: 18 });
  g.loft([[0, 0.95, 0.24, 0.2, 0.25], [0, 1.1, 0.39, 0.18, 0.215], [0, 1.27, 0.51, 0.15, 0.165]], (t, v) => (Math.min(v, 1 - v) > 0.3 ? pale : coat), { n: 16, rows: 8, hint: [0, 1, 0] });
  for (const s of sides) {
    g.on(limbOf.fore, () => {
      g.loft([[s * 0.145, 0.84, 0.25, 0.09, 0.145], [s * 0.168, 0.64, 0.225, 0.08, 0.105], [s * 0.162, 0.45, 0.255, 0.056, 0.066], [s * 0.156, 0.27, 0.27, 0.046, 0.052], [s * 0.152, 0.1, 0.285, 0.052, 0.057]],
        (t, v) => (t > 0.62 || (t > 0.34 && v < 0.5 === s < 0) ? pale : coat), { n: 13, rows: 16, hint: [0, 0, 1] });
      paw(g, [s * 0.152, 0.058, 0.33], [0.071, 0.056, 0.095], pale, claw);
    });
    g.on(limbOf.hind, () => {
      g.loft([[s * 0.1, 0.9, -0.44, 0.085, 0.155], [s * 0.135, 0.7, -0.4, 0.09, 0.145], [s * 0.138, 0.5, -0.43, 0.056, 0.078], [s * 0.132, 0.345, -0.585, 0.043, 0.058], [s * 0.13, 0.2, -0.575, 0.042, 0.047], [s * 0.13, 0.09, -0.55, 0.049, 0.053]],
        (t, v) => (t > 0.66 || (t > 0.42 && v < 0.5 === s < 0) ? pale : coat), { n: 13, rows: 19, hint: [0, 0, 1] });
      paw(g, [s * 0.13, 0.055, -0.505], [0.066, 0.053, 0.09], pale, claw);
    });
    for (const [x, y, z, k, long] of [[0.16, 0.62, 0.15, coat, 0.17], [0.15, 0.72, -0.16, coatWarm, 0.18], [0.17, 0.78, 0.02, coat, 0.2], [0.165, 0.68, -0.5, coat, 0.17], [0.15, 0.55, -0.5, coatDark, 0.14], [0.14, 0.84, -0.3, coatDark, 0.18]])
      g.lock([[s * x, y + 0.06, z + 0.05], [s * (x + 0.035), y, z - long * 0.4], [s * (x + 0.012), y - long * 0.42, z - long]], 0.06, k, { n: 6, rows: 4 });
    g.lock([[s * 0.06, 0.66, 0.1], [s * 0.07, 0.58, 0.02], [s * 0.05, 0.56, -0.1]], 0.05, pale, { n: 6, rows: 4 });
  }
  for (let j = 0; j < 6; j++) g.lock([[0, 1.07 - 0.012 * j, 0.14 - j * 0.12], [0.02 * (j % 2 ? 1 : -1), 1.095 - 0.013 * j, 0.05 - j * 0.12], [0.015, 1.05 - 0.012 * j, -0.12 - j * 0.12]], 0.075, j % 2 ? coatDark : coat, { n: 6, rows: 4 });
  mane(g, [[0.97, 0.26, 0.25, 0.285, 11, 0.36, 0.11], [1.06, 0.35, 0.235, 0.255, 11, 0.34, 0.108], [1.16, 0.43, 0.21, 0.22, 10, 0.3, 0.1], [1.27, 0.5, 0.18, 0.185, 10, 0.27, 0.09]]);
  g.loft(steps(18, (t) => { const a = t * 2 * Math.PI; return [0.188 * Math.sin(a), 1.13 + 0.135 * Math.cos(a), 0.485 - 0.158 * Math.cos(a), 0.012, 0.03]; }), "#6d4128", { n: 6, rows: 24, blunt: [0, 0], hint: [0, 0.6, 0.8] });
  g.loft(steps(8, (t) => { const a = t * 2 * Math.PI; return [0.033 * Math.cos(a), 1.0 + 0.03 * Math.sin(a), 0.657 + 0.012 * Math.sin(a), 0.007]; }), "#d3a24c", { n: 5, rows: 12, blunt: [0, 0] });
  g.on(limbOf.tail, () => brush(g, [[0, 0.94, -0.58], [0.02, 0.87, -0.77], [0.06, 0.64, -0.91], [0.09, 0.4, -0.95], [0.08, 0.2, -1.03]], 0.14));
  g.on(limbOf.head, () => wolfHead(g, [0, 1.36, 0.58], false));
  return {
    grip: [0, 1.265, 0.9],
    life: { shift: 3.1, sway: 0.1, pace: 0.9, head: [0.06, 0.32, 0], joints: { head: [0, 1.22, 0.48, 0], tail: [0, 0.92, -0.6, 0.7], eyes: [0, 1.392, 0.58, 0], earLeft: [0.1, 1.46, 0.55, 0], earRight: [-0.1, 1.46, 0.55, 0], mouth: [0, 1.25, 0.82, 0], jaw: [0, 1.3, 0.67, 0], fore: [0, 0.84, 0.25, 0.3], hind: [0, 0.88, -0.44, 0.3] } },
  };
}
