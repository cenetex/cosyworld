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

export function courtyardWings(a) {
  const { block, quad, pin, stroke } = a;
  const slate = "#322532", shadow = "#191527";
  quad([-9.36, 3.86, -4.97], [-1.23, 3.86, -4.97], [-1.23, 4.53, -6.63], [-9.36, 4.53, -6.63], slate);
  block(-5.29, 3.78, -4.95, 8.16, .12, .15, ruby, cream, ink);
  block(5.12, 5.34, -6.22, 8.06, .16, .85, ruby, cream, ink);
  for (const d of sides) {
    const x = 8.29 * d, h = d < 0 ? 3.76 : 5.42;
    block(x, .65, -5.32, 1.77, h - .65, 2.43, "#ac4d3a", cream, "#853344");
    block(x, h, -5.32, 2.01, .17, 2.56, cream, ruby, ink);
    block(x, .65, -5.32, 1.93, .34, 2.5, teal, cream, ink);
    for (const y of d < 0 ? [1.21] : [1.21, 3.38]) {
      a.panel(x, y, -4.09, 1.26, 1.42, a.night ? "#fed27e" : "#6bacc1", 6);
      a.frame(x, y, -4.04, 1.26, 1.42, cream);
      block(x, y, -3.97, .06, 1.45, .05, teal);
      block(x, y + .84, -3.97, 1.32, .07, .05, teal);
    }
  }
  block(-3.13, 4.04, -5.95, 1.65, .61, 1.04, slate, ink, shadow);
  block(-3.13, 4.56, -5.95, 1.81, .13, 1.2, shadow, slate);
  block(-3.13, 4.69, -5.95, 2.14, .12, 1.48, slate, ink, shadow);
  for (const d of sides) {
    const x = -3.13 + d * .48, z = -5.95 + .16 * d, top = 5.53 - .14 * d;
    block(x, 4.81, z, .61, top - 4.81, .61, shadow, slate, slate);
    block(x, top, z, .7, .1, .7, slate, ink, shadow);
    block(x, top + .1, z, .82, .09, .82, shadow, slate);
  }
  awning(a, -3.52, 3.17, -2.43, 3.36);
  for (const d of sides) {
    const left = -3.52 + 1.47 * d, right = 3.52 + 1.47 * d;
    block(left, .65, -2.56, .11, 2.56, .11, ruby, cream, ink);
    block(right, .65, -2.56, .11, 2.56, .11, teal, cream, ink);
    for (const z of [-3.75, -2.56]) {
      pin([right, 3.18, z], [3.52, 4.28, z], .075, teal);
      pin([right, 3.18, z], [3.52, 3.18, z], .055, teal);
    }
    quad([right, 3.18, -2.56], [3.52, 4.28, -2.56], [3.52, 4.28, -3.75], [right, 3.18, -3.75], mint);
    block(right, 3.13, -3.15, .13, .13, 1.31, teal);
    for (const end of sides) roundEnd(a, 3 * d + .91 * end, 1.1, -1.67, .32);
    stroke([[right, 3.27, -2.55], [3.52, 4.37, -2.55]], cream, 3);
  }
  block(3.52, 4.24, -3.15, .13, .13, 1.31, teal);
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
      a.panel((i + .5) * .19, 1.19 + j * .19, -1.75, .19, .19, (i + j) % 2 ? ink : chrome);
}

export function booth({ block, stroke }, d, z) {
  const x = d * 3.32;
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
