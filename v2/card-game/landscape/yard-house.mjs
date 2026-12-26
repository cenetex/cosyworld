import { brass, chance, darkOak, flat, iron, leaf, leafDark, oak, paleOak, plaster, stone } from "./yard-kit.mjs";

const z = -7.67, left = -12.98, right = -8.2, sill = .452, plate = 3.24;

function footing({ box }, from, to, depth) {
  for (let x = from, i = 0; x < to - .02; i++) {
    const w = Math.min(to - x, .26 + .24 * chance(i, 40));
    box(stone, [x + w / 2, .405 + .008 * (i % 3), depth], [w - .022, .17 + .016 * (i % 3), .2], flat, .8 + .4 * chance(i, 41));
    x += w;
  }
}

function wainscot({ face }, from, to) {
  face(darkOak, from, to, .47, 1.12, z, .72);
  for (let x = from + .012, i = 0; x < to - .03; x += .128, i++)
    face(oak, x, Math.min(to - .006, x + .112), .5, 1.08, z + .022 + .008 * (i % 2), .72 + .3 * chance(i, Math.round(from * 7)));
}

function brace({ beam }, x, dir, depth) {
  const points = [[x, 2.52], [x + dir * .06, 2.82], [x + dir * .2, 3.03], [x + dir * .46, plate - .04]];
  for (let i = 0; i < 3; i++)
    beam(oak, [...points[i], depth], [...points[i + 1], depth], .085, undefined, .95);
}

function frame(tools) {
  const { box } = tools;
  const d = z + .07;
  for (const x of [left + .06, -11.72, -10.17, -8.28]) {
    box(oak, [x, 1.85, d], [.15, 2.8, .16], undefined, 1);
    box(darkOak, [x, .6, d + .02], [.2, .26, .19]);
    box(darkOak, [x, 3.05, d + .02], [.19, .09, .19]);
  }
  for (const [x, dir] of [[left + .13, 1], [-11.79, -1], [-11.65, 1], [-10.245, -1], [-10.095, 1], [-8.35, -1]])
    brace(tools, x, dir, d);
  box(oak, [(left + right) / 2, plate + .02, d + .01], [right - left, .16, .2], undefined, 1.05);
  for (const [a, b] of [[left, -11.72], [-10.4, -9.93], [-8.77, right]])
    box(darkOak, [(a + b) / 2, 1.13, z + .06], [b - a, .085, .1], undefined, 1.1);
}

function window_(tools) {
  const { box, face, pane, leaves, flowers } = tools;
  const x = -12.34, w = .34, low = 1.3, high = 2.38;
  face(darkOak, x - w - .07, x + w + .07, low - .06, high + .06, z + .012, .8);
  pane(x - w, x + w, low, high, z + .02, "#e99a45", "#94461f");
  face("#8a4a2c", x - w, x - w * .25, low, low + .24, z + .022);
  face("#8a4a2c", x + w * .3, x + w * .68, low, low + .36, z + .022);
  for (let i = -1; i <= 1; i += 2)
    box(darkOak, [x + i * w / 3, (low + high) / 2, z + .045], [.026, high - low, .025]);
  for (let j = 1; j < 4; j++)
    box(darkOak, [x, low + (high - low) * j / 4, z + .045], [w * 2, j === 2 ? .045 : .024, .025]);
  for (const i of [-1, 1])
    box(oak, [x + i * (w + .04), (low + high) / 2, z + .07], [.09, high - low + .17, .13], undefined, 1.1);
  box(oak, [x, high + .1, z + .085], [w * 2 + .3, .1, .18], undefined, 1.15);
  box(paleOak, [x, low - .07, z + .1], [w * 2 + .26, .075, .23], undefined, 1);
  box(darkOak, [x, 1.03, z + .19], [w * 2 + .16, .27, .28], undefined, 1.25);
  box(oak, [x, 1.17, z + .2], [w * 2 + .2, .035, .31], undefined, 1.25);
  for (const i of [-1, 0, 1]) box(iron, [x + i * w * .8, 1.02, z + .338], [.03, .26, .012]);
  leaves(leaf, x, 1.29, z + .12, [w * 2, .2, .22], 70, .05, 60);
  flowers("#8f79c4", x - .1, 1.35, z + .25, [w * 1.7, .24, .12], 46, .018, 70);
  flowers("#e8dfc2", x + .14, 1.29, z + .28, [w * 1.6, .16, .1], 18, .022, 80);
}

