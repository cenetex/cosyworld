export const ink = "#302236", ruby = "#9e243b", cream = "#ffe0a1", teal = "#265361";
const cherry = "#e43f50", mint = "#9bdacb", chrome = "#d9f2ef", sides = [-1, 1];

function awning({ quad, stroke }, x, y, z, w) {
  const at = (i, h, depth) => [x + w * (i / 11 - .5), y + h, z + depth];
  for (let i = 0; i < 11; i++) {
    const k = i % 2 ? "#fff4cf" : cherry;
    quad(at(i, .6, -1.3), at(i + 1, .6, -1.3), at(i + 1, 0, 0), at(i, 0, 0), k);
    const lip = [at(i, 0, 0), at(i + .2, -.2, 0), at(i + .8, -.2, 0), at(i + 1, 0, 0)];
    quad(...lip, k);
    stroke(lip, ink, 3);
  }
  stroke([at(0, 0, .01), at(11, 0, .01)], ink, 4);
}

function roundEnd({ triangle, stroke }, x, y, z, r) {
  const rim = Array.from({ length: 21 }, (_, i) =>
    [x, y + r * Math.cos(i * Math.PI / 10), z + r * Math.sin(i * Math.PI / 10)]);
  for (let i = 0; i < 20; i++) triangle([x, y, z], rim[i], rim[i + 1], cream);
  stroke(rim, teal, 4);
}

const brick = "#a94337", fired = "#d16240", basalt = "#352335", slate = "#243345", gold = "#e7a449";
const run = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

export function brickPier({ block, panel }, x, z, base, width, height, depth) {
  const front = z + depth / 2;
  block(x, base, z, width, height, depth, brick, basalt, "#733137");
  for (let i = 0; i < Math.floor(height / .19); i++) {
    const w = Math.min(.4, width * (i % 2 ? .48 : .32));
    const u = x + (i % 3 ? -1 : 1) * (width / 2 - w / 2);
    panel(u, base + .19 * i, front + .009, w, .163, i % 4 ? fired : "#813335");
  }
  block(x, base, z, width + .09, .19, depth + .085, basalt, gold);
  block(x, base + height - .23, z, width + .075, .092, depth + .078, gold, cream, brick);
  block(x, base + height - .136, z, width + .21, .148, depth + .21, basalt, slate, ink);
}

function chimney(a) {
  const { block, dial, frame, panel, quad } = a;
  brickPier(a, 0, -5.55, .65, 2.37, 3.94, 1.92);
  block(0, .65, -5.49, 2.82, .54, 2.05, basalt, cream);
  block(0, 1.19, -5.49, 2.9, .11, 2.17, gold, cream);
  panel(0, 1.32, -4.56, 1.28, 2.84, "#762938");
  frame(0, 1.31, -4.54, 1.32, 2.87, "#cb653f", .09);
  for (let i = -2; i <= 2; i++)
    block(i * .20, 1.43, -4.5, .091, 1.14 - .13 * Math.abs(i), .14, basalt, gold);
  dial(0, 3.38, -4.46, .52);
  for (const d of sides) {
    brickPier(a, d * 1.04, -4.53, .65, .44, 3.68, .55);
    block(d * 1.04, .65, -4.47, .62, .55, .63, basalt, gold);
  }
  for (const [y, w, h, k] of [[4.34, 2.74, .16, ink], [4.5, 2.95, .11, fired], [4.61, 3.32, .16, slate]])
    block(0, y, -5.34, w, h, w * .84, k, basalt, ink);
  for (const d of sides) {
    const x = .66 * d, z = -5.37 + .22 * d, top = 5.94 - .15 * d;
    block(x, 4.77, z, .8, top - 4.77, .87, "#442438", ink, ink);
    for (let i = 0; i < 5; i++)
      panel(x - .28, 4.8 + .18 * i, z + .441, i % 2 ? .2 : .14, .16, "#78373c");
    block(x, top - .13, z, .89, .12, .97, "#632c37", fired, ink);
    block(x, top, z, 1.07, .115, 1.12, ink, basalt);
    for (let j = 0; j < 2; j++) {
      const plume = run(12, t => [
        x + j * .15 + 1.3 * t * t + .16 * Math.sin(t * 9 + d + j * .52),
        top + .115 + t * (1.64 - .29 * j), z - t * .47,
      ]);
      const rim = plume.map(([u, y, v], i) => [u + .024 + .075 * Math.sin(i * Math.PI / 12), y, v]);
      for (let i = 1; i < plume.length; i++)
        quad(plume[i - 1], rim[i - 1], rim[i], plume[i], j ? "#b7bec3" : "#e4d7cc", 13);
    }
  }
}

