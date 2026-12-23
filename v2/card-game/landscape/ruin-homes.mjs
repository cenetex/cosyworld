import { theban } from "../shore-materials.mjs";

const sides = [-1, 1];
export const hearth = { oak: "#7b4a33", oakLit: "#a86a42", oakDark: "#4a2c2a", linen: "#f1dcb0", madder: "#b5442f", woad: "#3d6b83", olive: "#6c7d4a", clay: "#b85f3c", iron: "#2a2030" };

export function lampLight({ box, cylinder, beam }, [x, y, z], night, hang = .4) {
  if (hang) beam(hearth.iron, [x, y + .24, z], [x, y + .24 + hang, z], .025);
  cylinder(hearth.clay, [x, y, z], .07, .06, .12, undefined, 1, 8);
  cylinder(night ? "#ffc563" : "#ffd98a", [x, y + .07, z], .16, .075, .02, undefined, night ? 2.7 : 1.25, 6);
  box(hearth.iron, [x, y + .245, z], [.12, .02, .12]);
}

export function hollow({ quad, box }, { x0, x1, y, z, h, depth, wall, night, k = 1, thick = .34 }, holes) {
  const t = y + h, back = z - depth, inner = z - thick, rear = back + .1;
  const cuts = (ends, i) => [...new Set([...ends, ...holes.flatMap(o => i ? [o.y, Math.min(t, o.y + o.h)] : [o.x - o.w / 2, o.x + o.w / 2])])].toSorted((a, b) => a - b);
  const face = (a, b, c, d, at, color, light) => quad(color, [[a, d, at], [b, d, at], [b, c, at], [a, c, at]], undefined, light);
  const side = (x, n, near, far, c, d, color, light) => { const [p, q] = n > 0 ? [near, far] : [far, near]; quad(color, [[x, d, p], [x, d, q], [x, c, q], [x, c, p]], undefined, light); };
  const level = (a, b, near, far, v, up, color, light) => { const [p, q] = up ? [far, near] : [near, far]; quad(color, [[a, v, p], [b, v, p], [b, v, q], [a, v, q]], undefined, light); };
  const xs = cuts([x0, x1], 0), ys = cuts([y, t], 1);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
    const u = (xs[i - 1] + xs[i]) / 2, v = (ys[j - 1] + ys[j]) / 2;
    if (!holes.some(o => Math.abs(u - o.x) < o.w / 2 && v > o.y && v < o.y + o.h)) face(xs[i - 1], xs[i], ys[j - 1], ys[j], z, wall, k);
  }
  side(x0, -1, z, back, y, t, wall, .8 * k);
  side(x1, 1, z, back, y, t, wall, .72 * k);
  face(x1, x0, y, t, back, wall, .6 * k);
  level(x0, x1, z, back, t, true, wall, k);
  for (const o of holes) {
    const a = o.x - o.w / 2, b = o.x + o.w / 2, top = Math.min(t, o.y + o.h);
    side(a, 1, z, inner, o.y, top, wall, .62 * k);
    side(b, -1, z, inner, o.y, top, wall, .74 * k);
    level(a, b, z, inner, top, false, wall, .5 * k);
    level(a, b, z, inner, o.y + .004, true, wall, 1.05 * k);
  }
  const [l, r] = [x0 + .08, x1 - .08], warm = night ? 1.25 : 1, tone = night ? ["#c8702f", "#a5562c", "#8a4426", "#74351f"] : ["#3a2430", "#54343a", "#7a4f47", "#2a1b29"];
  face(l, r, y, t, rear, tone[0], warm);
  side(l, 1, inner, rear, y, t, tone[1], warm);
  side(r, -1, inner, rear, y, t, tone[1], warm);
  level(l, r, z, rear, y + .008, true, tone[2], warm);
  level(l, r, inner, rear, t - .05, false, tone[3], warm);
  for (const o of holes) {
    const shelf = o.y + o.h * .52, a = Math.max(l, o.x - .35), b = Math.min(r, o.x + .45);
    box(hearth.oak, [(a + b) / 2, shelf, rear + .1], [b - a, .05, .2]);
    for (const [u, s] of [[.25, .16], [.62, .22]]) box(hearth.clay, [a + (b - a) * u, shelf + .02 + s / 2, rear + .1], [s * .8, s, .14]);
  }
}

