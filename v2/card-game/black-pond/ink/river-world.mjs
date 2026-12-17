import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const tau = 2 * Math.PI;
const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const ink = "#17182c", basalt = "#434566", jade = "#478391", mint = "#96f9dd";
const gold = "#dfaf61", bone = "#e8dbbb", plum = "#573952";
const sides = [-1, 1];

function crossing({ block, quad, turn, stroke }, far) {
  const sign = far ? -1 : 1;
  const offset = far ? 1.85 : 0.42;
  const hull = (t, s, h) => {
    const u = 2 * t - 1;
    return [
      sign * (offset + u * (2.37 + 0.26 * h)),
      0.24 + 0.54 * h + (0.37 + 0.41 * h) * u ** 6,
      -4.38 + 0.63 * u + s * (0.42 + 0.27 * h) * Math.sin(Math.PI * t),
    ];
  };
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const p = (j, h) => hull((i + j) / 24, s, h);
      quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), i % 2 ? "#683e44" : "#724645");
      quad(p(0, 0), p(1, 0), hull((i + 1) / 24, 0, 0), hull(i / 24, 0, 0), ink);
      if (i % 3 === 0) stroke([p(0, 0), p(0, 1)], ink, 2);
    }
    for (const h of [0.27, 0.87, 1])
      stroke(line(34, (t) => hull(t, s, h + 0.017)), h === 1 ? gold : ink, 2.6);
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    block(...hull(t, 0, 0.84), 0.19, 0.07, Math.sin(Math.PI * t) * 1.19, ink, "#a67953");
  }
  const post = [sign * 2.28, 1.07, -2.04];
  turn(post[0], 0.48, post[2], [[0, 0.13], [0.76, 0.1], [0.79, 0]], [ink, plum, basalt], 8);
  stroke([hull(1, 0, 1), [sign * (offset + 2.14), 0.99, -2.51], post], gold, 3.2);
  for (let j = 0; j < 3; j++)
    stroke(line(12, (t) => [post[0] + 0.119 * Math.cos(t * tau), 1 + 0.045 * j, post[2] + 0.12 * Math.sin(t * tau)]), gold, 1.8);
  stroke([hull(0.36, -1, 1), hull(0.53, 1, 1), [sign * (offset + 0.64), 0.32, -2.41]], "#bc8a55", 6);
}

function beacon({ turn, triangle, stroke, roll }, x, z, h) {
  const r = 0.28;
  turn(
    x,
    0.23,
    z,
    [
      [0, 0.32],
      [0.47, 0.31],
      [0.56, 0.18],
      [h - 0.24, 0.13],
      [h - 0.02, 0.37],
      [h + 0.07, 0.38, gold],
      [h + 0.2, 0.38],
      [h + 0.2, 0, ink],
    ],
    [basalt, ink, "#786175", jade],
    10,
  );
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, u = x + r * Math.cos(a), v = z + r * Math.sin(a);
    const tip = [x + 0.19 * Math.sin(a), h + 0.66 + roll() * 0.54, z];
    triangle([u, h + 0.43, v], [u - 0.21, h + 0.43, v + 0.04], tip, i % 2 ? mint : "#43bdbc", 4);
    stroke([tip, [tip[0] + 0.03, tip[1] + 0.1, z]], mint, 1.25);
  }
}

function lightLine(triangle, points, width, tint = mint, tag = 4) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    const du = b[1]-a[1], dv = a[0]-b[0], w = width / Math.hypot(du,dv);
    const edge = ([x,y,z],s) => [x+s*du*w, y+s*dv*w, z];
    triangle(edge(a,-1), edge(a,1), edge(b,1), tint, tag);
    triangle(edge(a,-1), edge(b,1), edge(b,-1), tint, tag);
  }
}