export function courtyardWings(a, glazing, arch) {
  const { block, quad, pin, stroke, light, night, badge, frame, panel } = a;
  mainStreet(a);
  chimney(a);
  brickPier(a, -4.63, -1.39, .65, .51, 2.92, .5);
  block(-3.52, 3.5, -.71, 3.13, .17, 4.82, ink, teal);
  block(-2.01, 3.47, -.71, .15, .27, 4.82, cherry, cream, ruby);
  for (const z of [-2.61, -1.22, .17, 1.56]) {
    block(-3.52, 3.35, z, 3.13, .19, .14, teal, cream, ink);
    pin([-4.63, 3.36, z], [-3.49, 3.36, z + .59], .062, cream);
  }
  awning(a, -3.52, 3.17, 2.67, 3.18);
  block(-3.74, .65, -1.48, 1.52, .72, .41, brick, cream, basalt);
  block(-3.74, 1.31, -1.48, 1.68, .12, .49, gold, cream, ink);
  block(-3.74, 1.1, -1.23, 1.56, .11, .44, ink, fired);
  pin([-4.64, 2.37, -1.38], [-3.53, 3.42, -1.38], .09, teal);
  for (const d of sides) {
    const x = d * 4.13;
    block(x, .65, -6.67, 6.23, 3.11, .48, "#934038", basalt, brick);
    block(x, .65, -6.27, 6.34, .37, .48, basalt, cream);
    block(x, 3.66, -6.27, 6.47, .17, 1.2, gold, basalt, ink);
    block(x, 3.78, -5.69, 6.57, .16, .24, ink, slate);
    const p = (u, v) => [u * d, 3.91 + .65 * v, -5.59 - 1.16 * v];
    quad(p(1.04, 0), p(7.47, 0), p(7.03, 1), p(1.04, 1), slate);
    for (let i = 0; i < 15; i++) stroke([p(1.2 + i * .43, .03), p(1.2 + i * .41, 1)], "#626374", 2.2);
    block(x, 4.54, -6.75, 6.15, .1, .14, basalt);
    for (let i = 0; i < 3; i++) {
      const u = d * (2.21 + 1.94 * i);
      if (i) glazing(u, 1.23, 1.37, 1.66, -6.31);
      else {
        panel(u, .65, -6.29, 1.45, 2.27, teal);
        frame(u, .65, -6.17, 1.46, 2.27, cream);
        for (const side of sides) {
          glazing(u + side * .33, 1.45, .51, 1.24, -6.14);
          block(u + side * .12, 1.16, -5.92, .07, .29, .064, gold);
        }
      }
      arch(u, 2.92, -6.22, .74, .58);
      brickPier(a, u + d * .97, -6.17, .65, .37, 3.1, .59);
    }
    const pier = d * 3.18;
    block(pier, 2.14, -5.69, .23, .44, .32, cream, gold, gold, 4);
    for (const y of [2.09, 2.57]) block(pier, y, -5.69, .33, .08, .39, teal, gold);
    light(pier, 2.36, -5.38, night ? 1.2 : .65);
    brickPier(a, 7.15 * d, -5.64, .65, .62, 3.31, 1.75);
    badge(d * 5.08, 2.61, -5.79, .87);
    brickPier(a, 4.84 * d, -2.87, .65, .31, 2.39, .42);
    const right = 3.54 + 1.3 * d;
    pin([right, 3.08, -2.87], [3.54, 4.02, -2.87], .07, teal);
    quad([right, 3.08, -2.87], [3.54, 4.02, -2.87], [3.54, 4.02, -4.25], [right, 3.08, -4.25], mint);
    block(right, 3.03, -3.57, .11, .12, 1.52, teal);
    for (const end of sides) roundEnd(a, 3 * d + .91 * end, 1.1, -1.67, .32);
  }
  awning(a, -3.54, 3.08, -2.87, 2.96);
  for (const d of sides) {
    block(d * 2.24, .65, -2.87, .1, 2.45, .12, teal);
    block(d * 3.54, 3.01, -2.87, 2.8, .1, .14, teal);
  }
  block(3.54, 3.99, -3.57, .13, .12, 1.52, teal);
}

