import { samples } from "../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const cream = "#ffe6b3", ochre = "#ce875b", shadow = "#754455", ink = "#402c43";
const teal = "#487361", bronze = "#df9b56", gold = "#ffd277";
const sides = [-1, 1];
const circle = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(2 * Math.PI * i / n));

function portico({ block, stroke, triangle, frieze, column, tree }) {
  for (const side of sides) {
    tree(side * 3.65, .65, -2.86, side > 0 ? 1.32 : 1.11);
    for (const u of [-.6,.6]) block(side*2.29+u,.65,-1.89,.23,.41,.4,shadow);
    block(side*2.29,1.06,-1.89,1.76,.14,.54,teal,cream);
    for (let i = 0; i < 2; i++) column(side * (1.24 + 1.38 * i), .95, -4.07, 3.08, .21);
    block(side * 2.34, .95, -5.16, 2.54, 3.08, .35, teal);
    for (let i = 0; i < 9; i++)
      block(side * (1.19 + .26 * i), .96, -4.96, .228, 2.97, .08, i % 2 ? "#246675" : teal);
    for (const y of [1.21, 3.71]) block(side * 2.34, y, -4.88, 2.51, .07, .1, bronze);
  }
  for (let j = 0; j < 3; j++)
    block(0, .65 + j * .1, -4.5, 7.65 - .4 * j, .1, 3.34 - .63 * j, ochre, cream, shadow);
  frieze(0, 4.03, -4.18, 6.76);
  const roof = [[-3.62, 4.39, -3.81], [0, 5.46, -3.81], [3.62, 4.39, -3.81]];
  triangle(...roof, "#9e3940");
  stroke(roof, cream, 4.3);
  for (let i = -8; i <= 8; i++) {
    const x = i * .29;
    stroke([[x - .13, 4.44, -3.79], [x, 5.24 - Math.abs(x) * .29, -3.79],
      [x + .13, 4.44, -3.79]], gold, 3.9);
  }
}

function grove({ block, tree, cypress, stone, roll }) {
  block(0, 0, -12, 37, .58, 9, "#376253", "#879352");
  for (let i = -13; i <= 13; i++) {
    const x = i * 1.2;
    if (i % 3) cypress(x, .58, -10 - roll() * 4, 2.3 + roll() * 2.85);
    stone(x, .58, -9.9, 1.94, .42 + roll() * .84, 1.27, ["#203d38", "#2c493a", "#384e2f"], 2, true);
  }
  tree(-4.72, .58, -8.5, 1.25);
  tree(3, .58, -8.6, 1.13, true);
}

function borders({ roll, triangle, stroke }) {
  for (const side of sides) for (let i = 0; i < 125; i++) {
    const z = -1.38 - roll() * 4.88, x = side * (2.92 + roll() * 3.58);
    const h = .71 + roll() * .42;
    for (let j = 0; j < 4; j++) {
      const bend = roll() * .48 - .24;
      const tip = [x + bend, h + roll() * .16, z - .09];
      triangle([x - .059, .65, z], [x + .054, .65, z], tip, j % 2 ? "#6b873d" : "#345543", 2);
      if (j === 1) stroke([[x, .65, z], tip], "#d7d269", 1.42);
    }
    if (i % 3 === 0)
      triangle([x - .081, h + .02, z], [x, h - .074, z], [x + .062, h + .062, z],
        i % 2 ? "#f96545" : "#ffdf9f");
  }
}

function lamp({ turn, block, stroke, quad }, x, y, z, night) {
  block(x, y, z, .022, .52, .022, ink);
  const pane = (i, h, r) => [x + r * Math.cos(i * Math.PI / 4), y + h, z + r * Math.sin(i * Math.PI / 4)];
  if (night) for (let i = 0; i < 8; i++)
    quad(pane(i, -.42, .145), pane(i + 1, -.42, .145), pane(i + 1, -.17, .165), pane(i, -.17, .165),
      i % 2 ? "#ffb451" : "#ffe286", 4);
  turn(x, y - .55, z, [[0, .025], [.09, .14], [.13, .14, ink], [.38, .16, night ? gold : cream],
    [.43, .19, ink], [.55, .03, bronze]], [ochre, bronze], 8);
  for (let i = 0; i <= 4; i++) {
    const at = (h, r) => pane(i, h, r);
    stroke([at(-.53, .025), at(-.42, .142), at(-.17, .162), at(-.12, .19)], ink, 1.56);
  }
}

