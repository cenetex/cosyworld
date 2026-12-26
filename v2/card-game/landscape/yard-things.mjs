import { brass, chance, darkOak, flat, iron, leaf, leafDark, oak, paleOak, plaster, stone } from "./yard-kit.mjs";
import { foliage } from "../shore-materials.mjs";
import { slates } from "./yard-house.mjs";

const ivy = foliage("#22332d");
const glints = [
  [-12.34, -7.5, .28, 1.5, 3.6], [-10.94, -7.0, .18, 1.35, 3.4], [-9.46, -6.95, .15, 2, 4.8],
  [-12.65, -6.1, .16, 1.5, 3.6], [-14.05, -8.2, .24, .9, 4], [-15.0, -10.4, .24, .7, 4], [-7.5, -6.9, .16, .4, 2],
];

function wet(x, z, open) {
  let glow = 0;
  for (const [sx, sz, width, power, reach] of glints) {
    const depth = z - sz;
    if (depth < -.6 || depth > reach) continue;
    const across = (x - sx - .05 * Math.sin(z * 9 + sx)) / width;
    if (across > 2.4 || across < -2.4) continue;
    const ripple = .62 + .38 * Math.sin(z * 17 + Math.sin(x * 6) * 2 + sx * 3);
    glow += power * Math.exp(-across * across) * (1 - Math.max(0, depth) / reach) * ripple;
  }
  for (const [name, sx] of [["parlour", -10.94], ["kitchen", -9.35]]) {
    const depth = z + 6.98;
    if (!open[name] || depth < -.7 || depth > 2.5) continue;
    const spread = .42 + Math.max(0, depth) * .26;
    const across = Math.abs(x - sx) / spread;
    glow += 1.05 * Math.max(0, Math.min(1, 1.5 - across)) * (1 - Math.max(0, depth) / 2.5);
  }
  return Math.min(1.8, glow);
}

export function flagstones({ quad }, { left, right, back, front, floor }, open) {
  const colors = ["#2f3043", "#363443", "#2a2d3d", "#3a3641", "#2e3444"];
  const lay = (from, to, start, end, wide, deep, seed, fine) => {
    const rows = Math.ceil((end - start) / deep);
    const line = j => start + (end - start) * j / rows +
      (j > 0 && j < rows ? (chance(j, seed + 40) - .5) * deep * .34 : 0);
    const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
    const paint = (color, points, light) => {
      const pigments = points.map(([x, , z]) => {
        const g = wet(x, z, open);
        return [light * (1 + 2.5 * g), light * (1 + 1.22 * g), light * (1 + .14 * g)];
      });
      quad(color, points, flat, 1, undefined, pigments);
    };
    const split = (color, [a, b, c, d], light, across, along) => {
      const at = (u, v) => mix(mix(a, b, u), mix(d, c, u), v);
      for (let i = 0; i < across; i++)
        for (let j = 0; j < along; j++)
          paint(color, [at(i / across, j / along), at((i + 1) / across, j / along),
            at((i + 1) / across, (j + 1) / along), at(i / across, (j + 1) / along)], light);
    };
    for (let j = 0; j < rows; j++) {
      let cut = from, slant = 0;
      for (let i = 0; cut < to - .01; i++) {
        let next = cut + wide * (.62 + .8 * chance(i, seed + j));
        if (next > to - wide * .45) next = to;
        const lean = next < to ? (chance(i, seed + 60 + j) - .5) * .09 : 0;
        const ring = [[cut - slant, floor, line(j)], [next - lean, floor, line(j)],
          [next + lean, floor, line(j + 1)], [cut + slant, floor, line(j + 1)]];
        cut = next;
        slant = lean;
        const centre = mix(mix(ring[0], ring[1], .5), mix(ring[3], ring[2], .5), .5);
        const inner = ring.map(p => {
          const d = Math.hypot(centre[0] - p[0], centre[2] - p[2]);
          return mix(p, centre, Math.min(.2, .017 / d));
        });
        const k = .82 + .36 * chance(i, seed + 80 + j);
        const color = colors[Math.floor(chance(i + 3, seed + 120 + j) * colors.length)];
        const [across, along] = fine(centre);
        split(color, inner, k, across, along);
        for (let e = 0; e < 4; e++) {
          const n = (e + 1) % 4;
          split(chance(i + e, seed + 160 + j) > .84 ? "#27332a" : "#1c1b26",
            [ring[e], ring[n], inner[n], inner[e]], 1, e % 2 ? 1 : across, 1);
        }
      }
    }
  };
  const fine = ([x, , z]) => x > -13.4 && x < -8.4 && z < -3.4 ? [3, 2] : z < .3 ? [2, 1] : [1, 1];
  lay(-16.8, right, back, front, .66, .5, 600, fine);
  lay(-16.8, -12.98, -15.4, back, .8, .7, 800, () => [2, 1]);
}