function willow({ triangle, quad, stroke, roll }, x, z, size, shine) {
  const side = x < 0 ? 1 : -1;
  const p = (u, v, d) => [x + u * size * side, .27 + v * size, z + d * size];
  const trunk = (t, w) => p(.64 * t - .34 * Math.sin(4 * t) + w * (.29 - t * .2), 3.86 * t, .11 * t);
  for (let i = 0; i < 10; i++) {
    const a = i / 10, b = a + .1;
    for (const s of sides)
      quad(trunk(a, 0), trunk(a, s), trunk(b, s), trunk(b, 0), s < 0 ? ink : "#644159", 8);
  }
  stroke(line(15, t => trunk(t, .87)), "#688a86", 2);
  for (let i = 0; i < 7; i++) {
    const h = 2.2 + 2.4 * Math.sin((i + .4) * .4), reach = i * .59 - 1.38;
    const d = .54 * Math.cos(4 * i);
    const fork = trunk(.45 + .06 * i, 0);
    const bow = p(.54 + (reach - .54) * .43, h - .17, d * .7);
    const crown = p(reach, h, d);
    triangle(fork, bow, [bow[0], bow[1] + .22, bow[2]], ink);
    triangle(crown, bow, [bow[0], bow[1] + .22, bow[2]], ink);
    for (let j = 0; j < 11; j++) {
      const u = (j - 5) * .136;
      const v = h - .13 - .86 * u * u + .34 * roll();
      const end = j === 2 ? .05 : v * (.18 + .68 * roll());
      const depth = d + .42 * roll();
      const strand = (t, dx = 0) =>
        p(reach + u + dx + .14 * Math.sin(3.8 * t + i) * t, v + t * (end - v), depth + .13 * t);
      const tint = ["#204455", "#2b766d", "#284360", "#376d77"][j % 4];
      triangle(crown, strand(0, -.15), strand(.49), tint, 2);
      triangle(strand(0, -.13), strand(0, .13), strand(1), tint, 2);
      stroke(line(6, t => strand(t)), shine ? "#58caba" : "#42777e", 2.1);
      if (!shine && j !== 2) continue;
      if (shine && j%2 === 0) lightLine(triangle,line(5,t => strand(.15 + .85*t)),.013,"#34d9dd",10);
      for (let k = shine ? 2 : 5; k <= 5; k++) {
        const t = k / 6, w = k % 2 ? -.095 : .095;
        triangle(strand(t), strand(t + .025, w), strand(t + .15), k === 5 ? "#caffca" : "#55ecdd", 10);
      }
      if (j === 2) {
        const [a,, b] = strand(1);
        stroke(line(14, t => [a + .42 * Math.sin(tau*t), .3, b + .14 * Math.cos(tau*t)]), mint, 2.4);
      }
    }
  }
}