export function humanDoor({ quad, box, beam }, { x, y, z, w = 1.05, h = 1.9, night, open = .62, paint = hearth.madder, deep }) {
  const face = (a, b, c, d, dz, color, light) => quad(color, [[a, d, z + dz], [b, d, z + dz], [b, c, z + dz], [a, c, z + dz]], undefined, light);
  const l = x - w / 2, r = x + w / 2;
  if (!deep) face(l, r, y, y + h, .02, night ? "#c8702f" : "#5a3230", night ? 1.25 : 1);
  if (night && !deep) face(l + .12, r - .3, y, y + h * .8, .025, "#f0a24c", 1.5);
  if (!deep) face(l + .1, l + .46, y + .5, y + .62, .03, night ? "#6b3428" : "#38242c", 1);
  for (const s of sides) box(hearth.oak, [x + s * (w / 2 + .09), y + h / 2, z + .08], [.18, h, .24]);
  box(hearth.oakLit, [x, y + h + .09, z + .1], [w + .62, .18, .3]);
  const wide = w * (1 - open);
  for (let i = 0; i < 3; i++) box(paint, [r - wide * (i + .5) / 3, y + h / 2, z + .09], [wide / 3 - .01, h - .03, .06], undefined, .86 + .12 * (i % 2));
  for (const t of [.25, .72]) box(hearth.oakDark, [r - wide / 2, y + h * t, z + .13], [wide, .07, .03]);
  beam(hearth.iron, [r - wide + .06, y + h * .48, z + .13], [r - wide + .06, y + h * .54, z + .15], .04);
}

export function humanWindow({ quad, box }, { x, y, z, w = .6, h = .75, night, lit = true, paint = hearth.woad, deep }) {
  const glow = night && lit;
  if (!deep) quad(glow ? "#f3a94f" : "#3a2830", [[x - w / 2, y + h, z + .02], [x + w / 2, y + h, z + .02], [x + w / 2, y, z + .02], [x - w / 2, y, z + .02]], undefined, glow ? 1.7 : 1);
  box(hearth.oak, [x, y + h / 2, z + .04], [.045, h, .04]);
  for (const t of [-.05, h + .05]) box(hearth.oakLit, [x, y + t, z + .08], [w + .26, .1, .2]);
  for (const s of sides) box(paint, [x + s * (w * .5 + .17), y + h / 2, z + .07], [.3, h, .05]);
}

export function washing({ quad, beam }, a, b, sag = .25, cloths = [hearth.linen, hearth.madder, hearth.linen, hearth.woad], night, long = 1) {
  const at = t => a.map((v, i) => v + (b[i] - v) * t - (i === 1 ? sag * 4 * t * (1 - t) : 0));
  for (let i = 0; i < 8; i++) beam("#c9a878", at(i / 8), at((i + 1) / 8), .022);
  for (const [i, color] of cloths.entries()) {
    const n = cloths.length, s = (i + .2) / n, t = (i + .82) / n, drop = long * (.42 + .22 * Math.abs(Math.sin(i * 2.3 + 1)));
    const p = at(s), q = at(t), m = at((s + t) / 2), low = [m[0] + .03, m[1] - drop * 1.07, m[2] + .07];
    const light = night ? .62 : 1.05;
    quad(color, [p, m, low, [p[0], p[1] - drop, p[2] + .02]], undefined, light);
    quad(color, [m, q, [q[0], q[1] - drop, q[2] + .02], low], undefined, light * .88);
  }
}

export function jug({ cylinder }, [x, y, z], s, color = theban.clay) {
  for (const [lift, h, low, top] of [[0, .5, .15, .3], [.5, .24, .3, .12], [.74, .18, .12, .16]])
    cylinder(color, [x, y + lift * s, z], h * s, low * s, top * s, undefined, 1, 9);
}

export function supper({ box, cylinder, quad }, [x, y, z]) {
  quad(hearth.linen, [[x - .52, y + .012, z - .19], [x + .52, y + .012, z - .19], [x + .56, y + .012, z + .2], [x - .5, y + .012, z + .2]]);
  quad(hearth.linen, [[x - .5, y + .012, z + .2], [x + .56, y + .012, z + .2], [x + .57, y - .17, z + .23], [x - .48, y - .2, z + .23]], undefined, .95);
  quad(hearth.madder, [[x + .33, y + .012, z + .235], [x + .43, y + .012, z + .235], [x + .44, y - .17, z + .24], [x + .34, y - .18, z + .24]]);
  quad(hearth.madder, [[x + .3, y + .014, z - .19], [x + .4, y + .014, z - .19], [x + .43, y + .014, z + .2], [x + .33, y + .014, z + .2]]);
  for (const dx of [-.33, .12]) {
    cylinder(hearth.clay, [x + dx, y + .015, z + .05], .085, .06, .13, undefined, 1.05, 10);
    cylinder("#e8c169", [x + dx, y + .085, z + .05], .02, .105, .105, undefined, 1.1, 10);
  }
  for (const [dx, s] of [[-.1, 1], [-.04, .86]]) box("#c98a45", [x + dx, y + .06 + (1 - s) * .5, z - .06 - (1 - s)], [.2 * s, .1 * s, .14 * s], undefined, 1.1, .3);
  jug({ cylinder }, [x + .4, y, z - .05], .34);
}