function trellis({ beam, leaves, flowers }) {
  const d = z + .1;
  for (const x of [-11.91, -11.73, -11.55])
    beam(darkOak, [x, .47, d], [x, 2.62, d], .022);
  for (let y = .8; y < 2.6; y += .26) {
    beam(darkOak, [-11.95, y - .09, d + .012], [-11.53, y + .09, d + .012], .018);
    beam(darkOak, [-11.95, y + .09, d + .018], [-11.53, y - .09, d + .018], .018);
  }
  const vine = [[-11.66, .5], [-11.8, 1.05], [-11.65, 1.55], [-11.82, 2.1], [-11.72, 2.6], [-11.98, 2.82], [-12.3, 2.74]];
  for (let i = 1; i < vine.length; i++) {
    const [ax, ay] = vine[i - 1], [bx, by] = vine[i];
    beam("#3d3130", [ax, ay, d + .03], [bx, by, d + .03], .028);
    for (let k = 0; k < 3; k++) {
      const x = ax + (bx - ax) * k / 3, y = ay + (by - ay) * k / 3;
      leaves(k % 2 ? leaf : leafDark, x, y, d + .02, [.3, .24, .11], 17, .045, 90 + i * 9 + k * 3);
      flowers("#e9e2cc", x, y, d + .13, [.3, .24, .04], 4, .017, 190 + i * 9 + k * 3);
    }
  }
}

function fanlight(tools) {
  const { glow, beam, disc, arch, box } = tools;
  const x = -10.94, y = 2.43, r = .42;
  const at = (a, s, d) => [x + s * Math.cos(a), y + s * Math.sin(a), z + d];
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 12, b = a + Math.PI / 12;
    glow("#c96f2b", [at(a, r, .018), at(b, r, .018), at(b, r * .55, .018), at(a, r * .55, .018)], 1.05);
    glow("#ffbd5e", [at(a, r * .55, .018), at(b, r * .55, .018), [x, y, z + .018], [x, y, z + .018]], 1.1);
  }
  for (let i = 1; i < 6; i++)
    beam(darkOak, at(i * Math.PI / 6, .14, .034), at(i * Math.PI / 6, r, .034), .02);
  arch(darkOak, x, y, z + .042, .13, .17, 0, Math.PI, 8);
  disc(darkOak, x, y, z + .045, .05, 8);
  arch(oak, x, y, z + .06, r, r + .085, 0, Math.PI, 14, 1.2);
  arch(stone, x, y, z + .085, r + .095, r + .235, 0, Math.PI, 11, 1.3);
  box(oak, [x, y - .03, z + .06], [r * 2 + .1, .06, .08], undefined, 1.2);
  box(stone, [x, y + r + .19, z + .1], [.13, .19, .06], flat, 1.35);
  for (const i of [-1, 1]) {
    box(oak, [x + i * .465, 1.44, z + .062], [.09, 1.98, .11], undefined, 1.15);
    for (let j = 0; j < 7; j++)
      box(stone, [x + i * (.59 + .012 * (j % 2)), .6 + j * .268, z + .05], [.14 + .035 * (j % 2), .25, .1], flat, 1 + .25 * chance(j, i + 4));
    box(stone, [x + i * .585, 2.43, z + .08], [.2, .09, .15], flat, 1.3);
  }
}