function logs(tools, from, to, bottom, rows, z) {
  const { quad, disc } = tools;
  for (let j = 0; j < rows; j++) {
    const r = .088;
    for (let x = from + r + (j % 2) * r, i = 0; x < to - r; x += r * (1.82 + .3 * chance(i, 790 + j)), i++) {
      if (j === rows - 1 && chance(i, 760) > .55) continue;
      const s = r * (.68 + .42 * chance(i, 700 + j)), y = bottom + r + j * r * 1.7 + (chance(i, 780 + j) - .5) * .03;
      const d = z + .13 * chance(i, 720 + j), k = .48 + .5 * chance(i, 740 + j);
      for (let e = 0; e < 7; e++) {
        const a = e * Math.PI * 2 / 7, b = a + Math.PI * 2 / 7;
        quad("#33211f", [[x + s * Math.sin(a), y + s * Math.cos(a), d], [x + s * Math.sin(b), y + s * Math.cos(b), d],
          [x + s * Math.sin(b), y + s * Math.cos(b), d - .3], [x + s * Math.sin(a), y + s * Math.cos(a), d - .3]], flat, k * (1 + .3 * Math.cos(a)));
      }
      disc("#4a2f26", x, y, d + .001, s, 8, k);
      disc("#8a5c3c", x, y, d + .004, s * .82, 8, k);
      disc("#5e3d2b", x + s * .12, y - s * .08, d + .007, s * .3, 6, k);
    }
  }
}

function shed(tools) {
  const { quad, box, beam, face } = tools;
  const back = -7.96, front = -7.05, a = -8.2, b = -5.86;
  const height = x => 2.72 - .2 * (x - a);
  for (let x = a, i = 0; x < b - .02; x += .2, i++) {
    const w = Math.min(.188, b - x);
    quad(darkOak, [[x, height(x), back], [x + w, height(x + w), back], [x + w, .322, back], [x, .322, back]], [0, 1, 1, 0], .72 + .26 * chance(i, 650));
  }
  for (const x of [a + .08, -6.98, b - .06]) {
    box(stone, [x, .38, front], [.2, .12, .2], flat);
    box(oak, [x, (height(x) + .4) / 2, front], [.11, height(x) - .42, .11]);
    beam(oak, [x, height(x) - .42, front], [x + .3, height(x + .3) - .1, front], .065);
  }
  beam(oak, [a, height(a) - .07, front], [b + .12, height(b + .12) - .07, front], .13, undefined, 1.1);
  const roofAt = (x, z, lift = 0) => [x, height(x) + .02 + lift, z];
  quad("#2b2737", [roofAt(a, back), roofAt(b + .2, back), roofAt(b + .2, front + .22), roofAt(a, front + .22)], flat);
  for (let j = 0; j < 9; j++) {
    const x = a + j * .28, y = x + .3;
    quad(j % 2 ? "#4a4766" : "#565170", [roofAt(x, back, .03), roofAt(y, back, .03), roofAt(y, front + .25, .075), roofAt(x, front + .25, .075)], flat);
    quad("#2a2740", [roofAt(y, back, .03), roofAt(y, back, 0), roofAt(y, front + .25, .04), roofAt(y, front + .25, .075)], flat);
  }
  beam("#8c6044", roofAt(a, front + .26, .02), roofAt(b + .26, front + .26, .02), .075);
  for (let x = a, i = 0; x < b + .2; x += .17, i++)
    face("#3f3c58", x, x + .155, height(x + .08) - .09 - .012 * (i % 2), height(x + .08) + .06, front + .27, .85 + .4 * chance(i, 660));
  logs(tools, -8.08, -7.05, .72, 7, -7.42);
  box(oak, [-7.56, .69, -7.36], [1.08, .05, .46]);
  for (const x of [-8.02, -7.56, -7.1]) box(darkOak, [x, .5, -7.25], [.07, .35, .07]);
  logs(tools, -8.05, -7.15, .34, 2, -7.5);
  logs(tools, -6.85, -5.95, 1.55, 3, -7.65);
  box(oak, [-6.4, 1.5, -7.7], [1.05, .06, .42]);
  crate(tools, -7.5, .322, -6.78, .46, .42);
  crate(tools, -6.5, .322, -7.3, .62, .56);
  for (const x of [-7.3, -6.99]) beam(paleOak, [x - .12, .33, -6.55], [x + .1, 1.95, -7.0], .05);
  for (let i = 1; i < 6; i++) {
    const t = i / 6.3;
    beam(paleOak, [-7.42 + .22 * t, .33 + 1.62 * t, -6.55 - .45 * t], [-7.11 + .22 * t, .33 + 1.62 * t, -6.55 - .45 * t], .036);
  }
  face(iron, -7.36, -7.24, 1.86, 2.04, back + .012);
}