function threshold({ block, triangle, frieze, column, stroke }, x, z, scale, gate = false, far = false) {
  const p = (u, v, d = 0) => [x + u * scale, 0.24 + v * scale, z + d * scale];
  for (let j = 0; j < 4; j++)
    block(...p(0, 0.18 * j), (5 - j * 0.35) * scale, 0.18 * scale, (3 - j * 0.42) * scale, basalt, bone, ink);
  for (const s of sides) {
    const height = gate ? 1.18 + .32 * s : 3.04;
    column(...p(1.29 * s, 0.72), height * scale, 0.23 * scale);
    if (gate || far) {
      const base = 1.29 * s;
      lightLine(triangle,[p(base,.78,.39), p(base,1.28,.32), p(base + .17*s,1.28,.32),
        p(base + .17*s,3.82,.42), p(base,3.82,.42)],.021);
      if (gate) {
        for (const offset of [-.2, 0, .2]) {
          const at = (v, w) => p(base + offset + w, v, .28 - Math.abs(offset));
          const h = .72 + height;
          triangle(at(h, -.022), at(h, .022), at(3.78, 0), mint, 4);
          triangle(at(3.78, 0), at(3.78, .026), at(h, .022), "#52c9bf", 4);
        }
        block(...p(base, 3.53), .64, .21, .64, basalt, bone, jade);
        continue;
      }
    }
    block(...p(1.33 * s, 0.72, -0.37), 0.66 * scale, 3.04 * scale, 0.38 * scale, basalt);
    for (let j = 0; j < 3; j++)
      block(...p(s * (0.92 - 0.14 * j), 0.72, -0.65 - 0.36 * j), 0.16 * scale, 3 * scale, 0.35 * scale, jade);
  }
  if (!gate) frieze(...p(0, 3.76), 3.89 * scale, scale);
  else {
    for (const y of [3.75, 4.12])
      lightLine(triangle,[p(-2.03,y,.42), p(2.03,y,.42)],.022);
    lightLine(triangle,[p(-1.96, 3.81, .4), ...Array.from({ length: 10 }, (_, i) =>
      [[0,.24],[.28,.24],[.28,.08],[.12,.08],[.12,.16],[.2,.16],[.2,0],[.39,0]]
        .map(([u,v]) => p(-1.96 + i * .39 + u, 3.81 + v, .4))).flat()], .011, "#46dfec");
  }
  for (let i = 0; i < 18; i++) {
    const a = i / 9 - 1, b = (i + 1) / 9 - 1;
    const ray = (t) => p(t, 3.76, -1.12);
    if (gate) {
      if (!i) {
        triangle(ray(-1), ray(1), p(0, 3.72, -1.12), mint, 4);
        triangle(p(-1, .61, -1.12), p(1, .61, -1.12), p(0, .66, -1.12), mint, 4);
      }
      for (const s of sides) {
        const star = p(s * (.04 + (i * .37) % .91), .65 + (i * 1.13 + s + 1) % 3.05, -1.12);
        const [u, v, d] = star;
        triangle([u - .017, v, d], [u + .017, v, d], [u, v + .056, d], mint, 4);
      }
      continue;
    }
    triangle(p(0, 0.65, -1.12), ray(a), ray(b), ["#679cb1", "#6496ae", "#6aa6af"][i % 3], 4);
    for (const s of sides)
      triangle(
        p(0, 0.65, -1.12),
        p(s, 0.61 + 1.575 * (a + 1), -1.12),
        p(s, 0.61 + 1.575 * (b + 1), -1.12),
        i % 3 ? "#91c7cb" : "#87bfc7",
        4,
      );
  }
  const roof = [p(-2.14, 4.13, 0.35), p(0, 4.99, 0.35), p(2.14, 4.13, 0.35)];
  if (!gate) triangle(...roof, plum);
  if (gate) lightLine(triangle,roof,.024);
  if (far) lightLine(triangle,[p(-1.95,3.8,.42),p(1.95,3.8,.42)],.018);
  stroke(roof, gate || far ? mint : gold, 3);
  for (let i = -6; i <= 6; i++) {
    const u = i * 0.21;
    stroke([p(u - 0.07, 4.19, 0.38), p(u, 4.69 - Math.abs(u) * 0.31, 0.38), p(u + 0.07, 4.19, 0.38)], gold, 1.89);
  }
  stroke([p(-1.67, 4.21, 0.39), p(0, 4.84, 0.39), p(1.67, 4.21, 0.39)], bone, 1.8);
}

function reedFringe({ triangle, stroke, roll }, marsh, meadow, clear) {
  for (let i = 0; i < (marsh ? 112 : 52); i++) {
    const sign = i % 2 ? 1 : -1;
    const x = sign * (clear + roll() * 5.9), z = -2.42 - roll() * (marsh ? 5 : 2.4);
    const height = (marsh ? 1.72 : meadow ? 0.58 : 0.85) * (0.46 + roll());
    for (let j = 0; j < 6; j++) {
      const dx = (roll() - 0.5) * 0.93;
      const base = [x + dx * 0.39, 0.26, z + j * 0.06];
      const tip = [x + dx + height * 0.22, 0.4 + height * (0.44 + roll() * 0.61), base[2] + 0.13];
      const mid = [base[0] + dx * 0.36, 0.21 + tip[1] * 0.54, base[2] + 0.17];
      const edge = [mid[0] + 0.078, mid[1], mid[2]];
      triangle(base, mid, edge, "#225050", 2);
      triangle(mid, edge, tip, j % 2 ? "#8cba7e" : "#377d71", 2);
      stroke([base, mid, tip], j % 2 ? "#345768" : "#82ba9b", 1.17);
      if (j !== 1) continue;
      const [u, v, w] = tip;
      if (meadow) {
        for (let k = 0; k < 6; k++) {
          const petal = (a) => [u + 0.091 * Math.cos(a), v + 0.094 * Math.sin(a), w + 0.055];
          triangle(tip, petal((k * tau) / 6), petal(((k + 0.72) * tau) / 6), k % 2 ? bone : "#ffeccd", 4);
        }
      } else {
        stroke([mid, tip, [u + 0.052, v + 0.18, w], [u + 0.084, v + 0.24, w]], "#95856b", 3.6);
      }
    }
  }
}

