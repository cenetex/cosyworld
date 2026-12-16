import { spiral } from "./spiral.mjs";
import { foliage } from "../shore-materials.mjs";

const jade = "#275458", brass = "#e3a44f", ink = "#223a43", glow = "#ffd696";

export function scroll(kit, at, width) {
  let last = at(1, 0);
  for (let i = 1; i <= 48; i++) {
    const next = at(...spiral(i / 48));
    kit.beam(brass, last, next, width, undefined, 1.36);
    last = next;
  }
}

export function rainCourt(kit, [x, y, z], night) {
  const { box, beam, cylinder } = kit;
  const p = (u, v, d) => [x + u, y + v, z + d];
  const lantern = (u, v, d) => {
    cylinder(glow, p(u, v, d), .42, .16, .22, undefined, night ? 2.1 : 1.42);
    cylinder(brass, p(u, v-.07, d), .08, .11, .19);
    cylinder(jade, p(u, v+.42, d), .22, .31, .06);
  };
  box("#396775", p(3, -.38, -8), [28, .42, 9.4]);
  for (let i = 0; i < 39; i++) {
    const u = -8 + (i * 3.7) % 24;
    const d = -8 + Math.cos(i * 2.31) * 3.6;
    const ring = j => p(u + .4 * Math.cos(j * Math.PI / 6), -.16, d + .4 * Math.sin(j * Math.PI / 6));
    for (let k = 0; k < 8; k++) beam("#75a8a1", ring(k), ring(k + 1), .014);
  }
  box(ink, p(-10.7, 2.6, -8), [.56, 6, 10]);
  for (let j = -2; j <= 2; j++) {
    const d = -8 + j * 1.94;
    box("#85523e", p(-10.32, 2.6, d), [.24, 5.7, 1.86]);
    for (const h of [1.4, 3.85]) {
      box(jade, p(-10.15, h, d), [.22, 1.95, 1.51]);
      box((j + h > 3) ? glow : "#649598", p(-10.02, h, d), [.09, 1.67, 1.26]);
      box(ink, p(-9.94, h, d), [.09, 1.72, .08]);
      box(ink, p(-9.94, h + .28, d), [.09, .1, 1.32]);
      box(brass, p(-9.94, h - .86, d), [.41, .1, 1.63]);
    }
    beam(ink, p(-10.15, 4.41, d), p(-8.98, 5.03, d), .16);
  }
  for (const h of [2.68, 5.11]) box(jade, p(-9.52, h, -8), [1.71, .18, 10.2]);
  for (const u of [-5.7, 5.6, 14.9]) {
    cylinder(ink, p(u, -.6, -8), .64, 1.23, 1.48);
    cylinder(jade, p(u, .04, -8), .18, 1.53, 1.45);
    cylinder("#507860", p(u, .22, -8), .06, 1.32, 1.3);
    for (let i = 0; i < 19; i++) {
      const f = i * 2.4, r = .26 * Math.sqrt(i);
      const a = u + r * Math.cos(f), d = -8 + r * Math.sin(f);
      const h = i < 5 ? 1.97 : .72 + .34 * Math.sin(i);
      beam("#59413b", p(u, .12, -8), p(a, h, d), .088);
      for (let j = 0; j < 3; j++) {
        const leaf = foliage(["#5e8d62","#45716a","#93ac63"][j]);
        cylinder(leaf, p(a, h+j*.15, d), .26, .38-j*.07, .29-j*.09, undefined, 1, 7);
      }
    }
  }
  for (const d of [-8.95, -7.25, -5.55, -3.85]) {
    const u = 17.44;
    box(jade, p(u, 2.15, d),[.14, 3.2, .14]);
    box(brass, p(u, 1.64, d),[.19, .09, .19]);
    lantern(u, 2.72, d);
    if (d < -4) {
      for (const h of [.82, 1.68, 3.71]) beam(h === 1.68 ? brass : jade, p(u, h, d), p(u, h, d + 1.7), .08);
      for (const s of [-1, 1]) scroll(kit, (a, b) => p(u, 1.25+b*.56, d + .85 + s * (.43 + .42 * a)), .037);
    }
  }
  box(jade, p(18.84, 3.89, -8), [3.34, .21, 9.12]);
  for (const d of [-8.05, -5.55]) {
    const cable = i => p(17.44 - i * 1.29, 3.75 + .018 * i * (i-8), d);
    for (let i = 1; i <= 8; i++) {
      beam(ink, cable(i-1), cable(i), .042);
      const [u, v] = cable(i);
      if (i % 2) lantern(u-x, v-y-.64, d);
    }
    box(jade, p(7.12, 1.76, d), [.16, 4.12, .16]);
  }
}