function crate({ box }, x, y, z, w, h) {
  box(darkOak, [x, y + h / 2, z], [w, h, w * .8], undefined, 1.2);
  for (const level of [.05, h - .05]) box(oak, [x, y + level, z], [w + .035, .07, w * .8 + .035], undefined, 1.1);
  for (const s of [-1, 1]) box(oak, [x + s * (w / 2 - .035), y + h / 2, z + w * .41], [.07, h, .02], undefined, 1.15);
}

function wateringCan({ cylinder, beam, disc }) {
  const x = -8.62, z = -7.16, tin = "#5b677c";
  cylinder(tin, [x, .322, z], .27, .13, .11, flat, .95, 10);
  cylinder("#76849a", [x, .59, z], .018, .115, .115, flat, .8, 10);
  beam(tin, [x - .1, .4, z + .02], [x - .31, .66, z + .06], .036);
  disc("#76849a", x - .325, .678, z + .1, .044, 8);
  for (const [a, b] of [[[-.08, .6], [-.02, .73]], [[-.02, .73], [.1, .71]], [[.1, .71], [.15, .56]], [[.15, .56], [.11, .42]]])
    beam(tin, [x + a[0], a[1], z], [x + b[0], b[1], z], .024);
}

function barrel({ cylinder, disc }, x, z, size = 1) {
  const bands = [[0, .21, .26], [.26, .26, .26], [.52, .26, .21]];
  for (const [y, a, b] of bands)
    cylinder(oak, [x, .322 + y * size, z], .26 * size, a * size, b * size, undefined, 1, 12);
  for (const [y, r] of [[.07, .228], [.25, .268], [.53, .268], [.71, .228]])
    cylinder(iron, [x, .322 + y * size, z], .035 * size, r * size, r * size, flat, 1.3, 12);
  cylinder(darkOak, [x, .322 + .77 * size, z], .012, .19 * size, .19 * size, undefined, 1.3, 12);
}

function pot({ cylinder, leaves, flowers }, x, z, color, seed, size = 1) {
  cylinder("#8c5240", [x, .322, z], .23 * size, .1 * size, .15 * size, flat, 1, 9);
  cylinder("#a9664b", [x, .322 + .21 * size, z], .045 * size, .165 * size, .165 * size, flat, 1, 9);
  leaves(seed % 2 ? leaf : leafDark, x, .322 + .38 * size, z - .08, [.34 * size, .24 * size, .18], 34, .055 * size, seed);
  flowers(color, x, .322 + .45 * size, z + .02, [.3 * size, .2 * size, .12], 20, .02 * size, seed + 9);
}