function kitchenFrame({ box, beam }) {
  const x = -9.35;
  for (const i of [-1, 1]) {
    box(paleOak, [x + i * .5, 1.5, z + .06], [.1, 2.1, .12], undefined, .95);
    box(stone, [x + i * .5, .52, z + .09], [.14, .15, .15], flat, 1.1);
  }
  box(oak, [x, 2.585, z + .075], [1.2, .14, .16], undefined, 1.2);
  box(darkOak, [x, 2.685, z + .1], [1.32, .06, .22], undefined, 1.15);
  beam(iron, [-9.46, 3.17, z + .12], [-9.46, 3.1, -7.08], .034);
  beam(iron, [-9.46, 2.86, z + .08], [-9.46, 3.1, -7.3], .026);
  beam(iron, [-9.46, 3.1, -7.08], [-9.46, 3.045, -7.08], .022);
  box(brass, [-8.7, 1.72, z + .1], [.1, .16, .03], undefined, .9);
}

export function house(tools) {
  const { quad, face, side, box } = tools;
  const top = plate + .1;
  const spans = [[left, -12.68, .452, top], [-12, -11.355, .452, top], [-10.525, -9.799, .452, top], [-8.901, right, .452, top],
    [-12.68, -12, .452, 1.3], [-12.68, -12, 2.38, top], [-9.799, -8.901, 2.508, top]];
  for (const [a, b, low, high] of spans) {
    face(plaster, a, b, low, high, z, 1.16);
    if (low < 2 && high > 2.9) face(plaster, a, b, 2.9, high, z + .001, .8);
  }
  for (let i = 0; i < 14; i++) {
    const u = i / 7 - 1, v = (i + 1) / 7 - 1;
    const h = 1.994 + .383 * Math.sqrt(1 - u * u), k = 1.994 + .383 * Math.sqrt(Math.max(0, 1 - v * v));
    const a = -10.94 + .415 * u, b = -10.94 + .415 * v;
    quad(plaster, [[a, top, z], [b, top, z], [b, k, z], [a, h, z]], [0, 1, 1, 0], 1.16);
  }
  for (const [a, b] of [[left, -11.355], [-10.525, -9.799], [-8.901, right]]) face(stone, a, b, .322, .47, z, .7);
  face(stone, -11.355, -10.525, .322, sill, z, .6);
  face(stone, -9.799, -8.901, .322, sill, z, .6);
  footing(tools, left, -11.6, z + .07);
  footing(tools, -10.33, -9.99, z + .07);
  footing(tools, -8.72, right, z + .07);
  wainscot(tools, left + .13, -11.72);
  wainscot(tools, -11.65, -11.56);
  wainscot(tools, -10.34, -9.9);
  wainscot(tools, -8.82, -8.35);
  for (let i = 0; i < 46; i++) {
    const x = [-12.9, -12.1, -10.36, -10.02, -8.8, -8.6][i % 6] + chance(i, 5) * .09;
    const y = 1.2 + chance(i, 6) * 1.7;
    face(plaster, x, x + .02 + .06 * chance(i, 7), y, y + .015 + .1 * chance(i, 8), z + .006, i % 3 ? .82 : 1.4);
  }
  frame(tools);
  window_(tools);
  trellis(tools);
  fanlight(tools);
  kitchenFrame(tools);
  side(plaster, right, -10.2, z, .322, plate + .1, .55);
  side(darkOak, left, -10.2, z, .322, plate + .1, .6);
  box(oak, [left + .02, 1.8, -10.1], [.16, 2.95, .16]);
}

export function slates({ quad }, from, to, eave, back, courses, seed, light = 1) {
  const colors = ["#4a4766", "#55506e", "#3f405c", "#5a5574", "#474a64"];
  const at = (x, t, lift) => [x, eave[0] + (back[0] - eave[0]) * t + lift, eave[1] + (back[1] - eave[1]) * t];
  for (let j = 0; j < courses; j++) {
    let x = from - (j % 2) * .14, i = 0;
    for (; x < to - .01; x += .27, i++) {
      const a = Math.max(from, x + .008), b = Math.min(to, x + .262);
      if (b - a < .03) continue;
      const k = light * (.82 + .34 * chance(i, seed + j) + (chance(i, seed + j + 30) > .9 ? .45 : 0));
      const low = j / courses, high = Math.min(1, (j + 1.12) / courses);
      const color = colors[Math.floor(chance(j, seed + i) * colors.length)];
      quad(color, [at(a, high, 0), at(b, high, 0), at(b, low, .032), at(a, low, .032)], flat, [k * .8, k * .8, k * 1.16, k * 1.16]);
      quad("#1d1b2b", [at(a, low, .032), at(b, low, .032), at(b, low, -.006), at(a, low, -.006)], flat, k);
    }
  }
}