function mainStreet(a) {
  const { block, pin, triangle, panel, night } = a;
  for (const d of sides) {
    const u = d * 11.49;
    block(u, .25, -6, 7.75, .36, 10, basalt, "#754850");
    block(u, .61, -6.82, 7.74, .052, 2.13, basalt, "#bd846b");
    for (let j = 0; j < 4; j++)
      block(u + j * d * 1.4 - d * 2.2, .61, -4.45, .8, .012, .083, cream);
    for (let i = 0; i < (d > 0 ? 3 : 1); i++) {
      const x = d * (9.84 + i * 3.57), z = d < 0 ? -7.58 : -9.11 - i * .58, h = i === 1 ? 4.86 : 3.41;
      const tint = [d < 0 ? ruby : teal, "#ca6d41", "#a53e3d"][i];
      block(x, .44, z, 3.55, h, 2.21, tint, basalt, ink);
      block(x, h + .38, z, 3.61, .23, 2.5, ink, cream);
      for (let j = -1; j <= 1; j++) {
        const b = x + j * 1.04;
        panel(b, .92, z + 1.12, .94, 1.42, night || d < 0 ? "#ffa840" : "#669499", 6);
        block(b, 1.78, z + 1.15, .94, .05, .1, basalt);
        if (i === 1) panel(b, 3.32, z + 1.12, .78, 1.34, "#542f3b");
      }
      block(x, .57, z + 1.22, 3.48, .3, .44, ink, cream);
      if (i < 2 && d < 0) awning(a, x, 2.68, z + 2.05, 3.47);
      else block(x, 2.45, z + 1.45, 3.49, .21, 1.27, cream, tint);
    }
    for (let j = 0; j < 2; j++) {
      const x = d * (8.15 + j * 5.74);
      block(x, .42, -5.87, .125, 5.17, .125, basalt);
      block(x, 5.19, -5.87, 1.26, .1, .14, basalt);
      for (const dx of [-.46, .46]) {
        block(x + dx, 5.29, -5.87, .1, .16, .1, cream, teal);
        const wire = run(14, t => [x + dx + d * 5.74 * t, 5.41 - .53 * Math.sin(Math.PI * t), -5.87]);
        for (let k = 1; k < wire.length; k++) pin(wire[k - 1], wire[k], .019, ink);
      }
    }
    if (d > 0) for (let i = 0; i < 6; i++) {
      const x = d * (6.17 + 2.77 * i), h = 4.13 + 2 * Math.abs(Math.sin(i * 2 + d));
      block(x, .2, -14.95, 2.76, h, 2.16, "#6b5362", slate);
      block(x + .6, h, -14.9, .44, .61, .62, basalt);
      for (let j = -1; j <= 1; j++) panel(x + j * .81, h - .95, -13.86, .38, .65, night ? gold : "#a4867b");
    }
    maple(a, d * 6.48, -3.76, 1.04);
    maple(a, d * 12.03, -5.34, 1.22);
  }
  block(0, .31, 3.69, 16.8, .34, .11, ink, "#a54830");
  for (let i = -8; i < 8; i++) block(i + .5, .42, 3.79, .98, .23, .19, brick, "#d79366", basalt);
  block(-10.84, .43, -2.43, 6.98, .20, 2.54, teal, "#71944a");
  for (let j = 0; j < 4; j++) {
    const z = -2.69 - j * .37;
    block(-10.7, .62, z, 5.32, .23 + j * .31, .26, basalt, ruby);
    block(-10.7, .85 + .31 * j, z, 5.54, .092, .35, gold, cream);
  }
  for (const x of [-13.18, -8.23]) {
    block(x, .65, -3.93, .061, 2.74, .06, basalt);
    triangle([x, 3.33, -3.93], [x + .68, 3.19, -3.96], [x, 2.97, -3.93], cherry, 5);
  }
  for (let j = 0; j < 6; j++) block(-8.5 - j * .91, .631, -1.89, .052, .01, 1.18, cream);
  const yellow = "#ffb327";
  block(8.94, .96, -3.35, 3.48, 1.2, 1.17, yellow, cream, gold);
  block(7.12, .96, -3.35, .49, .58, 1.15, yellow, gold);
  for (let j = 0; j < 6; j++) panel(7.55 + j * .53, 1.52, -2.753, .46, .49, slate);
  for (const y of [1.06, 1.38, 2.06]) block(8.94, y, -2.74, 3.49, .067, .062, ink);
  for (const x of [7.61, 10.1]) {
    for (let i = 0; i < 12; i++) {
      const p = (j, r, z) => [x + r * Math.sin(j * Math.PI / 6), .94 + r * Math.cos(j * Math.PI / 6), z];
      triangle([x, .94, -2.67], p(i, .34, -2.67), p(i + 1, .34, -2.67), ink);
      triangle([x, .94, -2.66], p(i, .14, -2.66), p(i + 1, .14, -2.66), chrome);
    }
  }
}