function meadowSteps({ block, tree, turn, stroke, roll, triangle }) {
  for (let j = 0; j < 4; j++)
    block(-1.8, 0.28 + 0.22 * j, -4.7, 4.7 - 0.55 * j, 0.22, 4.94 - j * 0.68, basalt, "#cbbda1", ink);
  tree(-1.97, 1.16, -4.7, 1.22);
  for (let i = 0; i < 126; i++) {
    const x = -1.6 + (roll() - 0.5) * 6.8, y = 1.2 + roll() * 3.34, z = -3.8 + roll() * 1.3;
    triangle([x, y, z], [x + 0.021, y + 0.032, z + 0.014], [x + 0.036, y, z], i % 3 ? bone : mint, 4);
  }
  for (let j = 0; j < 24; j++) {
    const x = -0.23 + j * 0.187, z = -2.54 - roll() * 0.38;
    const end = [x + 0.04, 0.72 + roll() * 0.47, z];
    stroke([[x, 0.31, z], [x - 0.04, 0.61, z], end], "#6f9e66", 2.14);
    for (let k = 0; k < 5; k++) {
      const petal = (t) => [end[0] + 0.126 * Math.cos(t), end[1] + 0.122 * Math.sin(t), z + 0.043];
      triangle(end, petal((tau * k) / 5), petal((tau * (k + 0.63)) / 5), k % 2 ? bone : "#fbe2c4", 4);
    }
  }
  turn(
    -1.11,
    0.72,
    -2.99,
    [
      [0, 0.135],
      [0.05, 0.126],
      [0.09, 0.058],
      [0.12, 0.062],
      [0.21, 0.19],
      [0.25, 0.205, gold],
      [0.25, 0.178],
      [0.15, 0, ink],
    ],
    [bone, "#e49155", "#ce7150"],
  );
}

function tracks({ triangle, stroke, roll }, reeds) {
  for (let j = 0; j < 10; j++) {
    const x = 0.42 + Math.sin(0.45 * j) * 0.46 + (j % 2 ? 0.09 : -0.09);
    const z = 1.57 - j * 0.38;
    const stain = (a, w, l) => [x + w * 0.059 * Math.sin(a), 0.6508, z + l + 0.11 * Math.cos(a)];
    const heel = (sign) => [x + sign * 0.042, 0.6508, z + 0.136];
    triangle(stain(0, 1, 0), heel(-1), heel(1), ink);
    for (let k = 0; k < 8; k++) triangle([x, 0.6508, z], stain((k * tau) / 8, 1, 0), stain(((k + 1) * tau) / 8, 1, 0), ink);
    stroke([stain(2, 0.7, 0.052), stain(1.4, 0.7, 0), stain(0.6, 0.75, 0.022)], reeds ? jade : gold, 1.35);
  }
  if (!reeds) return;
  for (let i = 0; i < 54; i++) {
    const x = (roll() - 0.5) * 9, y = 0.72 + roll() * 2.1, z = -3.11 - roll() * 3.4, r = 0.016 + roll() * 0.045;
    const c = i % 3 ? mint : "#fff9a7";
    triangle([x - r, y, z], [x, y + r, z], [x + r, y, z], c, 4);
    triangle([x - r, y, z], [x, y - r, z], [x + r, y, z], c, 4);
    if (i % 4 === 0)
      stroke([[x, y - 2 * r, z], [x, y, z], [x, y + 2 * r, z]], c, 1.31);
  }
}