export function waitingDog({ quad, beam, rock }, [x, y, z], face = 1, color = "#6f4534", pale = "#ecd0a2") {
  const patch = (tone, dz, light, points) => quad(tone, points.map(([u, v]) => [x + face * u, y + v, z + dz]), undefined, light);
  rock(color, [x - face * .1, y + .15, z], [.36, .36, .3], undefined, .95, 1);
  patch(color, .05, 1, [[-.16, .3], [.06, .52], [.16, .3], [.02, .06]]);
  patch(pale, .1, 1.05, [[.05, .46], [.13, .44], [.16, .22], [.08, .18]]);
  for (const [u, dz] of [[.1, .12], [.16, .04]]) beam(dz > .1 ? pale : color, [x + face * u, y + .3, z + dz], [x + face * (u + .01), y, z + dz], .055);
  patch(color, .12, 1.12, [[-.02, .68], [.14, .7], [.16, .52], [.02, .47]]);
  patch(pale, .13, 1.1, [[.12, .63], [.28, .585], [.27, .52], [.1, .51]]);
  patch("#2a2030", .14, 1, [[.25, .6], [.295, .595], [.29, .56], [.255, .56]]);
  patch("#2a2030", .14, 1, [[.095, .635], [.12, .635], [.12, .61], [.095, .61]]);
  patch("#6d4230", .14, 1, [[-.04, .7], [.04, .69], [.02, .53], [-.05, .55]]);
  beam(color, [x - face * .24, y + .05, z], [x - face * .4, y + .2, z + .04], .05);
}

export function chalkFamily({ quad }, [x, y, z], s = 1, night) {
  const chalk = night ? "#b9b0ae" : "#fff3dc";
  const line = (x0, y0, x1, y1, w = .022, color = chalk) => {
    const long = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / long * w * .5, ny = (x1 - x0) / long * w * .5;
    quad(color, [[x + s * (x0 + nx), y + s * (y0 + ny), z], [x + s * (x1 + nx), y + s * (y1 + ny), z], [x + s * (x1 - nx), y + s * (y1 - ny), z], [x + s * (x0 - nx), y + s * (y0 - ny), z]]);
  };
  const ring = (cx, cy, r, color) => {
    for (let i = 0; i < 8; i++) line(cx + r * Math.cos(i * Math.PI / 4), cy + r * Math.sin(i * Math.PI / 4), cx + r * Math.cos((i + 1) * Math.PI / 4), cy + r * Math.sin((i + 1) * Math.PI / 4), .022, color);
  };
  const person = (cx, tall, skirt) => {
    ring(cx, tall * .84, tall * .13);
    line(cx, tall * .7, cx, tall * .34);
    line(cx - tall * .24, tall * .5, cx + tall * .24, tall * .56);
    for (const d of sides) line(cx, tall * .36, cx + d * tall * .13, 0);
    if (skirt) line(cx - tall * .16, tall * .14, cx + tall * .16, tall * .14);
  };
  person(0, .62); person(.32, .56, true); person(.58, .34); person(.78, .26, true);
  line(1, .02, 1, .15); line(1, .15, 1.24, .15); line(1.24, .15, 1.24, .02); line(1.24, .15, 1.34, .24); line(1, .15, .93, .22);
  const sun = night ? "#a37b4c" : "#f0a63e";
  ring(1.08, .66, .09, sun);
  for (let i = 0; i < 8; i++) line(1.08 + .13 * Math.cos(i * Math.PI / 4), .66 + .13 * Math.sin(i * Math.PI / 4), 1.08 + .2 * Math.cos(i * Math.PI / 4), .66 + .2 * Math.sin(i * Math.PI / 4), .022, sun);
}

export function pottedGreen({ cylinder, rock, quad }, [x, y, z], s, bloom = "#d8513a") {
  cylinder(theban.clay, [x, y, z], .3 * s, .13 * s, .2 * s, undefined, 1, 9);
  for (const [dx, dy, k] of [[0, .46, 1], [-.12, .38, .7], [.13, .4, .74]]) rock({ ...theban.needles, color: "#6c8a4b" }, [x + dx * s, y + dy * s, z], [.4 * k * s, .42 * k * s, .36 * k * s], undefined, 1.1, dx * 9);
  if (bloom) for (let i = 0; i < 5; i++) {
    const u = x + s * (.26 * Math.sin(i * 2.4)), v = y + s * (.46 + .13 * Math.cos(i * 1.9)), r = .04 * s;
    quad(bloom, [[u - r, v, z + .2 * s], [u, v + r, z + .2 * s], [u + r, v, z + .2 * s], [u, v - r, z + .2 * s]], undefined, 1.15);
  }
}
