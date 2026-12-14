import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const cream = "#ffe6b3", ochre = "#ce875b", shadow = "#754455", ink = "#402c43";
const teal = "#195965", bronze = "#df9b56", gold = "#ffd277";
const sides = [-1, 1];
const circle = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(2 * Math.PI * i / n));

function portico({ block, stroke, triangle, frieze, column, tree, cypress, roll }) {
  for (const side of sides) {
    tree(side * 3.65, .65, -2.86, 1.32);
    for (let i = 0; i < 7; i++)
      cypress(side * (.6 + i * 1.12), .65, -9 - roll() * 3, 2.55 + roll() * 2.4);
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

export function academyWorld(g, { id, seed }) {
  const art = atelier(g, samples(seed, id)("academy"));
  const { block, stroke, roll } = art;
  for (let j = 0; j < 16; j++)
    for (let i = -7; i <= 7; i++) {
      const stone = ["#e9bd91", "#eac19f", "#dfa77d", "#f1c499"][Math.floor(roll() * 4)];
      block((i + (j % 2) * .5) * 1.31, .43, 3 - .76 * j, 1.302, .22, .754, shadow, stone);
    }
  for (const r of [1.86, 1.9, 2.04, 2.08])
    stroke(circle(80, a => [r * Math.sin(a), .655, -1.08 + r * Math.cos(a)]), r < 2 ? ink : teal, 2.2);
  portico(art);
}