export function roof(tools) {
  const { quad, box, beam, cylinder, face } = tools;
  const a = left - .2, b = right + .14;
  const eave = [3.3, -7.18], ridge = [4.08, -8.72];
  slates(tools, a, b, eave, ridge, 9, 300);
  quad("#2b2534", [[a, ridge[0], ridge[1]], [b, ridge[0], ridge[1]], [b, 3.3, -10.3], [a, 3.3, -10.3]], flat);
  box("#2c2a40", [(a + b) / 2, ridge[0] + .035, ridge[1]], [b - a + .08, .09, .13], undefined, 1.1);
  for (const x of [a + .03, b - .03]) {
    quad(darkOak, [[x, eave[0], eave[1]], [x, ridge[0], ridge[1]], [x, ridge[0] - .2, ridge[1]], [x, eave[0] - .16, eave[1]]]);
    beam(oak, [x, eave[0] + .02, eave[1]], [x, ridge[0] + .02, ridge[1]], .09, undefined, 1.1);
    cylinder(brass, [x, ridge[0] + .06, ridge[1]], .1, .045, .02, flat, .8, 6);
    quad(plaster, [[x, 3.3, -7.67], [x, 3.3, -10.2], [x, ridge[0] - .05, ridge[1]], [x, ridge[0] - .05, ridge[1]]], [0, 1, 1, 0], .5);
  }
  quad("#21191f", [[a, 3.22, -7.2], [b, 3.22, -7.2], [b, 3.26, -7.67], [a, 3.26, -7.67]], flat);
  box(darkOak, [(a + b) / 2, 3.255, -7.2], [b - a, .11, .06], undefined, 1.15);
  box("#8c6044", [(a + b) / 2, 3.2, -7.13], [b - a + .06, .055, .09], undefined, 1);
  box("#b98b62", [(a + b) / 2, 3.229, -7.085], [b - a + .06, .012, .012], undefined, 1);
  for (let x = a + .25; x < b - .1; x += .42) box(oak, [x, 3.17, -7.36], [.075, .09, .34], undefined, .9);
  const pipe = -8.14;
  beam("#8c6044", [pipe - .1, 3.19, -7.13], [pipe, 3.0, -7.3], .085);
  beam("#c08257", [pipe, 3.02, -7.3], [pipe, 2.78, -7.53], .085);
  beam("#c08257", [pipe, 2.8, -7.53], [pipe, .56, -7.53], .08);
  beam("#c08257", [pipe, .59, -7.53], [pipe - .1, .4, -7.4], .08);
  for (const y of [.9, 1.7, 2.5]) box(iron, [pipe, y, -7.53], [.105, .045, .105]);
  const cx = -11.95, cz = -8.45;
  box("#4d2f33", [cx, 3.92, cz], [.46, 1.05, .4]);
  for (let j = 0; j < 9; j++) {
    const y = 3.66 + j * .087;
    for (let k = 0; k < 3; k++) {
      const w = .156, x = cx - .236 + k * w + (j % 2) * .04;
      face("#8a4a40", x, Math.min(cx + .236, x + w - .014), y, y + .072, cz + .206, .7 + .42 * chance(k, 320 + j));
    }
  }
  box(stone, [cx, 4.47, cz], [.58, .09, .52], flat, .95);
  for (const dx of [-.12, .12]) {
    cylinder("#98563f", [cx + dx, 4.5, cz], .2, .085, .065, flat, .9, 8);
    cylinder(iron, [cx + dx, 4.69, cz], .03, .08, .08, flat, 1, 8);
  }
  const mast = -9.05, mz = -8.72;
  beam("#8a8498", [mast, 4.05, mz], [mast, 4.72, mz], .022);
  beam("#8a8498", [mast - .46, 4.54, mz], [mast + .42, 4.66, mz], .018);
  for (let i = 0; i < 6; i++) {
    const x = mast - .42 + i * .16, y = 4.546 + i * .022, h = .15 - i * .012;
    beam("#8a8498", [x, y - h, mz], [x, y + h, mz], .013);
  }
  beam("#5a5468", [mast, 4.5, mz], [mast + .36, 4.06, mz], .008);
}

