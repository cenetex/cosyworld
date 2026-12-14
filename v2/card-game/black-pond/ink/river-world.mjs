import { samples } from "../../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";

const tau = 2 * Math.PI;
const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const ink = "#17182c", basalt = "#434566", jade = "#478391", mint = "#96f9dd";
const gold = "#dfaf61", bone = "#e8dbbb", plum = "#573952";
const sides = [-1, 1];

function crossing({ block, quad, turn, stroke }, far) {
  const sign = far ? -1 : 1;
  const hull = (t, s, h) => {
    const u = 2 * t - 1;
    return [sign * (.62 + u * (2.37 + .26 * h)), .24 + .54 * h + (.37 + .41 * h) * u ** 6,
      -3.69 + .54 * u + s * (.42 + .27 * h) * Math.sin(Math.PI * t)];
  };
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const p = (j, h) => hull((i + j) / 24, s, h);
      quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), i % 2 ? "#683e44" : "#724645");
      quad(p(0, 0), p(1, 0), hull((i + 1) / 24, 0, 0), hull(i / 24, 0, 0), ink);
      if (i % 3 === 0) stroke([p(0, 0), p(0, 1)], ink, 2);
    }
    for (const h of [.27, .87, 1]) stroke(line(34, t => hull(t, s, h)), h === 1 ? gold : ink, 2.6);
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    block(...hull(t, 0, .84), .19, .07, Math.sin(Math.PI * t) * 1.19, ink, "#a67953");
  }
  const post = [sign * 2.28, 1.07, -2.04];
  turn(post[0], .48, post[2], [[0,.13],[.76,.1],[.79,0]], [ink, plum, basalt], 8);
  stroke([hull(1, 0, 1), [sign * 2.61, .99, -2.51], post], gold, 3.2);
  for (let j = 0; j < 3; j++)
    stroke(line(12, t => [post[0] + .119 * Math.cos(t * tau), 1 + .045 * j,
      post[2] + .12 * Math.sin(t * tau)]), gold, 1.8);
  stroke([hull(.36, -1, 1), hull(.53, 1, 1), [sign * 1.26, .32, -2.41]], "#bc8a55", 6);
}

function beacon({ turn, triangle, stroke, roll }, x, z, h) {
  const r = .28;
  turn(x, .43, z, [[0,.32],[.27,.31],[.36,.18],[h-.38,.13],[h-.15,.37],
    [h-.09,.38,gold],[h,.38],[h,0,ink]], [basalt, ink, "#786175", jade], 10);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, u = x + r * Math.cos(a), v = z + r * Math.sin(a);
    const tip = [x + .19 * Math.sin(a), h + .66 + roll() * .54, z];
    triangle([u, h+.43, v], [u-.21, h+.43, v+.04], tip, i % 2 ? mint : "#43bdbc", 4);
    stroke([tip, [tip[0]+.03, tip[1]+.10, z]], mint, 1.25);
  }
}

function threshold({ block, triangle, frieze, column, stroke }, x, z, scale) {
  const p = (u, v, d = 0) => [x + u * scale, .24 + v * scale, z + d * scale];
  for (let j = 0; j < 4; j++)
    block(...p(0, .18 * j), (5 - j * .35) * scale, .18 * scale, (3 - j * .42) * scale, basalt, bone, ink);
  for (const s of sides) {
    column(...p(1.29 * s, .72), 3.04 * scale, .23 * scale);
    block(...p(1.33 * s, .72, -.37), .66 * scale, 3.04 * scale, .38 * scale, basalt);
    for (let j = 0; j < 3; j++)
      block(...p(s * (.92 - .14 * j), .72, -.65 - .36 * j), .16*scale, 3*scale, .35*scale, jade);
  }
  frieze(...p(0, 3.76), 3.89 * scale, scale);
  const roof = [p(-2.14, 4.13), p(0, 4.99), p(2.14, 4.13)];
  triangle(...roof, plum);
  stroke(roof, gold, 3);
  stroke([p(-1.67, 4.21, .02), p(0, 4.84, .02), p(1.67, 4.21, .02)], bone, 1.8);
}

export function riverWorld(g, { id, seed }) {
  const art = atelier(g, samples(seed, id)("crossing"));
  const { block, stone, stroke, triangle, roll } = art;
  const far = id === "greek-aether-bank";
  block(0, 0, -13, 54, .28, 26, ink, "#235369");
  const rocks = ["#393854", "#484a6c", "#678499", "#242844"];
  for (let i = 0; i < 52; i++) {
    const x = (i % 2 ? -1 : 1) * (2.5 + roll() * 19), z = -12 - roll() * 11;
    stone(x, 0, z, 2.3, 1.3 + roll()*3 + Math.min(7, (Math.abs(x)-2)*.76), 2.1, rocks, 0, true);
  }
  for (let i = 0; i < 440; i++) {
    const x = roll()*20-10, z = -2.37-roll()*14, w = .18+roll()*.84;
    const c = Math.abs(x-.95)<roll()*1.7 ? mint : i%4 ? jade : basalt;
    triangle([x,.286,z], [x+w,.286,z+.053], [x-.11,.286,z+.07], c, 6);
    if (i%2) stroke([[x,.29,z],[x+w,.29,z+.053]], c, 1.31);
  }
  const tones = far ? ["#b7bec6", "#c4c5bf", "#9faec2"] : ["#586083", "#4e5272", "#676585"];
  for (let j = 0; j < 7; j++) for (let i = -8; i <= 8; i++) {
    const x = (i + .5 * (j % 2)) * 1.36, z = -1.9 + .74 * j;
    block(x, .08, z, 1.355, .57, .737, basalt, tones[Math.floor(roll()*3)], ink);
    stroke([[x-.67,.652,z-.36],[x+.14,.653,z-.35],[x+.67,.652,z-.36]], jade, 1.06);
  }
  crossing(art, far);
  threshold(art, far ? 1.68 : .95, far ? -7.2 : -14, far ? 1.1 : .73);
  if (!far) for (const s of sides) beacon(art, 2.56*s, -3.64, 3.13);
}