function maple({ tree, triangle }, x, z, size) {
  tree(x, .6, z, size, false, ["#671f32", "#aa2a2e", "#c65020", "#ed9124", "#fbb548"]);
  for (let i = 0; i < 11; i++) {
    const u = x + size * Math.sin(i * 2.4) * 1.64;
    const y = .85 + .25 * i, depth = z + .91 + .51 * Math.cos(i * 2.4);
    const k = i % 2 ? "#ce4c1a" : gold;
    triangle([u - .07, y, depth], [u + .06, y + .078, depth], [u, y - .054, depth + .034], k, 14);
  }
}

export function glasshouse(a, exit) {
  const { quad, stroke, pin, roll, block, night } = a;
  for (const d of sides) {
    for (let i = 0; i < 6; i++) {
      const z = -4 + i * 1.1;
      const roof = (x, t) => [d * x, 5.46 - .34 * x, z + t];
      quad(roof(.1, .17), roof(3.82, .17), roof(3.82, .24), roof(.1, .24), night ? teal : chrome, 6);
      const x = d * (1.46 + .99 * roll()), y = 3.88 + .37 * roll();
      pin([x, 5.36 - .34 * Math.abs(x), z], [x, y, z], .018, teal);
      for (let j = 0; j < 6; j++) {
        const u = (j % 2 ? 1 : -1) * (.1 + .43 * roll()), v = y - j * .145;
        quad([x, v, z], [x + u * .6, v + .1, z], [x + u, v - .18, z], [x + u * .23, v - .16, z + .05],
          j % 2 ? "#367449" : "#a5cf4b", 2);
        stroke([[x, v, z], [x + u, v - .18, z]], cream, 1.6);
      }
      pin([x, y, z], [x, y - .76, z], .014, teal);
    }
    for (const z of d === exit ? [-1.31] : [-1.31, 1.64]) roundEnd(a, 2.17 * d, 1.26, z, .31);
    block(d * 3.86, 4.08, -.74, .14, .15, 6.84, teal, mint);
  }
}

export function lunchCounter(a) {
  const { quad, stroke } = a;
  awning(a, 0, 3.8, -2, 5.62);
  const edge = Array.from({ length: 16 }, (_, i) => {
    const side = i < 8 ? -1 : 1;
    const theta = (i < 8 ? 7 - i : i - 8) * Math.PI / 14;
    return h => [side * (1.13 + .61 * Math.sin(theta)), h, -2.51 + .75 * Math.cos(theta)];
  });
  for (let i = 1; i < edge.length; i++) {
    const p = edge[i - 1], q = edge[i];
    const band = (low, high, k) => quad(p(low), q(low), q(high), p(high), k);
    band(.65, .82, teal);
    band(.82, 1.75, cherry);
    band(1.75, 1.91, chrome);
    stroke([p(1.91), q(1.91)], ink, 3);
    quad(p(1.91), q(1.91), [q(1.91)[0], 1.91, -2.83], [p(1.91)[0], 1.91, -2.83], cream);
  }
  for (let i = -6; i < 6; i++)
    for (let j = 0; j < 2; j++)
      a.panel((i + .5) * .19, 1.19 + j * .19, -1.75, .19, .19, (i + j) % 2 ? "#502e3b" : "#edbe98");
}