function lantern({ box, glow, beam }, x, y, d, size = 1) {
  const w = .065 * size, h = .1 * size;
  beam(iron, [x, y + h, d], [x, y + h + .2 * size, d], .012);
  box(iron, [x, y + h + .02, d], [w * 2.6, .035, w * 2.6]);
  box(iron, [x, y - h - .015, d], [w * 2, .028, w * 2]);
  glow("#ffc56a", [[x - w, y + h, d + w], [x + w, y + h, d + w], [x + w * .7, y - h, d + w], [x - w * .7, y - h, d + w]], 1.14);
  glow("#f09a42", [[x + w, y + h, d + w], [x + w, y + h, d - w], [x + w * .7, y - h, d - w], [x + w * .7, y - h, d + w]]);
}

function frontGable({ quad, box, beam, face, pane }, d) {
  const x = -14.72, low = 3.12, peak = 4.14;
  quad(plaster, [[x, peak, d], [x, peak, d], [-13.64, low, d], [-15.8, low, d]], [0, 1, 1, 0], .6);
  face(darkOak, x - .34, x + .34, 3.2, 3.69, d + .02, .9);
  pane(x - .28, x + .28, 3.25, 3.64, d + .035);
  for (const dx of [-.094, .094]) box(darkOak, [x + dx, 3.445, d + .06], [.03, .39, .02]);
  box(darkOak, [x, 3.45, d + .065], [.56, .03, .02]);
  for (const dx of [-.34, .34]) box(oak, [x + dx, 3.44, d + .06], [.08, .55, .08], undefined, .95);
  box(oak, [x, 3.73, d + .06], [.82, .08, .09]);
  box(oak, [x, 3.13, d + .08], [2.3, .13, .13]);
  for (const end of [-15.96, -13.48]) {
    beam(oak, [end, low - .02, d + .12], [x, peak + .08, d + .12], .13, undefined, 1.1);
    quad("#4a4766", [[end, low + .06, d + .16], [x, peak + .16, d + .16], [x, peak + .1, d - .5], [end, low, d - .5]], flat);
  }
}

