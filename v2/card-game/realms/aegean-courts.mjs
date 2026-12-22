const sides = [-1, 1], tau = 2 * Math.PI;
const wood = "#6d3f36", dark = "#3a2634", linen = "#ffe5b0", gold = "#efb755", red = "#a8382f";
const marble = "#e8d0ac", shade = "#a77e74", rock = ["#b9a9a4", "#d8cabc", "#efe2cd", "#8d7b80"];

function steps({ block }, x, z, w, d, n = 2) {
  for (let i = 0; i < n; i++) block(x, .65 + i * .14, z, w - i * .26, .14, d - i * .22, shade, linen);
}

function altar(art, x, z, paint = marble) {
  const { block } = art;
  steps(art, x, z, 1.5, 1);
  block(x, .93, z, .9, .72, .56, paint, linen, shade);
  block(x, 1.65, z, 1.12, .13, .72, linen, linen, shade);
  for (const s of sides) block(x + s * .47, 1.78, z, .16, .2, .7, paint, linen);
  return 1.78;
}

const sun = "#ff9a3c", flame = "#ffd98a", glaze = "#1494a9", blue = "#183e69";

const face = ({ quad }, x, y, z, w, h, paint, tag = 0) =>
  quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], paint, tag);

function arch(art, x, y, z, r, spring, paint) {
  const at = i => [x + r * Math.cos(i * Math.PI / 14), y + spring + r * Math.sin(i * Math.PI / 14), z];
  face(art, x, y, z, r * 2, spring, paint);
  for (let i = 0; i < 14; i++) art.triangle([x, y + spring, z], at(i), at(i + 1), paint);
  art.stroke([[x + r, y, z + .005], ...Array.from({ length: 15 }, (_, i) => at(i)), [x - r, y, z + .005]], dark, 2.6);
}

function pediment(art, x, y, z, half, rise, field, edge) {
  const l = [x - half, y, z], r = [x + half, y, z], top = [x, y + rise, z];
  art.triangle(l, r, top, edge);
  art.triangle([x - half * .82, y + .1, z + .01], [x + half * .82, y + .1, z + .01], [x, y + rise * .82, z + .01], field);
  art.stroke([l, top, r], linen, 6);
  art.stroke([l, r], gold, 5);
  for (const [a, b] of [l, top, r]) art.triangle([a - .13, b, z + .02], [a + .13, b, z + .02], [a, b + .36, z + .02], sun);
}

function post(art, x, y, z, h, w = .26) {
  face(art, x, y + .12, z, w, h - .24, "#f3d9ae");
  face(art, x + w * .3, y + .12, z + .002, w * .34, h - .24, "#b98a78");
  art.stroke([[x - w * .18, y + .14, z + .004], [x - w * .18, y + h - .14, z + .004]], "#a46954", 1.4);
  for (const v of [y, y + h - .12]) face(art, x, v, z + .006, w * 1.5, .12, linen);
}

function spire(art, x, y, z, h) {
  art.triangle([x - h * .11, y + h * .14, z], [x + h * .11, y + h * .14, z], [x, y + h, z], "#2f5a44");
  art.triangle([x, y + h * .14, z + .01], [x + h * .11, y + h * .14, z + .01], [x, y + h, z + .01], "#1f3f38");
  face(art, x, y, z, .09, h * .16, "#4a3643");
}

function hearthRoom(art, y, z, r, spring, x = 0, fire = true) {
  const at = (u, v, d) => [x + u, y + v, z + d];
  arch(art, x, y, z, r, spring, "#24121f");
  art.quad(at(-r, 0, .01), at(r, 0, .01), at(r * .55, .42, .01), at(-r * .55, .42, .01), "#6b3430");
  arch(art, x, y + .42, z + .02, r * .55, spring - .35, "#45202a");
  if (!fire) return;
  arch(art, x, y + .42, z + .03, r * .3, .14, "#8e3f30");
  face(art, x, y + .36, z + .04, r * .46, .1, "#a8723f");
  for (const i of [-1, 0, 1])
    art.triangle(at(i * r * .11 - .05, .46, .05), at(i * r * .11 + .05, .46, .05), at(i * r * .1, .66 - Math.abs(i) * .07, .05), i ? sun : flame, 4);
}

function disc(art, x, y, z, r, paint, tag = 0) {
  const at = i => [x + r * Math.cos(i * tau / 8), y + r * Math.sin(i * tau / 8), z];
  for (let i = 0; i < 8; i++) art.triangle([x, y, z], at(i), at(i + 1), paint, tag);
}