export function booth({ block, stroke }, d, z) {
  const x = d * 3.32;
  const end = d * 4.74;
  block(end, .65, z + .23, .26, 1.5, 1.52, cherry, cream, ruby);
  block(end, 2.16, z + .23, .31, .08, 1.56, teal, chrome, ink);
  for (let j = 0; j < 6; j++) {
    const u = end - d * .14, v = z - .41 + .25 * j;
    stroke([[u, 1, v], [u, 2.15, v]], ruby, 3.2);
  }
  block(x + d * 1.02, 1.51, z, .23, .23, .14, chrome, cream, ink);
  block(x + d * 1.02, 1.74, z, .14, .06, .07, cream);
  block(x, 1.41, z, 2.94, .1, .8, chrome, "#f5cf9d", teal);
  for (const side of sides) {
    const leg = x + side * 1.13;
    block(leg, .65, z, .11, .76, .12, chrome, chrome, teal);
    const seat = x + side * .69;
    const pull = d === 1 && side === 1 && z > 0 ? .24 : 0;
    block(seat, .65, z + .63 + pull, 1.29, .43, .46, ruby, cherry, ruby);
    block(seat, 1.08, z + .82 + pull, 1.29, .62, .13, cherry, cream, ruby);
    for (let i = -2; i <= 2; i++)
      stroke([[seat + i * .23, 1.11, z + .89 + pull], [seat + i * .23, 1.66, z + .89 + pull]], ruby, 3);
  }
}

export function lockers({ block, panel }, side, distance = 4.16) {
  const x = side * distance;
  block(x, .65, -2.7, 1.57, 2.89, .55, ink, cream);
  for (let i = -1; i <= 1; i++) {
    const u = x + i * .5;
    block(u, .77, -2.4, .475, 2.7, .09, i === 0 ? ruby : cherry, cream, ruby);
    for (const y of [.98, 3.11])
      for (let j = 0; j < 3; j++) panel(u, y + .066 * j, -2.34, .27, .026, ink);
    block(u - .14, 1.97, -2.32, .075, .27, .08, chrome, cream, teal);
  }
}

export function labRoof({ block, quad, pin, night }) {
  for (let i = -1; i <= 1; i++) {
    const x = 3.38 * i;
    const left = [x - 1.69, 4.23, -2.89], peak = [x + 1.42, 5.38, -2.89];
    quad(left, peak, [peak[0], 5.38, 3.12], [left[0], 4.23, 3.12], teal);
    quad(peak, [x + 1.69, 4.23, -2.89], [x + 1.69, 4.23, 3.12], [peak[0], 5.38, 3.12], night ? teal : chrome, 6);
    for (const z of [-2.89, -.56, 2.86]) {
      pin([left[0], 4.23, z], [peak[0], 5.38, z], .065, mint);
      pin([peak[0], 5.38, z], [x + 1.69, 4.23, z], .075, teal);
    }
    block(x + 1.42, 5.33, .14, .14, .12, 6.24, ink);
    block(x - 1.69, 4.15, .14, .1, .12, 6.24, teal);
  }
}

export function cabinet({ panel, frame, block, night }, side) {
  const x = 3.72 * side;
  block(x, .65, -2.81, 2.14, 3.36, .48, teal, mint, ink);
  panel(x, 1.56, -2.54, 1.98, 2.32, night ? "#304767" : "#4b999b", 6);
  for (let j = 0; j < 3; j++) {
    const y = 1.59 + .74 * j;
    block(x, y, -2.45, 2.1, .055, .27, mint, chrome, teal);
    for (let i = 0; i < 4; i++) {
      const u = x + (i - 1.5) * .46, h = (j + i) % 2 ? .37 : .5;
      panel(u, y + .06, -2.46, .26, h, [chrome, "#ffad45", mint, "#78ccde"][(i + j) % 4]);
      panel(u, y + .06 + h, -2.46, .18, .07, ink);
      panel(u, y + .13, -2.44, .21, .14, cream);
    }
  }
  frame(x, 1.56, -2.25, 2.07, 2.4, mint);
  block(x, 1.56, -2.25, .04, 2.4, .08, chrome);
}

export function workbench({ block }, x, z, night) {
  block(x, .65, z, 1.65, .76, .81, teal, mint, teal);
  block(x, 1.39, z, 1.95, .12, .92, ink, "#242437", teal);
  for (const d of sides) {
    block(x + d * .39, .7, z + .41, .74, .64, .036, mint);
    block(x + d * .22, 1.21, z + .44, .26, .05, .05, ink);
  }
  if (!night) block(x - .46, 1.512, z, .34, .003, .87, "#596778");
}