export function arcade(tools, closed) {
  const { quad, box, beam, face, pane } = tools;
  const near = -6.3, rows = closed ? [near, -8.3] : [near, -8.4, -10.5, -12.6, -14.7];
  const run = rows[0] - rows.at(-1), mid = rows[0] - run / 2;
  for (const [i, d] of rows.entries()) {
    const dim = 1 - i * .11;
    for (const x of [-15.62, -13.82]) {
      if (x > -14 && i === 0) continue;
      box(stone, [x, .42, d], [.27, .2, .27], flat, dim);
      box(oak, [x, 1.78, d], [.15, 2.55, .15], undefined, dim);
      for (const y of [.63, 2.55]) box(darkOak, [x, y, d], [.2, .07, .2], undefined, dim);
      for (const s of [-1, 1]) {
        beam(oak, [x, 2.55, d], [x + s * .2, 2.86, d], .08, undefined, dim);
        beam(oak, [x + s * .2, 2.86, d], [x + s * .46, 3.02, d], .08, undefined, dim);
      }
    }
    box(oak, [-14.72, 3.08, d], [2.2, .15, .14], undefined, dim);
    beam(darkOak, [-15.8, 3.12, d], [-14.72, 3.68, d], .09, undefined, dim);
    beam(darkOak, [-13.64, 3.12, d], [-14.72, 3.68, d], .09, undefined, dim);
    box(darkOak, [-14.72, 3.4, d], [.09, .55, .09], undefined, dim);
    if (i) lantern(tools, -14.05, 2.45, d + .2, 1.05);
  }
  for (const x of [-15.62, -13.82]) box(oak, [x, 3.02, mid], [.14, .14, run + .1], undefined, .9);
  for (let j = 0; j < rows.length - 1; j++) {
    const a = rows[j], b = rows[j + 1], dim = .9 - j * .1;
    for (const [x, k] of [[-15.86, 1], [-13.58, .75]]) {
      quad("#2a2538", [[x, 3.1, a], [x, 3.1, b], [-14.72, 3.7, b], [-14.72, 3.7, a]], flat, dim);
      for (let n = 1; n < 6; n++) {
        const u = n / 6;
        beam("#4c3a3a", [x + (-14.72 - x) * u, 3.085 + .6 * u, a], [x + (-14.72 - x) * u, 3.085 + .6 * u, b], .035, undefined, dim * k);
      }
    }
    for (const y of [1.18, .76]) box(oak, [-15.62, y, (a + b) / 2], [.07, .07, a - b], undefined, dim + .15);
    for (let d = a - .26; d > b + .1; d -= .26) box(darkOak, [-15.62, .82, d], [.045, .72, .06], undefined, dim + .2);
  }
  box("#8c6044", [-13.55, 3.1, mid], [.07, .07, run + .1], undefined, .85);
  box("#8c6044", [-15.89, 3.1, mid], [.07, .07, run + .1], undefined, .85);
  beam(oak, [-13.82, 2.72, near - .2], [-12.65, 2.66, -6.14], .085);
  beam(oak, [-13.7, 2.2, near - .2], [-13.1, 2.65, -6.16], .06);
  beam(oak, [-13.82, 3.08, -8.4], [-13.82, 2.4, near - .2], .06);
  box(oak, [-13.82, 1.78, near - .2], [.15, 2.55, .15]);
  box(stone, [-13.82, .42, near - .2], [.27, .2, .27], flat);
  beam(iron, [-12.65, 2.66, -6.14], [-12.65, 2.455, -6.14], .016);
  frontGable(tools, near + .02);
  if (closed) {
    for (let x = -16.5, i = 0; x < left - .05; x += .24, i++)
      face(darkOak, x, Math.min(left, x + .225), .322, 3.14, -8.42, .6 + .3 * chance(i, 530));
    for (const y of [.55, 1.5, 2.8]) box(oak, [-14.72, y, -8.38], [3.5, .1, .06], undefined, .7);
    pane(-14.7, -14.12, 1.4, 2.2, -8.39, "#c98238", "#80401f");
    for (const x of [-14.72, -14.41, -14.1]) box(oak, [x, 1.8, -8.36], [.05, .88, .05]);
    for (const y of [1.38, 1.8, 2.22]) box(oak, [-14.41, y, -8.35], [.66, .05, .05]);
    return;
  }
  const g = -10.9;
  face(plaster, -16.1, left, 3.3, 4.34, g, .56);
  quad(plaster, [[-14.6, 4.94, g], [-14.6, 4.94, g], [left, 4.34, g], [-16.1, 4.34, g]], [0, 1, 1, 0], .5);
  face(darkOak, -15.16, -14.04, 3.78, 4.5, g + .02, .9);
  pane(-15.08, -14.12, 3.85, 4.43, g + .035);
  for (const x of [-15.08, -14.76, -14.44, -14.12]) box(darkOak, [x, 4.14, g + .06], [.035, .62, .03]);
  for (const y of [3.84, 4.14, 4.44]) box(darkOak, [-14.6, y, g + .07], [1.02, .045, .03]);
  for (const x of [-16.08, -15.3, -13.9, -13.05]) box(oak, [x, 3.82, g + .06], [.12, 1.05, .1], undefined, .85);
  box(oak, [-14.55, 3.69, g + .08], [3.15, .12, .14]);
  slates(tools, -16.35, -14.6, [4.36, g + .5], [4.36, g - .7], 1, 500);
  for (const [x, y] of [[-16.35, 4.26], [-12.85, 4.26]]) {
    beam(oak, [x, y, g + .14], [-14.6, 5.03, g + .14], .14, undefined, .9);
    quad("#3f3c58", [[x, y + .07, g + .16], [-14.6, 5.1, g + .16], [-14.6, 5.14, g - 1], [x, y + .11, g - 1]], flat);
  }
}