function porch({ block, stroke, column, frieze, tree, quad }) {
  tree(3.37, .65, -4.52, 1.39, true);
  for (const side of sides) {
    column(side * 3.02, .65, -1.81, 3.47, .24);
    column(side * 4.84, .65, -1.81, 3.47, .24);
    block(side * 5.9, .65, -6, 8, .74, .56, ochre, cream);
  }
  frieze(0, 4.12, -1.81, 13);
  block(0, 4.48, -1.81, 13, .32, 3.7, shadow);
  const step = x => [x, .83 - .06 * Math.exp(-((x + .92) ** 2) * 7), -1.84];
  for (let i = 0; i < 36; i++) {
    const a = step(-2.5 + i / 9), b = step(-2.5 + (i + 1) / 9);
    quad(a, b, [b[0], .83, -4.27], [a[0], .83, -4.27], cream);
    quad(a, b, [b[0], .65, -1.84], [a[0], .65, -1.84], ochre);
    stroke([a, b], gold, 2.4);
  }
  for (const x of [-1.92, .09]) {
    block(x, .83, -2.95, .42, .12, .74, shadow, cream);
    block(x, .95, -2.95, .28, .36, .61, ochre, cream, shadow);
    block(x, 1.31, -2.95, .44, .092, .76, teal);
  }
  block(-.92, 1.4, -2.95, 2.97, .18, .85, cream, "#fff1c1", ochre);
  for (const r of [.16, .22, .34]) stroke(circle(36, a => {
    const x = -.92 + r * Math.sin(a), z = -2.32 + .6 * r * Math.cos(a);
    return [x, .835 - (.83 - step(x)[1]) * (4.27 + z) / 2.43, z];
  }), ochre, 1.3);
}

function court({ block, stroke, column, frieze, facade, quad }, night) {
  for (const side of sides) {
    for (let j = 0; j < 3; j++) column(side * 2.96, .65, -1.48 - 2.1 * j, 3.61, .24);
    block(side * 5.71, 4.26, -3.4, 5.89, .28, 5.89, shadow, cream);
    block(side * 6.61, .65, -6.5, 7, 3.61, .39, ochre);
    facade(side * 5.3, .65, -6.3, 3.9, 3.55);
    block(side * 3.22, .65, -5.9, .22, 3.61, .22, "#e8b486", cream, shadow);
  }
  block(0, .65, -6.17, 6.68, 3.61, .4, "#a24139");
  frieze(0, 4.26, -6.03, 18);
  block(0, .65, -5.91, 6.68, .63, .24, teal, gold);
  block(0, 1.29, -5.91, 6.68, .075, .28, bronze);
  column(1.96,.65,-1.59,3.61,.23);
  block(2.58,4.26,-2.18,1.86,.27,2.72,teal,cream);
  for(const z of [-1.68,-3.22]) block(2.39,.65,z,.47,.4,.23,ochre);
  block(2.39,1.05,-2.46,.62,.12,2.11,teal,cream);
  quad([1.42,.653,-4.07],[3.27,.653,-4.07],[2.71,.653,1.34],[.59,.653,.31],shadow);
  for(const r of [.99,1.05,1.36])
    stroke(circle(64,a=>[.05+r*Math.sin(a),.659,-.57+r*Math.cos(a)]),teal,3.61);
  const light = night ? "#b7c4e7" : "#ffe6a9";
  const point = (x, y, r, a) => [x + r * Math.sin(a), y + r * Math.cos(a), -5.955];
  for (const r of [.29, .99, 1.09, 1.34])
    stroke(circle(84, a => point(0, 2.82, r, a)), light, r === 1.34 ? 3.64 : 1.85);
  for (let j = 0; j < 6; j++) {
    const [x, y] = point(0, 2.82, .54, j * Math.PI / 3);
    stroke(circle(52, a => point(x, y, .54, a)), cream, 2.5);
  }
  for (const side of sides)
    stroke(circle(48, a => point(side * 2.05, 2.82, .48, a)), bronze, 2.6);
  quad([-1.48, .652, -1.34], [1.91, .652, -1.34], [2.64, .652, -5.7],
    [-.75, .652, -5.7], night ? "#b1b3cf" : "#ffdc8f");
}