function mirrorBank({ triangle, quad }, random, depth, door, willowX) {
  const reach = [1.25, 2.24, 3.62, 4.92][depth];
  const water = (x,z) => [x,.65068,z];
  for (let i=0; i<144; i++) {
    const t = random(i,0);
    const z = -2.23 + t * reach;
    const x = (i%3 ? willowX : door) * (1 - .21*t) + (random(i,1)-.5)*2.6;
    const w = .028 + random(i,2)**2*.39;
    const k = i%3 ? "#347d88" : depth < 2 ? "#827570" : "#648aad";
    const light = random(i,3) > .96 - .06*depth;
    if (Math.abs(x-.42) < .64 && depth>=2) continue;
    triangle(water(x-w,z),water(x+w,z-.016),water(x,z+.026+.045*random(i,6)),
      light ? (i%3 ? "#52bdc7" : "#bddfd6") : k, light ? 4 : 6);
  }
  for (let i=0; i<depth*65+15; i++) {
    const x = (random(i,17)-.5)*9.4, z = -2.24+random(i,18)*reach;
    const r = .009 + .024 * random(i,19)**3;
    if (Math.abs(x-.42) < .64 && depth>=2) continue;
    quad(water(x-r,z),water(x,z-.067),water(x+r,z),water(x,z+.042),
      i%5 ? "#6695b8" : "#efcb83", 4);
    if (i%7===0) triangle(water(x-.08,z),water(x+.08,z),water(x,z+.022), "#a1e5ef", 4);
  }
  if (depth < 2) return;
  for (const [u,v] of [[-2.7,.37],[1.92,-.4],[3.44,1.24]]) {
    for (let j=0;j<3;j++) {
      const radius = .22 + j*.18;
      const point = (t,d) => water(u+(radius+d)*Math.cos(t),v+(radius+d)*Math.sin(t));
      for (let k=0;k<22;k++) {
        if (k%7===0) continue;
        const a = k*tau/22, b = (k+1)*tau/22;
        quad(point(a,0),point(a,.019),point(b,.019),point(b,0), j===0 ? "#589ca4" : "#40668a", 4);
      }
    }
  }
}

function riverMoths({triangle}, random, x) {
  for (let i=0;i<17;i++) {
    const u = x+(random(i,2)-.5)*2.46, y=.99 + random(i,3)**2 * 1.56;
    const z = -2.9-random(i,4)*1.64, r = .034 + random(i,5)*.046;
    const wing = .18 + .64 * random(i,6);
    for (const s of sides)
      triangle([u,y,z], [u+s*r,y+r*(wing+.26*s),z-.023],
        [u+.61*s*r,y+r*(.25*s-.14),z+.02], i%3 ? mint : "#f6c989",12);
  }
}