function plinth(art, z) {
  const { stroke } = art;
  for (const s of sides) {
    const x = s * 3.89;
    face(art, x, 1.4, z, 1.46, .74, "#e8c196");
    face(art, x, 1.47, z + .005, 1.34, .6, "#23616b");
    for (let i = -1.5; i <= 1.5; i++) {
      const u = x + i * .32;
      for (let k = -2; k <= 2; k++) stroke([[u, 1.56, z + .01], [u + k * .075, 2.04 - Math.abs(k) * .07, z + .01]], linen, 3.4);
      disc(art, u, 1.74, z + .015, .085, gold);
    }
    const y = .72, front = -1.1;
    face(art, s * 3.38, y, front, 2.5, .5, "#8e2f3b");
    for (let i = -4; i <= 3; i++) {
      const u = s * 3.38 + i * .3;
      stroke([[u, y + .08, front + .01], [u, y + .42, front + .01], [u + .22, y + .42, front + .01], [u + .22, y + .2, front + .01], [u + .1, y + .2, front + .01]], gold, 3);
    }
  }
}

const courts = {
  eleusis(art) {
    const { block, frieze, stroke, triangle } = art;
    for (const s of sides) spire(art, s * 2.25, .65, -5.3, 5.9);
    face(art, 0, .9, -3.31, 2.7, 2.35, "#5a2231");
    hearthRoom(art, .9, -3.3, .92, .98);
    for (const s of sides) for (let i = 0; i < 3; i++) face(art, s * (1.05 + i * .13), .9, -3.27 + i * .004, .1, 2.35, i % 2 ? "#8e2f3b" : "#b8463f");
    for (const x of [.78, 1.68]) for (const s of sides) {
      post(art, s * x, .93, -2.3, 1.83);
    }
    frieze(0, 2.76, -2.3, 3.8, .9);
    pediment(art, 0, 3.1, -2.02, 2.05, 1.08, "#23616b", "#b8463f");
    plinth(art, -1.34);
    for (let k = -4; k <= 4; k++) {
      const tip = [k * .085, 3.84 - Math.abs(k) * .05, -1.98];
      stroke([[0, 3.24, -1.98], [k * .03, 3.54, -1.98], tip], gold, 3.6);
      triangle([tip[0] - .045, tip[1], -1.97], [tip[0] + .045, tip[1], -1.97], [tip[0] + k * .02, tip[1] + .17, -1.97], flame);
    }
    for (const s of sides) {
      stroke([[s * .42, 3.24, -1.98], [s * .62, 3.6, -1.98]], linen, 5);
      triangle([s * .54, 3.58, -1.97], [s * .72, 3.58, -1.97], [s * .66, 3.82, -1.97], sun, 4);
      disc(art, s * 1.05, 3.36, -1.98, .13, red);
    }
    block(0, 4.3, -4.9, 2.9, 1.15, 1.2, "#c08a6c", linen, "#8c5460");
    for (let i = -3; i <= 3; i++) face(art, i * .38, 4.55, -4.29, .18, .6, i % 2 ? flame : "#4e2038", i % 2 ? 4 : 0);
    pediment(art, 0, 5.45, -4.28, 1.75, .72, "#4e344e", "#8e3a3e");
  },
  "eleusis-lower-precinct"(art) {
    const { block, frieze, stroke, triangle } = art;
    const crag = ["#754639", "#96503c", "#c99166"];
    for (const [y, w, z, h] of [[.65, 9.6, -5.6, 3.75], [4.4, 6.4, -6.6, .75]]) {
      for (const [x, u] of y < 1 ? [[-(w / 4 + .75), w / 2 - 1.5], [w / 4 + .75, w / 2 - 1.5]] : [[0, w]]) {
        block(x, y, z, u, h, 1, "#b98a70", "#e8b98c", "#8c5460");
        for (let k = 1; k < 5; k++) stroke([[x - u / 2, y + h * k / 5, z + .51], [x + u / 2, y + h * k / 5, z + .51]], "#7f4a48", 1.8);
        block(x, y + h, z + .08, u + .2, .14, 1.16, linen);
      }
    }
    for (const s of sides) {
      triangle([s * 3.2, .5, -4.9], [s * 5.6, .5, -4.9], [s * 4.3, 5.4, -5], crag[1]);
      triangle([s * 2.9, .5, -4.6], [s * 4.3, .5, -4.6], [s * 3.5, 3.3, -4.7], crag[2]);
      spire(art, s * 2.5, 4.5, -5.7, 2.5);
      spire(art, s * 1.95, 4.5, -5.9, 1.8);
    }
    face(art, .25, 5.19, -6.4, 3, .18, linen);
    face(art, .25, 5.37, -6.5, 2.6, .9, "#8e3a3e");
    for (let i = 0; i < 6; i++) post(art, -.95 + i * .48, 5.37, -6.3, .9, .15);
    face(art, .25, 6.27, -6.28, 3, .17, "#23616b");
    pediment(art, .25, 6.44, -6.27, 1.55, .55, "#c99166", "#a8483a");
    for (const x of [.66, 1.62]) for (const s of sides) post(art, s * x, .65, -2.55, 2.3, .3);
    frieze(0, 2.95, -2.55, 3.7, .9);
    pediment(art, 0, 3.29, -2.27, 1.95, .82, "#2f5257", "#8e3a3e");
    plinth(art, -1.34);
    disc(art, 0, 3.55, -2.24, .2, gold);
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8;
      stroke([[0, 3.55, -2.22], [.19 * Math.cos(a), 3.55 + .19 * Math.sin(a), -2.22]], "#8e3a3e", 2.6);
    }
    for (const s of sides) for (let i = 0; i < 3; i++) {
      const x = s * (.45 + i * .3), y = 3.37;
      disc(art, x, y + .24 - i * .05, -2.24, .055, linen);
      stroke([[x, y + .19 - i * .05, -2.24], [x - s * .05, y, -2.24]], linen, 5);
    }
  },
  "north-gate"(art) {
    const { block, stroke, triangle, quad } = art;
    const stoneFace = "#d9a878", shadow = "#96624f";
    for (const [x, h, z] of [[-3.6, 4.6, -7], [-2.2, 3.9, -6.4], [2.3, 3.8, -6.2], [3.7, 4.7, -7]]) {
      block(x, .65, z, 1.3, h - .65, 1, "#f3d2a4", linen, "#a77a6a");
      pediment(art, x, h, z + .51, .72, .4, "#c86a4c", "#a8483a");
      for (const u of [-.27, .27]) face(art, x + u, h - .6, z + .52, .2, .34, dark);
    }
    for (const x of [-2.9, 3]) spire(art, x, .65, -5.4, 4.9);
    for (const s of sides) {
      const x = s * 1.66;
      block(x, .65, -3.2, 1.02, 3.15, .62, stoneFace, linen, shadow);
      for (let k = 1; k < 9; k++) {
        const y = .65 + k * .35;
        stroke([[x - .51, y, -2.88], [x + .51, y, -2.88]], shadow, 1.7);
        for (const u of k % 2 ? [-.2, .28] : [-.3, .08]) stroke([[x + u, y - .35, -2.88], [x + u, y, -2.88]], shadow, 1.4);
      }
      block(x, 3.8, -3.2, 1.2, .16, .76, "#a8483a", linen);
      for (const u of [-.43, 0, .43]) block(x + u, 3.96, -3.2, .26, .34, .7, stoneFace, linen, shadow);
      face(art, x, 2.55, -2.87, .16, .66, dark);
      disc(art, x, 1.95, -2.86, .33, gold);
      disc(art, x, 1.95, -2.85, .24, "#23616b");
      triangle([x - .13, 1.86, -2.84], [x + .13, 1.86, -2.84], [x, 2.12, -2.84], linen);
    }
    block(0, 3.02, -3.15, 2.34, .34, .5, stoneFace, linen, shadow);
    const top = [[-1.14, 3.36, -2.89], [0, 4.3, -2.89], [1.14, 3.36, -2.89]];
    triangle(...top, shadow);
    triangle([-.85, 3.42, -2.88], [.85, 3.42, -2.88], [0, 4.12, -2.88], "#23616b");
    stroke(top, linen, 6);
    disc(art, 0, 3.66, -2.87, .17, linen);
    for (const s of sides) {
      disc(art, s * .065, 3.69, -2.86, .045, dark);
      quad([s * .17, 3.68, -2.86], [s * .72, 3.5, -2.86], [s * .5, 3.46, -2.86], [s * .12, 3.54, -2.86], gold);
    }
  },
  susa(art) {
    const { stroke, triangle, quad } = art;
    const x = .2, y = 1.29, z = -4.22;
    arch(art, x, y, z, 1.42, 1.75, gold);
    arch(art, x, y, z + .01, 1.22, 1.75, blue);
    arch(art, x, y, z + .02, 1.05, 1.75, linen);
    arch(art, x, y, z + .03, .9, 1.75, "#f08f57");
    face(art, x, y, z + .04, 1.8, 1.05, "#ffd08a");
    for (let i = 0; i < 2; i++) {
      const u = x - .45 + i * .9;
      triangle([u - .45, y + 1.02, z + .05], [u + .45, y + 1.02, z + .05], [u + i * .12, y + 1.55 + i * .2, z + .05], "#8d5e78");
    }
    for (const u of [-.6, -.36, .52]) triangle([x + u - .1, y + .7, z + .06], [x + u + .1, y + .7, z + .06], [x + u, y + 1.7 + u * .3, z + .06], "#2f6b55");
    face(art, x, y, z + .07, 1.8, .72, "#2f8f9c");
    for (let i = 0; i < 4; i++) stroke([[x - .7 + i * .1, y + .12 + i * .16, z + .08], [x + .7 - i * .1, y + .12 + i * .16, z + .08]], "#a9e0d6", 1.8);
    for (const s of sides) {
      const u = x + s * .9;
      quad([u, y, z + .12], [u - s * .34, y, z + .12], [u - s * .1, y + 1.6, z + .12], [u, y + 2.55, z + .12], red);
      stroke([[u - s * .34, y, z + .13], [u - s * .1, y + 1.6, z + .13], [u, y + 2.55, z + .13]], gold, 3);
    }
  },
  trachis(art) {
    const { block, stroke, triangle } = art;
    face(art, 0, .65, -3.07, 1.5, 2.2, "#c99a72");
    hearthRoom(art, .65, -3.06, .6, 1.3);
    for (const s of sides) {
      post(art, s * 1.05, .65, -2.85, 2.3, .28);
      face(art, s * 5.6, .65, -4, 2.4, 2.5, "#e8b486");
      face(art, s * 5.6, .65, -3.99, 2.4, .6, "#b9452f");
      for (const u of [-.55, .55]) face(art, s * 5.6 + u, 1.7, -3.98, .5, .8, "#4a2c3e");
      pediment(art, s * 5.6, 3.15, -3.9, 1.45, .7, "#c46a4e", "#78423b");
    }
    block(0, 2.95, -2.85, 2.6, .24, .36, linen, linen, shade);
    pediment(art, 0, 3.19, -2.66, 1.3, .5, "#23616b", "#a8382f");
    for (let i = -20; i <= 20; i++) {
      const x = i * .2, y = 3.25 - .1 * Math.abs(Math.sin(i * .7));
      if (Math.abs(x) < 1.35) continue;
      triangle([x - .14, y, -1.32], [x + .14, y, -1.32], [x, y - .26 - .1 * (i % 3), -1.3], i % 2 ? "#4f7a3c" : "#789a46", 2);
    }
  },
  thetis(art) {
    const { triangle, stroke } = art;
    const y = altar(art, 1.75, -1.85, "#bcd3cc");
    for (let i = 0; i < 9; i++) {
      const at = k => [1.75 + .66 * Math.cos(k * Math.PI / 9), y + .7 * Math.sin(k * Math.PI / 9), -2.05];
      triangle([1.75, y, -2.04], at(i), at(i + 1), i % 2 ? "#e9d9c4" : "#f6b9a2");
      stroke([[1.75, y, -2.02], at(i + .5)], "#a8766e", 1.8);
    }
    stroke(Array.from({ length: 22 }, (_, i) => [.85 + i * .086, .8 + .07 * Math.sin(i * 1.5), -1.3]), "#5fb7c4", 4);
  },
  pherae(art) {
    const { block, frieze } = art;
    for (const s of sides) {
      spire(art, s * 4.9, .65, -2.6, 5);
      post(art, s * .86, .65, -3.04, 2.4, .26);
    }
    hearthRoom(art, .65, -3.07, .68, 1.5);
    block(0, 3.05, -3.04, 2.2, .22, .3, linen, linen, shade);
    frieze(0, 3.74, -1.3, 7.4, .85);
    pediment(art, 0, 4.05, -1.14, 3.7, 1.05, "#2c5a78", "#efe0c2");
    disc(art, 0, 4.55, -1.11, .23, gold);
    for (const s of sides) for (let i = 0; i < 7; i++) {
      const x = s * (.4 + i * .28), y = 4.5 - i * .045;
      art.triangle([x, y - .08, -1.1], [x + s * .26, y + .02, -1.1], [x + s * .04, y + .14, -1.1], i % 2 ? "#7fa064" : "#5c8650", 2);
    }
  },
  "mycenae-palace"(art) {
    const { stroke, triangle } = art;
    const z = -1.84, hide = "#b9682f";
    triangle([-1.6, 3.24, z], [1.6, 3.24, z], [0, 4.62, z], "#e8d4b0");
    stroke([[-1.6, 3.24, z], [0, 4.62, z], [1.6, 3.24, z], [-1.6, 3.24, z]], dark, 4);
    face(art, 0, 3.3, z + .01, .16, .8, red);
    face(art, 0, 4.08, z + .02, .3, .1, dark);
    for (const s of sides) {
      const at = (u, v) => [s * u, v, z + .03];
      triangle(at(1.22, 3.34), at(.5, 3.46), at(.3, 3.98), hide);
      triangle(at(1.22, 3.34), at(.3, 3.98), at(.82, 3.72), hide);
      disc(art, s * .3, 4.03, z + .04, .15, "#8e4a22");
      disc(art, s * .26, 4.02, z + .05, .085, hide);
      stroke([at(.45, 3.8), at(.12, 3.9)], hide, 7);
      stroke([at(1.02, 3.42), at(.92, 3.28), at(.74, 3.3)], hide, 7);
      stroke([at(1.2, 3.36), at(1.38, 3.44), at(1.3, 3.7)], hide, 4);
      for (const y of [1.45, 2.05]) {
        disc(art, s * 1.18, y, -2.32, .14, gold);
        disc(art, s * 1.18, y, -2.31, .065, "#2c5a78");
      }
    }
  },
  "argos-palace"(art) {
    const { stroke } = art;
    hearthRoom(art, .65, -4.4, 1.05, 1.55);
    for (const s of sides) {
      art.quad([s * .72, .65, -4.34], [s * .9, .65, -4.34], [s * .96, 2.6, -4.34], [s * .66, 2.6, -4.34], red);
      face(art, s * .81, 2.6, -4.34, .42, .14, linen);
    }
    face(art, 0, 3.62, -3.08, 4.4, .42, "#2c5a78");
    for (let i = -6; i <= 6; i++) {
      disc(art, i * .34, 3.83, -3.06, .14, linen);
      disc(art, i * .34, 3.83, -3.05, .06, red);
    }
    pediment(art, 0, 4.08, -3.04, 2.3, 1.1, "#a8382f", "#e3a04c");
    disc(art, 0, 4.55, -3.01, .22, gold);
    for (let i = 0; i < 10; i++) {
      const a = i * tau / 10;
      stroke([[.26 * Math.cos(a), 4.55 + .26 * Math.sin(a), -3], [.42 * Math.cos(a), 4.55 + .42 * Math.sin(a), -3]], linen, 3);
    }
  },
  delphi(art) {
    const { stroke, triangle } = art;
    const x = -.34, z = -4.28, bronze = "#b57a3a";
    hearthRoom(art, 1.29, z, .96, 2.35, x, false);
    for (const s of sides) {
      art.quad([x + s * .96, 1.29, z + .06], [x + s * .66, 1.45, z + .06], [x + s * .66, 3.5, z + .06], [x + s * .96, 3.7, z + .06], bronze);
      for (const y of [1.8, 2.45, 3.1]) disc(art, x + s * .82, y, z + .07, .05, flame);
    }
    for (const s of [-1, 0, 1]) stroke([[x, 2.35, z + .08], [x + s * .24, 1.75, z + .08]], gold, 4);
    face(art, x, 2.33, z + .09, .56, .12, gold);
    for (const i of [-1, 1]) stroke(Array.from({ length: 9 }, (_, k) => [x + i * .09 + Math.sin(k * .9 + i) * .08, 2.5 + k * .17, z + .1]), "#cfe0e8", 3 - i);
    face(art, x, 3.82, -3.86, 2.3, .62, "#e8d0ac");
    for (const [a, b] of [[[-.2, 4.32], [-.2, 3.94]], [[-.2, 4.32], [.2, 4.32]], [[-.2, 4.13], [.14, 4.13]], [[-.2, 3.94], [.2, 3.94]]])
      stroke([[x + a[0], a[1], -3.84], [x + b[0], b[1], -3.84]], "#8a5a2a", 6);
    for (const s of sides) {
      for (let i = 0; i < 6; i++) {
        const u = x + s * (.45 + i * .11), v = 3.98 + i * .06;
        triangle([u, v, -3.83], [u + s * .17, v - .02, -3.83], [u + s * .05, v + .15, -3.83], "#4f7a3c", 2);
      }
      spire(art, x + s * 4.4, .65, -3.2, 4.6);
    }
  },
};

export function court(art, name) {
  courts[name]?.(art);
}