function walk({ block, column, tree, stroke, triangle, roll }) {
  for (let j = 0; j < 5; j++) {
    const z = -1.5 - j * 1.86;
    column(-1.99, .65, z, 3.64, .205);
    if (j % 2 === 0) column(3, .65, z, 3.64, .205);
    block(0, 4.27, z, 6.36, .23, .24, shadow, bronze);
    block(0, 4.5, z, 6.44, .09, 1.86, "#9d5537");
  }
  for (const x of [-1.99, 3]) block(x, 4.18, -5.2, .52, .17, 9.23, teal, cream);
  tree(4.36, .65, -5.52, 1.39, true);
  tree(-4.74, .65, -4.86, 1.21);
  for (const side of sides) {
    const x = side * 3.97;
    block(x, .65, -4.9, 4.76, .28, 6.23, shadow, "#536837");
    block(x, .65, -1.74, 4.84, .34, .23, ochre, cream);
    block(side * 1.54, .65, -4.92, .18, .34, 6.51, ochre, cream);
    for (let i = 0; i < 190; i++) {
      const p = side * (1.68 + roll() * 3.96), z = -1.97 - roll() * 5.7;
      const h = .99 + .53 * roll(), tip = [p + .096, h, z];
      triangle([p - .064, .93, z], [p + .056, .93, z], tip, i % 2 ? "#9ca644" : "#447342", 2);
      if (i % 3) continue;
      stroke([[p, .93, z], tip], "#668148", 1.47);
      for (let k = -1; k <= 1; k++)
        triangle(tip, [p + k * .072, h + .08, z], [p + k * .083 + .07, h + .12, z + .04],
          i % 2 ? "#f87967" : cream);
    }
  }
}

function studio(art, gallery, night) {
  const { block, column, stroke, frieze, quad, turn } = art;
  const plaster = gallery ? "#3d767a" : "#c06342";
  const wood = "#7e4037", pine = "#d18745";
  block(-2.79, .65, -4.7, 8.04, 4.64, .34, plaster);
  block(5.11, .65, -4.7, 4.76, 4.64, .34, plaster);
  block(1.98, 3.6, -4.7, 1.51, 1.69, .34, plaster);
  for (const x of [1.24, 2.73]) column(x, .65, -4.39, 2.95, .142);
  for (const [x, w] of [[-2.79, 8.04], [5.11, 4.76]]) {
    block(x, .65, -4.48, w, .73, .16, shadow);
    block(x, 1.38, -4.48, w, .08, .2, bronze);
  }
  frieze(0, 3.6, -4.45, 14.5);
  block(0, 4.2, -1.44, 16, .38, 7, wood);
  for (const side of sides) {
    block(side * 5.1, .65, -2.1, .17, 3.55, 5, plaster);
    block(side * 5.03, .65, -2.1, .18, .73, 5, shadow);
    block(side * 5.03, 1.38, -2.1, .21, .08, 5, bronze);
    column(side * 4.58, .65, -2, 3.55, .2);
  }
  for (let i = -5; i <= 5; i++) block(i * 1.28, 4, -2.4, .15, .3, 5, shadow);
  if (gallery) {
    for (const [x, w, h] of [[-3.72, 1.08, 1.37], [-2.16, 1.4, .98], [-.37, 1.57, 1.6], [3.98, 1.24, 1.48]]) {
      block(x, 2.46 - h / 2, -4.522, w, h, .03, "#a3bba0");
      block(x, 2.51 - h / 2, -4.499, w - .099, h - .1, .029, "#84a999");
      block(x, 2.81 + h / 2, -4.486, .055, .06, .114, bronze);
      stroke([[x - w * .37, 2.46 + h / 2, -4.49], [x, 2.84 + h / 2, -4.49],
        [x + w * .37, 2.46 + h / 2, -4.49]], ink, 1.35);
    }
    for (let i = 0; i < 5; i++) {
      const x = 1.95 - i * 1.62;
      quad([x, .652, -4.2], [x + 1.08, .652, -4.2], [x + .21, .652, -.71],
        [x - .87, .652, -.71], night ? "#abbddd" : "#fff2c2");
    }
    return;
  }
  function table(x, z, w, h, d) {
    for (const side of sides) for (const end of sides)
      block(x + side * (w / 2 - .1), .65, z + end * (d / 2 - .1), .12, h, .11, wood, pine, shadow);
    block(x, .65 + h, z, w, .11, d, wood, pine, shadow);
    block(x, .58 + h, z, w - .17, .09, d - .12, bronze);
  }
  table(-1.27, -2.99, 2.75, .72, .95);
  table(1.34, -2.36, .74, .42, .67);
  for (const side of sides) block(1.34 + side * .32, 1.1, -2.63, .11, .81, .1, wood);
  for (let i = 0; i < 3; i++) block(1.34, 1.46 + i * .18, -2.63, .76, .098, .11, pine);
  for (let i = 0; i < 3; i++) {
    const y = 1.85 + i * .58;
    block(-1.39, y, -4.28, 3.44, .11, .46, wood, pine);
    for (let j = 0; j < 6; j++) {
      const x = -2.68 + j * .47;
      turn(x, y + .11, -4.26, [[0, .082], [.21, .14], [.27, .112, bronze], [.31, .069], [.34, 0]],
        [ochre, cream, teal, shadow].slice(i % 2), 10);
    }
  }
  block(3.81, 3.29, -4.19, 1.78, .08, .1, bronze);
  const fold = (i, t) => [3.15 + i * .073, 3.32 - t * (1.53 + .13 * Math.sin(i * .34)),
    -4.17 + (i % 2) * .062 + t * .083];
  for (let i = 0; i < 18; i++) {
    quad(fold(i, 0), fold(i + 1, 0), fold(i + 1, 1), fold(i, 1), i % 2 ? teal : "#308686");
    for (const t of [.13, .84, .9]) stroke([fold(i, t), fold(i + 1, t)], gold, 2.8);
  }
  block(-1.51, 1.48, -2.91, 1.29, .09, .55, cream);
  for (let j = 0; j < 4; j++) column(-2 + j * .324, 1.57, -2.91, .67, .052);
  block(-1.5, 2.24, -2.91, 1.29, .08, .36, teal);
  for (let i = 0; i < 3; i++) block(-.56, 1.48 + .076 * i, -3 + i * .03, .43, .076, .46, pine, cream);
}