export function riverWorld(g, { id, seed }) {
  const art = atelier(g, samples(seed, id)("crossing"));
  const { block, stone, stroke, triangle, roll } = art;
  const far = id === "greek-aether-bank";
  const landing = id === "greek-underworld", reeds = id === "greek-aether-reeds";
  const gate = id === "greek-aether", meadow = id === "greek-aether-asphodel";
  block(0, 0, -13, 54, 0.28, 26, ink, "#235369");
  const rocks = ["#393854", "#484a6c", "#678499", "#242844"];
  for (let i = 0; i < 12; i++) {
    const x = (i % 2 ? -1 : 1) * (4.2 + roll() * 2.8), z = -4.6 - roll() * 2.3;
    stone(x, 0, z, 1.07, .42 + roll() * .89, 1.1, rocks, 0, true);
  }
  for (let i = 0; i < 230; i++) {
    const x = roll() * 20 - 10, z = -2.37 - roll() * 14, w = 0.18 + roll() * 0.84;
    const c = Math.abs(x - 0.95) < roll() * 1.7 ? mint : i % 4 ? jade : basalt;
    triangle([x, 0.286, z], [x + w, 0.286, z + 0.053], [x - 0.11, 0.286, z + 0.07], c, 6);
    if (i % 2)
      stroke([[x, 0.29, z], [x + w, 0.29, z + 0.053]], c, 1.31);
  }
  for (let i = 0; i < 120; i++) {
    const z = -2.46 - roll() * 8.5, x = (far ? 2.31 : 0.7) + (roll() - 0.5) * 2.22;
    const c = i % 4 ? "#4b9eb0" : "#91d8ce";
    stroke([[x, 0.296, z], [x + 0.12, 0.295, z + 0.026], [x + 0.12 + roll() * 0.61, 0.296, z + 0.03]], c, 1.67);
  }
  const depth = landing ? 0 : far ? 1 : gate ? 2 : 3;
  riverPortico(atelier(g,samples(seed,id)("threshold")),depth,meadow);
  const tones = [
    ["#586083", "#4e5272", "#676585"], ["#79879f", "#8084a4", "#829daa"],
    ["#303e63", "#323450", "#423968"], ["#1b274b", "#1d2c46", "#252449"],
  ][depth];
  for (let j = 0; j < 9; j++)
    for (let i = -8; i <= 8; i++) {
      const x = (i + 0.5 * (j % 2)) * 1.36, z = -1.9 + 0.74 * j;
      block(x, 0.08, z, 1.36, 0.57, 0.74, basalt, tones[Math.floor(roll() * 3)], ink, depth > 1 ? 6 : 0);
      stroke([[x - 0.67, 0.652, z - 0.36], [x + 0.14, 0.653, z - 0.35], [x + 0.67, 0.652, z - 0.36]], jade, 1.06);
    }
  for (let i = 0; i < 90; i++) {
    const x = roll() * 11 - 5.5, z = roll() * 4.6 - 2.18;
    const w = 0.035 + roll() * 0.32;
    triangle([x, 0.6505, z], [x + w * 0.31, 0.6505, z - 0.036], [x + w, 0.6505, z + 0.02], tones[i % 3]);
  }
  const willowX = far || meadow ? 3.42 : -3.2;
  mirrorBank(art,samples(seed,id)("reflections"),depth, far ? 2.25 : gate ? -1.17 : 1.18,willowX);
  riverMoths(art,samples(seed,id)("moths"),willowX);
  if (landing || gate) willow(art, gate ? -5.34 : -5.92, -6.88, gate ? .92 : 1.12, gate);
  if (far) willow(art, 6.26, -7.55, 1.09, true);
  if (landing || far) {
    crossing(art, far);
    const x = far ? 1.95 : 0.25;
    for (let i = 0; i < 7; i++) {
      const z = -2.21 + i * 0.74;
      for (const s of sides) {
        const edge = (t, w) => [x + s * (0.87 + w) - (i + t) * x * 0.141, 0.6509, z + 0.74 * t];
        art.quad(edge(0.02, 0), edge(0.98, 0), edge(0.98, 0.07), edge(0.02, 0.07), "#737b87", 6);
        stroke([edge(0.04, 0.015), edge(0.5, 0.014), edge(0.96, 0.015)], i % 2 ? jade : "#99bdbc", 1.22);
        for (let j = 0; j < 4; j++) {
          const t = j * 0.25 + 0.12;
          stroke([edge(t - 0.105, 0.11), edge(t, 0.21), edge(t + 0.105, 0.11)], "#849aaa", 1.32);
        }
      }
    }
  }
  if (landing) {
    for (const s of sides) beacon(art, 2.43 * s, -6.34, 2.63);
    threshold(art, 1.18, -14, 0.82);
  }
  if (far || gate) {
    const x = far ? 2.25 : -1.17;
    threshold(art, x, far ? -7.2 : -4.57, far ? 1.02 : 0.97, gate, far);
    if (far)
      for (let j = 0; j < 6; j++) block(1.97 + j * 0.05, 0.26, -2.48 - j * 0.61, 1.55, 0.39, 0.59, basalt, "#b8bdb9", ink);
  }
  if (meadow) {
    meadowSteps(art);
    for (let i = 0; i < 4; i++) {
      const ripple = t => [3.24 + 2.91 * (2*t - 1), .3,
        -3.37 - i * .29 - 3.1 * Math.abs(t - .5) + .1 * Math.sin(t * 51)];
      for (let j=0;j<27;j++) {
        const [x,y,z]=ripple(j/27);
        triangle([x,y,z], [x-.04,y,z+.19], ripple((j+1)/27), i % 2 ? jade : mint, 4);
      }
    }
    willow(art, 5.87, -7.5, 1.03, true);
  }
  if (reeds) {
    for (let i = 0; i < 16; i++) {
      const x = -4.3 - roll()*3.81, z = -3.84 - roll()*1.64;
      const h = 1.7 + roll() * 2.84;
      lightLine(triangle,[[x,.3,z],[x,h,z]],.016,"#59f4e0");
      stroke([[x, .3, z], [x, .3, z + 4.1]], mint, 2.6);
      for (let j = 0; j < 5; j++) {
        const v = h * (1 - j * .09);
        triangle([x, v, z], [x, v - .58, z], [x + (j % 2 ? 1 : -1) * (.34 + .12 * j), v - .67, z], ink);
      }
    }
  }
  if (gate || reeds) tracks(art, reeds);
  reedFringe(art, reeds, meadow, reeds ? 0.86 : meadow ? 0.34 : gate ? 1.81 : 3.24);
}