export function things(tools) {
  const { box, leaves } = tools;
  shed(tools);
  wateringCan(tools);
  barrel(tools, -8.3, -6.98, .92);
  pot(tools, -11.82, -7.14, "#e6dcc0", 401, 1);
  pot(tools, -12.86, -7.16, "#b990cc", 410, 1.15);
  pot(tools, -10.14, -7.34, "#d9a0a8", 421, .62);
  crate(tools, -13.42, .322, -7.25, .56, .5);
  crate(tools, -13.4, .822, -7.3, .36, .3);
  barrel(tools, -13.5, -8.5, .9);
  pot(tools, -15.3, -5.3, "#e6dcc0", 433, 1.3);
  for (let i = 0; i < 34; i++) {
    const x = [-12.98, -11.5, -10.36, -9.98, -8.78, -8.02, -13.82, -15.6][i % 8] + (chance(i, 450) - .5) * .24;
    const d = i % 8 < 6 ? -7.48 + .1 * chance(i, 451) : -6.2 - 2 * (i % 8 - 6) + .2 * chance(i, 451);
    leaves(leafDark, x, .36, d, [.17, .09, .08], 6, .042, 460 + i);
  }
  box(brass, [-8.62, .56, -7.03], [.02, .02, .02]);
}

export function sideWall(tools) {
  const { side, box, beam, leaves, flowers } = tools;
  const x = -8.5, back = -4.24, front = .08;
  side(darkOak, x, back, front, .322, 2.2, .26);
  for (let z = back + .02, i = 0; z < front - .05; z += .22, i++)
    side(oak, x - .018 - .006 * (i % 2), z, Math.min(front, z + .2), .56, 2.16, .22 + .14 * chance(i, 900));
  side(plaster, x, back, front, 2.2, 3.5, .22);
  for (let z = back, i = 0; z < front - .03; i++) {
    const w = Math.min(front - z, .34 + .3 * chance(i, 910));
    box(stone, [x - .025, .44, z + w / 2], [.09, .24, w - .025], flat, .34 + .18 * chance(i, 911));
    z += w;
  }
  box(darkOak, [x - .03, 2.2, (back + front) / 2], [.1, .11, front - back], undefined, .55);
  box(darkOak, [x - .03, 3.36, (back + front) / 2], [.11, .14, front - back], undefined, .55);
  for (const z of [back + .06, -2.72, -1.34, front - .06]) {
    box(oak, [x - .03, 1.9, z], [.07, 3.1, .13], undefined, .4);
    for (const s of [-1, 1]) {
      if (z + s * .4 < back || z + s * .4 > front) continue;
      beam(darkOak, [x - .03, 2.82, z], [x - .03, 3.3, z + s * .4], .07, undefined, .55);
    }
  }
  for (const [from, to] of [[-2.72, -1.34], [-4.18, -2.72]]) {
    beam(darkOak, [x - .045, .62, from], [x - .045, 2.14, to], .075, undefined, .55);
  }
  for (let i = 0; i < 16; i++) {
    const z = -4.1 + .1 * Math.sin(i * 1.7), y = .5 + i * .18;
    beam("#332a2c", [x - .03, y, z], [x - .03, y + .18, -4.1 + .1 * Math.sin((i + 1) * 1.7)], .022);
    for (let k = 0; k < 11; k++) {
      const px = x - .02 - .05 * chance(k, 940 + i), py = y + .2 * (chance(k, 950 + i) - .5);
      const pz = z + .4 * (chance(k, 960 + i) - .4), s = .034;
      tools.quad(ivy, [[px, py, pz - s], [px - .02, py + s * .7, pz], [px, py, pz + s], [px - .02, py - s * .7, pz]], flat, .8);
    }
  }
  leaves(ivy, x - .2, .42, -3.9, [.16, .2, .3], 30, .06, 970);
  flowers("#b8b0a0", x - .2, .5, -3.95, [.1, .14, .2], 8, .016, 980);
}