export function academyWorld(g, { id, seed, night }) {
  const art = atelier(g, samples(seed, id)("academy"));
  const { block, stroke, roll } = art;
  for (let j = 0; j < 16; j++)
    for (let i = -7; i <= 7; i++) {
      const stone = ["#e9bd91", "#eac19f", "#dfa77d", "#f1c499"][Math.floor(roll() * 4)];
      block((i + (j % 2) * .5) * 1.31, .43, 3 - .76 * j, 1.302, .22, .754, shadow, stone);
    }
  const rim = (i, r) => [r * Math.sin(i * Math.PI / 60), .654, -1.08 + r * Math.cos(i * Math.PI / 60)];
  const tile = (i, r) => [r * Math.sin(i * Math.PI / 60), .657, -1.08 + r * Math.cos(i * Math.PI / 60)];
  for (let i = 0; i < 120; i++) {
    art.quad(rim(i, 1.87), rim(i + 1, 1.87), rim(i + 1, 2.04), rim(i, 2.04), i % 2 ? teal : ink);
    art.quad(tile(i, 1.95), tile(i + .5, 2.03), tile(i + 1, 1.95), tile(i + .5, 1.88), i % 2 ? bronze : cream);
  }
  for (let i = 0; i < 135; i++) {
    const x = roll() * 11 - 5.5, z = roll() * 6 - 3;
    stroke([[x, .653, z], [x + .083, .653, z + .008], [x + .14, .653, z]], i % 2 ? ochre : cream, 1.2);
  }
  grove(atelier(g, samples(seed, "greek-academy")("grove")));
  if (id === "greek-academy" || id.endsWith("-porch")) borders(art);
  if (id === "greek-academy") portico(art);
  else if (id.endsWith("-porch")) porch(art);
  else if (id.endsWith("-court")) court(art, night);
  else if (id.endsWith("-walk")) walk(art);
  else studio(art, id.endsWith("-gallery"), night);
  if (id.endsWith("-walk")) {
    for (const z of [-1.5, -5.22, -8.94]) lamp(art, .34, 3.96, z, night);
  } else {
    const courtLight = id.endsWith("-court"), near = id.endsWith("-porch");
    const z = courtLight ? -5.89 : near ? -1.86 : -4.12;
    for (const side of sides) lamp(art, side * (near ? 1.88 : 1.96), 3.91, z, night);
  }
}