function riverPortico({block,quad,triangle,stroke,roll},depth,meadow) {
  const side=depth===2?-1:1;
  const x=side*(depth===3&&!meadow?1.19:2.23);
  const z=depth===3&&!meadow?-2.94:depth===2?-2.26:-2.18;
  const stone=depth<2;
  const foot=(u,y,d)=>[x+side*u,y,z+d];
  if(stone) {
    block(x,.65,z,.86,.48,.85,plum,bone,ink);
    block(x,1.13,z,.57,2.25,.53,basalt,gold,plum);
    for(const h of [1.21,3.19]) block(x,h,z,.69,.17,.64,gold,bone,ink);
    block(x,3.38,z,1.15,.28,.91,plum,gold);
    block(x+side*.86,3.66,z,3.54,.41,1.02,basalt,bone,ink);
    block(x+side*.92,.65,z,1.32,.51,.41,basalt,bone,ink);
  } else {
    lightLine(triangle,[foot(-.46,3.38,.18),foot(-.46,3.53,.18),
      foot(2.12,3.53,.18),foot(2.12,3.38,.18)],.019,"#8cfbf0");
  }
  const rim=stone?.251:.21;
  for(const s of sides) {
    const seam=[foot(s*rim,3.43,.28),foot(s*rim,depth===3?2.69:1.18,.28)];
    if(depth<3) seam.push(foot(s*.39,1.18,.31),foot(s*.39,.66,.36));
    lightLine(triangle,seam,depth===0?.009:.018,depth===0?jade:mint);
  }
  for(let i=0;i<5;i++) {
    const reach=(depth<3 ? 1.43 : 1.89)-.32*i,dy=.33*roll(),d=-.31*i;
    const bow=t=>foot(.34-reach*t,3.47+dy+.34*Math.sin(t*3.98),d+.34*t);
    const b=bow(.42);
    triangle(bow(0),bow(1),[b[0],b[1]+.17,b[2]],ink);
    for(let j=0;j<7;j++) {
      const [a,h,c]=bow(.49+j*.081);
      const drop=Math.min(2.87,.33+roll()*1.63+.78*(i/4)) * (i<2 && j>3 ? .54 : 1);
      const end=[a+.076,h-drop,c];
      triangle([a-.11,h,c],[a+.11,h,c],end,j%2?"#2a6167":"#143549",2);
      const stem=line(6,t=>[a+.08*t*Math.cos(t*6),h-drop*t,c+.017*t]);
      stroke(stem,j%2?jade:mint,1.72);
      if(depth && j%2 && i>0) lightLine(triangle,stem,.009,"#52d9cc",10);
      for(let k=1;k<=5;k++) {
        const [u,v,w]=stem[k];
        triangle(stem[k],[u+(k%2?.061:-.07),v-.04,w+.01],stem[k+1],k%2 && i>0 ? mint : jade,10);
      }
    }
  }
  for(let i=0;i<15;i++) {
    const p=(u,v)=>[x+side*u,.6508,z+.18*i+v];
    quad(p(-.42,0),p(.42,0),p(.42,.147),p(-.42,.147),i%3?ink:basalt,6);
    quad(p(-.42,0),p(-.38,0),p(-.38,.17),p(-.42,.17),i%4?jade:mint,4);
  }
}
