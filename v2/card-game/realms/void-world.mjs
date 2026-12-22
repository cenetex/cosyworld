import { samples } from "../landscape/relief.mjs";
import { frontierLayout, socketNumber, voidNumber } from "../rules.mjs";

const gold = "#efb966", sun = "#ffefb5", bronze = "#896042";
const ink = "#191629", slate = "#343153", frost = "#98f4fa";
const tau = 2 * Math.PI;
const along = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
const ring = (x, y, z, r, a) => [x + r * Math.sin(a), y, z + r * Math.cos(a)];

function masonry({ triangle, stroke }) {
  function strip(a, b, tone, tag = 6) {
    for (let i = 1; i < a.length; i++) {
      const col = Array.isArray(tone) ? tone[i % tone.length] : tone;
      triangle(a[i - 1], a[i], b[i], col, tag);
      triangle(a[i - 1], b[i], b[i - 1], col, tag);
    }
  }
  function drum(x, y, z, r, h, tone = slate, n = 32) {
    const base = along(n, (t) => ring(x, y, z, r, t * tau));
    const rim = along(n, (t) => ring(x, y + h, z, r, t * tau));
    strip(base, rim, [ink, "#211f39", "#242342", "#282844"]);
    for (let i = 0; i < n; i++)
      triangle([x, y + h, z], rim[i], rim[i + 1], tone, 6);
    stroke(rim, bronze, 1.2);
  }
  function glint([x, y, z], r, tone = sun) {
    const top = [x, y + r, z], bottom = [x, y - r, z];
    const ribs = along(4, (t) => ring(x, y, z, r * .38, t * tau));
    for (let i = 0; i < 4; i++) {
      triangle(top, ribs[i], ribs[i + 1], tone, 4);
      triangle(bottom, ribs[i], ribs[i + 1], gold, 4);
    }
    stroke([[x - r, y, z], [x, y, z + r * .4], [x + r, y, z]], tone, 1);
  }
  return { strip, drum, glint };
}

function numberedDiadem(g, number) {
  const { strip, glint } = masonry(g);
  const prime = socketNumber(number);
  for (const side of [-1, 1]) {
    const point = (u, v, depth) => [
      side * (.21 + u * 2.35),
      5.35 + v + (prime ? .51 - u * .59 : .38 * Math.sin(u * Math.PI) - .19 * u),
      -6.32 + depth + .62 * u * u,
    ];
    const edge = (v, depth) => along(24, (t) => point(t, v, depth));
    strip(edge(-.14, 0), edge(.14, 0), ink);
    strip(edge(-.14, 0), edge(-.23, -.12), bronze);
    strip(edge(.14, 0), edge(.19, -.09), gold);
    g.stroke(edge(-.14, 0), gold, 1.85);
    const count = side < 0 ? Math.floor(number / 10) : number % 10;
    for (let j = 0; j < count; j++) {
      const cut = (u, v) => point(.5 + .107 * (j - (count - 1) / 2) + u, v, .018);
      const jewel = [cut(0, .127), cut(.033, 0), cut(0, -.127), cut(-.033, 0)];
      g.triangle(jewel[0], jewel[1], jewel[3], side < 0 ? "#ffe391" : "#97efff", 4);
      g.triangle(jewel[2], jewel[1], jewel[3], side < 0 ? gold : "#65b6dd", 4);
    }
    glint(point(1, 0, .05), .21);
  }
  glint([0, prime ? 5.79 : 5.37, -6.3], prime ? .36 : .29, prime ? sun : frost);
}

const dyes = [
  ["#345482", "#4789af", "#81c7d9"],
  ["#6e2f58", "#b04c7a", "#f4a1bc"],
  ["#225359", "#307670", "#60b696"],
  ["#774057", "#c46a4e", "#e49652"],
  ["#513c7a", "#735194", "#a58fe4"],
];
const dyeOf = { 8: 3, 13: 0, 19: 4, 21: 2 };

// A place's number alone picks its arrangement and colour, so it never changes.
function lookOf(number, type) {
  return { form: number % 4, dye: dyes[(dyeOf[type] + Math.floor(number / 4)) % dyes.length] };
}

function outline(sides, a) {
  if (!sides) return 1;
  const s = tau / sides;
  return Math.cos(s / 2) / Math.cos(((a % s) + s) % s - s / 2);
}

function inlay(g, number, type) {
  const [shade, body, edge] = dyes[dyeOf[type]];
  const flushHeight = .6508;
  const petals = 8 + (number % 10);
  const { strip } = masonry(g);
  for (let j = 0; j < petals; j++) {
    // A petal aimed at the lens is cut by the screen edge into a stray triangle.
    if (Math.cos(j * tau / petals) > .5) continue;
    const path = (side) => along(9, (t) => ring(0, flushHeight, 0, 2.23 + 1.45 * t,
      (j + side * .41 * Math.sin(Math.PI * t) + (t - .5) * .13) * tau / petals));
    const ridge = path(0);
    strip(path(-1), ridge, shade);
    strip(path(1), ridge, body);
    g.stroke(path(1), edge, 2.1);
    g.stroke(ridge, bronze, 1.75);
  }
}

function frontierLandmark(g, number, type) {
  const { stroke, triangle } = g;
  const { drum, strip, glint } = masonry(g);
  const tens = Math.floor(number / 10), units = number % 10;
  const sides = [-1, 1];
  const phase = number * 2.39996;
  const bend = Math.sin(phase), slope = Math.cos(phase);
  const jade = "#50c9ab", violet = "#6a589e", pearl = "#b0daee";
  const thread = (path, tone, width) => stroke(along(32, path), tone, width);
  function hoop(path, radius, width, paint) {
    const curve = (r, z) => along(48, (t) => path(radius + r, z, t * tau));
    const front = curve(0, 0), lip = curve(-width, 0);
    strip(front, curve(.04, -.17), bronze);
    strip(front, lip, paint);
    strip(lip, curve(-width, -.22), ink);
    stroke(front, gold, 2);
    stroke(lip, sun, 1.35);
  }

  const { form, dye: [shade, body, edge] } = lookOf(number, type);

  function goldLoom() {
    if (form === 1) return wheelLoom();
    if (form === 2) return tentLoom();
    if (form === 3) return narrowLooms();
    const angle = .39 * Math.sin(number);
    const height = 2.17 + .19 * tens;
    const shuttle = (u, v, z) => [u, height + v + u * angle, -5.45 + z];
    for (const s of sides) {
      const post = (y, r) => along(8, (t) => ring(s * 2.19, y, -6, r, tau * t));
      const profile = [[.14, .55], [.85, .47], [1.04, .25], [4.48, .17], [4.66, .36], [4.93, .26], [5.14, .016]];
      for (let j = 1; j < profile.length; j++) {
        const rim = post(...profile[j]);
        strip(post(...profile[j - 1]), rim, j % 2 ? [ink, slate, "#724652"] : bronze);
        stroke(rim, gold, 1.7);
      }
      for (let i = -1; i <= 1; i++)
        stroke([[s * 2.19 + i * .16, 1.04, -5.76], [s * 2.19 + i * .11, 4.48, -5.83]], gold, 1.5);
      for (const y of [1.12, 4.46]) {
        const bar = (v) => [[0, y + v, -6], [s * 2.2, y + v, -6]];
        strip(bar(-.13), bar(.13), bronze);
        stroke(bar(0), sun, 2);
      }
      const tip = shuttle(1.52 * s, 0, 0);
      for (const v of sides) {
        triangle(shuttle(0, v * .32, 0), tip, shuttle(0, 0, .23), v === 1 ? "#dc8954" : "#78374d", 6);
        stroke([shuttle(0, v * .32, 0), tip], gold, 2);
      }
    }
    for (let j=0; j<4; j++) {
      const point = (t,v) => [4.32*(t-.5),4.42+v-.18*j-
        (.36+.24*slope)*Math.sin(Math.PI*t)*(.6+.45*Math.cos((2+tens%3)*tau*t+phase)), -5.56+.1*j];
      strip(along(30,t=>point(t,0)),along(30,t=>point(t,-.172)),j%2 ? shade : body);
      thread(t=>point(t,-.17),sun,1.63);
    }
    const count = 12 + units;
    for (let i = 0; i < count; i++) {
      const f = (i + .5) / count - .5;
      const line = (t) => [f * (3.86 - (1.23 + 1.04*bend) * Math.sin(Math.PI * t)) + .47*slope*Math.sin(tau*t), 4.46 - t * 3.34,
        -5.96 + (i % 2 ? .17 : -.17) * Math.sin(t * Math.PI)];
      strip(along(24, line), along(24, (t) => {
        const [x, y, z] = line(t);
        return [x + .047, y, z];
      }), i % 4 ? "#eda64c" : sun, 4);
      glint(line(.79 + .12 * Math.cos(i * .6)), .09);
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * .065;
      const end = .31 * (1 - Math.abs(x / 1.52));
      const at = (v) => shuttle(x, end * v, .75 * end * (1 - Math.abs(v)) + .04);
      stroke([at(-1), at(0), at(1)], i % 3 ? jade : frost, 3.4);
    }
    thread((t) => shuttle(t * 2.19, -.17 - .94 * Math.sin(Math.PI * t), .24 - .79 * t), jade, 3);
  }

  function solid(x, y, z, r, h, tone, n = 6) {
    const rim = (v) => along(n, (t) => ring(x, v, z, r, tau * t));
    strip(rim(y), rim(y + h), [tone, shade]);
    for (let i = 0; i < n; i++) triangle([x, y + h, z], rim(y + h)[i], rim(y + h)[i + 1], slate, 6);
    stroke(rim(y + h), edge, 2.4);
  }
  function upright(x, z, h, r = .19) {
    const post = (y, w) => along(6, (t) => ring(x, y, z, w, tau * t));
    strip(post(.64, r * 1.6), post(h, r), [ink, slate, shade]);
    stroke(post(h, r), gold, 1.7);
    glint([x, h + .16, z], .15, edge);
  }
  function rail(path, drop, tone) {
    const top = along(30, path);
    strip(top, top.map(([x, y, z]) => [x, y - drop, z]), tone);
    stroke(top, gold, 1.8);
  }

  function wheelLoom() {
    const at = (r, a, d = 0) => [r * Math.sin(a), 3 + r * Math.cos(a), -5.9 + d];
    hoop((r, d, a) => at(r, a, d), 2.25, .24, body);
    const spokes = 14 + units;
    for (let i = 0; i < spokes; i++) {
      stroke([at(0, 0), at(2.02, tau * i / spokes)], i % 3 ? edge : sun, 2.4);
      triangle(at(.1, 0, .05), at(1.5, tau * i / spokes, .05), at(1.5, tau * (i + .45) / spokes, .05),
        i % 2 ? shade : body, 6);
    }
    thread((t) => at(.3 + 1.6 * t, tau * 3 * t + phase, .1), sun, 2.6);
    for (const s of sides) upright(s * 1.5, -6.1, 1.7, .26);
    glint(at(0, 0, .2), .34, sun);
  }

  function tentLoom() {
    const apex = [0, 4.9, -6], foot = (u) => [2.55 * u, .9, -5.7];
    const at = (u, v) => foot(u).map((n, i) => n + (apex[i] - n) * v);
    const count = 14 + units;
    for (let i = 0; i <= count; i++) stroke([at(2 * i / count - 1, 0), apex], i % 3 ? edge : sun, 2.2);
    for (let j = 0; j < 4; j++) {
      const v = .1 + .19 * j + .03 * bend;
      rail((t) => at((2 * t - 1) * .96, v + .025 * Math.sin(t * tau * 2 + j)), .3, j % 2 ? shade : body);
    }
    for (const s of sides) stroke([foot(s * 1.04), apex], gold, 5);
    glint([0, 5.15, -6], .3, sun);
  }

  function narrowLooms() {
    for (let k = -1; k <= 1; k++) {
      const x = 1.72 * k, high = k ? 3.3 + .6 * slope * k : 4.75;
      for (const s of sides) upright(x + s * .66, -6 - Math.abs(k) * .5, high, .1);
      rail((t) => [x + 1.42 * (t - .5), high, -5.9 - Math.abs(k) * .5], .18, shade);
      for (let i = 0; i < 7; i++)
        stroke([[x - .5 + i / 6, high - .1, -5.9 - Math.abs(k) * .5], [x - .5 + i / 6, .8, -5.9]], i % 3 ? edge : sun, 2);
      for (let j = 0; j < 3; j++)
        rail((t) => [x + 1.1 * (t - .5), high - .55 - .62 * j + (j % 2 ? .18 : -.18) * Math.sin(t * Math.PI), -5.85], .3,
          (j + k) % 2 ? body : shade);
    }
  }

  function mirrorSlots() {
    if (form === 1) return [[0, 3.55, -6.5, 1.02, 0], [1.8, 2.85, -6.1, .78, .3], [-1.8, 2.85, -6.1, .78, -.3],
      [2.55, 1.65, -5.6, .55, .5], [-2.55, 1.65, -5.6, .55, -.5]];
    if (form === 2) return [[0, 3.05, -6.6, 1.72, 0], [2.3, 1.55, -5.1, .46, .5], [-2.3, 1.55, -5.1, .46, -.5]];
    if (form === 3) return [[0, 2.3, -6, 1, 0], [0, 3.9, -6, .66, 0], [0, 4.87, -6, .32, 0]];
    const count = 2 + tens % 3;
    return sides.flatMap((s) => Array.from({ length: count }, (_, i) => [
      s * (1.49 + i * 1.32), 3.18 - .25 * i + .43*s*bend, -5.78 - i * 1.68,
      1.23 - i * .15, s * (.46 + units * .038 - .11 * i),
    ]));
  }

  function starMirrors() {
    const facets = [0, 6, 0, 4][form];
    for (const [i, [x, y, z, radius, yaw]] of mirrorSlots().entries()) {
      const s = Math.sign(x);
      const lean = form ? 0 : (.32*slope + .22*s)*s;
      const mirror = (r, d, a) => {
        const k = r * outline(facets, a) * (facets === 4 ? 1.22 : 1);
        const u = k * (Math.cos(a) + lean * Math.sin(a));
        return [x + u * Math.cos(yaw) - d * Math.sin(yaw),
          y + k * 1.42 * Math.sin(a) * (form === 2 ? .72 : 1), z + d * Math.cos(yaw) + u * Math.sin(yaw)];
      };
      hoop(mirror, radius, .13, edge);
      for(let j=0;j<6;j++){
        const a = tau*j/6 + phase;
        triangle(mirror(radius, .01, a-.14), mirror(radius+.16+.12*slope+(form === 2 ? .3 : 0),.08,a),
          mirror(radius,.01,a+.14), j%2?gold:pearl,6);
      }
      for (let j = 0; j < 24; j++)
        triangle(mirror(0, -.16, 0), mirror(radius - .12, -.16, j * tau / 24),
          mirror(radius - .12, -.16, (j + 1) * tau / 24),
          [body, edge, body, shade, shade, body][Math.floor(j / 4)], 6);
      for (let k = 0; k < 3; k++)
        stroke([mirror(radius - .17, -.12, 1.43 + k * .19), mirror(radius - .17, -.12, 3.5 - k * .19)], frost, 2);
      glint(mirror(0, -.02, 0), form ? radius * .25 : .31 - .04 * (i % 4), frost);
      const seat = y - 1.42 * radius * (form === 2 ? .72 : 1);
      if (seat < .5 || (form === 3 && i)) continue;
      drum(x, .26, z, .31, seat - .19, slate, 8);
      drum(x, seat - .15, z, .48, .16, bronze, 8);
      drum(x, .18, z, .66, .21, shade, 8);
      stroke([[x, .39, z + .31], [x, seat - .15, z + .31]], frost, 2);
    }
    if (form) return;
    for (let j = 0; j < 9; j++) drum(0, .36 + j * .20, -4.47 - j * .48, .88, .24, shade, 6);
    glint([0, 3.18, -5.7], .55, frost);
  }

  function ringTower() {
    for (let i = 0; i < 8; i++) {
      const t = i / 7, r = .45 + 1.7 * Math.abs(Math.cos(Math.PI * t + .3 * bend));
      hoop((w, d, a) => ring(0, 1 + 3.85 * t + d * .5, -6.4, w, a), r, .16, i % 2 ? body : edge);
      glint(ring(0, 1 + 3.85 * t, -6.4, r, i * 2.4 + phase), .17);
    }
    upright(0, -6.4, 4.95, .2);
  }

  function ringGate() {
    for (let i = 0; i < 6; i++)
      hoop((w, d, a) => [w * Math.sin(a) + .16 * i * bend, 2.95 + w * Math.cos(a) + .1 * i, -5.4 - .7 * i + d],
        2.3 - .35 * i, .22, [body, shade, edge][i % 3]);
    for (let i = 0; i < 10 + units; i++)
      glint([1.4 * Math.sin(i * 2.4), 2.95 + 1.4 * Math.cos(i * 2.4), -5.3 - .3 * i], .12);
    for (const s of sides) upright(s * 2.55, -5.6, 2.6 + .5 * s * slope, .24);
  }

  function bowls() {
    for (const [r, y] of [[2.35, 1.35], [1.5, 2.85], [.82, 4.2]]) {
      solid(0, y, -6, r, .2, body, 24);
      solid(0, y - .34, -6, r * .66, .34, edge, 24);
      for (let i = 0; i < 9; i++) {
        const a = tau * i / 9 + phase, low = Math.max(.66, y - 1.45);
        stroke([ring(0, y, -6, r, a), ring(0, low, -6, r * 1.02, a)], frost, 1.6);
        glint(ring(0, low + .2, -6, r * 1.02, a), .085, edge);
      }
    }
    upright(0, -6, 4.85, .34);
  }

  function spiralWell() {
    if (form === 1) return ringTower();
    if (form === 2) return ringGate();
    if (form === 3) return bowls();
    const turns = 24 + units;
    const mouth = (r, d, a) => ring(0, 1.92 + d, -7, r, a);
    hoop(mouth, 1.77, .42, body);
    for (let i = 0; i < 12; i++) {
      const wall = (d, r) => along(4, (t) => mouth(r, d, tau * (i + t) / 12));
      strip(wall(-.13, 1.74), wall(-1.83, 1.37), i % 2 ? "#353575" : "#4d5296");
      stroke([wall(-.13, 1.74)[0], wall(-1.83, 1.37)[0]], violet, 2);
    }
    for (let j = 0; j < turns; j++) {
      const a = tau * (j / turns + tens / 10);
      const [x, y, z] = ring(0, .26 + 2.55 * j / turns, -7, 2.34, a);
      drum(x, y, z, .64, .22, j % 3 ? violet : "#8879c5", 7);
      if (j % 3 === 0) {
        stroke([[x, y + .22, z], [x, y + .61, z]], gold, 3);
        glint([x, y + .67, z], .14);
      }
    }
    for (let i = 0; i < 3; i++) {
      const angle = phase + i * 1.15;
      hoop((r, depth, a) => ring(.39*Math.sin(angle),
        3.28 + depth + i*.51 + .34*r*Math.sin(a+angle), -7, r, a),
        1.72 - i * (.27+.14*bend), .18, body);
    }
    for (let i = 0; i < 12; i++) {
      const drop = (h) => ring(0, h, -7, 1.6, i * tau / 12);
      const y = 2.54 + .28 * Math.cos(i + tens);
      stroke([drop(3.12), drop(y)], gold, 2);
      glint(drop(y), .23);
    }
    glint([0, 4.69, -7], .27);
  }


  function ziggurat() {
    for (let i = 0; i < 7; i++) {
      solid(0, .65 + .5 * i, -6.6, 2.8 - .37 * i, .5, i % 2 ? shade : body);
      for (const s of sides) glint([s * (2.8 - .37 * i) * .5, .9 + .5 * i, -5.65 + .2 * i], .07, sun);
    }
    upright(0, -6.6, 4.75, .12);
  }

  function peaks() {
    const tops = [3.1 + .5 * bend, 4.7, 2.2 + .5 * slope];
    for (const [i, h] of tops.entries()) {
      const x = 1.9 * (i - 1), z = i === 1 ? -7 : -5.8;
      solid(x, .65, z, .62, h - .65, i === 1 ? body : edge);
      for (let y = 1.2; y < h - .3; y += .55) solid(x, y, z, .72, .09, shade);
      glint([x, h + .3, z], .3, sun);
    }
    for (const s of sides)
      thread((t) => [s * 1.9 * t, 4.7 + ((s < 0 ? tops[0] : tops[2]) - 4.7) * t - .6 * Math.sin(Math.PI * t), -7 + 1.2 * t], gold, 3);
  }

  function helix() {
    for (let i = 0; i < 20; i++) {
      const a = i * .62 + phase;
      solid(1.9 * Math.sin(a), .7 + .21 * i, -6.4 + 1.5 * Math.cos(a), .55, .17, i % 2 ? shade : body);
    }
    thread((t) => [1.9 * Math.sin(11.8 * t + phase), 1.5 + 4 * t, -6.4 + 1.5 * Math.cos(11.8 * t + phase)], gold, 2.4);
    upright(0, -6.4, 4.9, .28);
  }

  function jadeStairs() {
    if (form === 1) return ziggurat();
    if (form === 2) return peaks();
    if (form === 3) return helix();
    const steps = 10 + tens;
    for (const s of sides) {
      const stair = (t) => [s * (3.32 * (1-t) + (.68+.62*bend)*Math.sin(Math.PI*t))
        + slope*Math.sin(tau*t), .64 + 3.18*t + s*.67*slope*Math.sin(Math.PI*t),
        -4.84-t*(3.37+.29*units)];
      for (let i = 0; i <= steps; i++) {
        const [x, y, z] = stair(i / steps);
        if (s > 0 && i === steps) continue;
        drum(x, y - .41, z, .83, .41, i % 3 ? "#34897e" : jade, 6);
        const edge = along(6, (t) => ring(x, y - .34, z, .837, tau * t));
        strip(edge, along(6, (t) => ring(x, y - .045, z, .837, tau * t)), ["#21515b", "#287c75", "#309582"]);
        stroke(edge, jade, 1.54);
      }
      const cable = (t) => [s * 3.32 * (1 - t), 4.65 - (1.05+.95*bend) * Math.sin(t * Math.PI), stair(t)[2]];
      const pier = (y, r) => along(6, (t) => ring(s * 3.32, y, -4.84, r, tau * t));
      strip(pier(.64, .29), pier(4.65, .096), [jade, "#34897e", ink]);
      drum(s * 3.32, 4.51, -4.84, .21, .15, gold, 8);
      glint([s * 3.32, 4.79, -4.84], .17, frost);
      thread(cable, gold, 3.4);
      for (let i = 2; i < steps; i += 2) {
        const t = i / steps;
        stroke([stair(t), cable(t)], gold, 1.72);
        glint(cable(t), .083, frost);
      }
    }
    glint([0, 4.65, -8.21 - .29 * units], .41);
  }

  if (type === 8) goldLoom();
  else if (type === 13) starMirrors();
  else if (type === 19) spiralWell();
  else jadeStairs();
}

function blackPine({ triangle, stroke }, x, y, z, height, wind, edge) {
  const at = (t, u = 0, d = 0) => [
    x + height * (u + wind * (.21 * t*t - .038 * Math.sin(t*7))), y + height*t, z + d * height,
  ];
  for (let i = 0; i < 6; i++) {
    const t = i / 6, w = .036 - .029*t;
    triangle(at(t,-w), at(t,w), at(t+1/6,w*.78), "#0e0d20", 6);
    triangle(at(t,-w), at(t+1/6,w*.78), at(t+1/6,-w*.78), "#201835", 6);
  }
  for (let i = 0; i < 8; i++) {
    const t = .32 + .082*i, side = i%2 ? 1 : -1;
    const length = side * (.31 - .03*i) * (.93 + .24 * Math.sin(x*7+i*44) + .12*side*wind);
    const needle = (f, h, d = 0) => at(t + h - .08*f, f*length, d);
    const tip = needle(1,.02);
    triangle(at(t+.13), tip, needle(.16,-.024), "#0d0f21", 6);
    for (let j = 0; j < 3; j++) {
      const f = j*.27;
      triangle(needle(f,.08*(1-f)), needle(f+.36,.024), needle(f+.21,-.065+.074*f,.04),
        j%2 ? "#15142c" : "#1b1e38", 6);
    }
    const rim = [at(t+.13), needle(.67,.034), tip];
    triangle(rim[0], needle(.68,.019,.015), tip, edge, 11);
    triangle(rim[0], needle(.68,.04,-.032), tip, "#9155f3", 11);
    stroke(rim, edge, 1.84);
    stroke(rim.map(([a,b,c]) => [a, b+.018, c-.14]), "#5e69aa", 1.31);
  }
}

const facades = {
  8: ["#8c4638", "#ec9260", "#ffcb78"],
  13: ["#42609a", "#78aadc", "#aeebf4"],
  19: ["#423b89", "#9074dc", "#d09aed"],
  21: ["#216265", "#36a98c", "#7ff4d5"],
};

function eaves({ triangle, stroke }, [x,y,z], width, height, family, lean, split) {
  const [shadow, tile, rim] = facades[family];
  const p = (u,v,d = 0) => [x + width*u + lean*v, y + v, z + width*d];
  function quad(a,b,c,d,tone,tag = 6) {
    triangle(a,b,c,tone,tag);
    triangle(a,c,d,tone,tag);
  }
  const eave = height + width*.1;
  quad(p(-.42,0,.32), p(.42,0,.32), p(.42,eave,.32), p(-.42,eave,.32), shadow);
  for (const s of [-1,1]) {
    const wall = (v,d) => p(s*.42,v,d);
    quad(wall(0,.32),wall(0,-.32),wall(eave,-.32),wall(eave,.32),ink);
    stroke([wall(0,.33),wall(eave,.33)],tile,2);
  }
  quad(p(-.42,0,-.32), p(.42,0,-.32), p(.42,eave,-.32), p(-.42,eave,-.32), ink);
  for (let i=0;i<5;i++) {
    const pane = (f,v) => p(-.36 + .151*i + f, height*v, .33);
    const lit = i === (x>0 ? 1 : 3);
    quad(pane(0,.27),pane(.098,.27),pane(.098,.83),pane(0,.83),lit ? "#ffc182" : "#13142b",lit ? 4 : 6);
    stroke([pane(0,.55),pane(.098,.55)],shadow,1.3);
  }
  for (const s of [-1,1]) {
    const slope = split ? .26 : family === 8 ? .28*s : -.16;
    const ridge = eave + width*(split ? .04 : .34);
    const roof = (u,d,h=0) => p(s*u,ridge + width*(slope*u*1.56+h),d);
    quad(roof(0,-.45),roof(.61,-.45),roof(.61,.45),roof(0,.45),tile);
    quad(roof(0,.45),roof(.61,.45),roof(.61,.45,-.08),roof(0,.45,-.08),ink);
    quad(roof(.61,.45),roof(.61,-.45),roof(.61,-.45,-.08),roof(.61,.45,-.08),shadow);
    triangle(p(0,eave,.32),roof(0,.32),roof(.61,.32),shadow);
    triangle(p(0,eave,.32),p(s*.42,eave,.32),roof(.61,.32),shadow);
    stroke([roof(0,.46),roof(.61,.46),roof(.61,-.46)],rim,2.63);
  }
}

function settlement(g, x, y, z, family, district) {
  const s = Math.sign(x);
  const [shadow, tile, rim] = facades[family];
  const split = district % 3 === 0;
  const p = (u, v, d = 0) => [x + s*u, y + v, z + d];
  if (family === 19) {
    const {strip} = masonry(g);
    for (let i=0;i<3;i++) {
      const arc = (r,h) => along(12,t => ring(x,y+i*.62+h,z,r+i*.22,(t-.5)*4.33));
      strip(arc(.91,0),arc(.91,.55),[shadow, ink, ink]);
      strip(arc(1.05,.55),arc(.91,.44),tile);
      g.stroke(arc(1.05,.55),rim,2.82);
      g.stroke(arc(.91,.16),tile,2.1);
      for (const angle of [-.63,.13,.37]) {
        const lamp = (a,h) => ring(x,y+i*.62+h,z,.936+i*.22,angle+a);
        g.triangle(lamp(-.035,.26),lamp(.035,.26),lamp(0,.44),"#ffc182",4);
      }
    }
  } else {
    const hall = family === 8;
    const tall = family === 13;
    if (tall) {
      for (const dir of [-1,1])
        eaves(g,p(dir*.92,0,-.5), .87, 3.22+dir*.29, family, -s*dir*.1, split);
    } else if (hall) {
      eaves(g,p(0,0,-.42), 2.46, 1.86, family, 0, split);
    } else {
      for (let i=0;i<3;i++) eaves(g,p((i-1)*1.02,0,-i*.42), 1.23, .95 + .69*i, family, 0, split);
    }
    for (const dir of [-1,1]) eaves(g,p(dir*.83,0,.86),1.17,.66+dir*.16,family,0,split);
  }
  const wind = district % 2 ? -.78 : .86;
  const tall = 3.68 + .78*Math.sin(district*2.36+s);
  blackPine(g,...p(1.61,0,.36),tall,wind,"#49e4de");
  blackPine(g,...p(-1.64,0,-.17),2.68+.6*Math.cos(x),wind,"#ba74fd");
  blackPine(g,...p(1.04,0,-1.28),tall*.72,wind,"#9856e2");
}

function shelter(g, id, number, family) {
  if (number === 1) return;
  const observatory = id === "elysium-observatory";
  const ledge = id === "elysium-keystone-ledge";
  const spiral = id === "elysium-gold-spiral";
  const { strip, drum } = masonry(g);
  const glow = facades[family]?.[1] ?? "#68c9c1";
  function trunk(x, z, h, wind) {
    const end = g.plant?.(x, .65, z, .37, h);
    drum(x, .65, z, .38, .18, ink, 8);
    blackPine(g, x, .77, z, h, wind, glow);
    const left = along(5, t => [x - .16 + .13*t, .77 + 2.4*t, z + .03]);
    strip(left, left.map(([x,y,z], i) => [x + .33 - .047*i, y, z + .1]), "#0a0b1c");
    g.stroke(left, "#7462ac", 2.9);
    end?.();
  }
  if (observatory) {
    for (const d of [-1, 1]) {
      trunk(d * 2.41, -1.48, 5.93, d * .35);
      trunk(d * 3.16, -2.34, 4.78, -d * .73);
      trunk(d * 2.15, -3.41, 5.74, d * .74);
      const edge = along(25, t => ring(0, 1.07, 0, 3.7, d * (1.92 + .65*t)));
      strip(edge, edge.map(([x,y,z]) => [x, y-.42, z]), slate);
      strip(edge, edge.map(([x,y,z]) => [x*.87, y, z*.87]), "#5f5277");
      g.stroke(edge, frost, 2.13);
    }
  } else if (spiral) {
    trunk(-2.37, -1.33, 5.08, -.54);
    trunk(-2.98, -2.72, 4.82, .72);
    trunk(2.76, -2.04, 5.82, -.52);
    const rail = along(62, t => [3.41*Math.sin(t*5.4-1.09), 1.24 + 3.95*t, -5.71 + 3.39*Math.cos(t*5.4-1.09)]);
    strip(rail, rail.map(([x,y,z]) => [x, y-.075, z]), "#916146");
    g.stroke(rail, gold, 2.2);
    for (let i = 0; i < rail.length; i += 6) {
      const [x,y,z] = rail[i];
      g.stroke([[x,y,z], [x,y-.51,z]], bronze, 2);
    }
    const step = rail.map(([x,y,z]) => [x,y-.52,z]);
    strip(step, step.map(([x,y,z]) => [.87*x,y,-5.71+.87*(z+5.71)]), slate);
    g.stroke(step, gold, 1.56);
  } else if (ledge) {
    trunk(-2.32, -1.34, 5.91, -.44);
    trunk(-3.29, -2.13, 5.18, .53);
    trunk(-2.95, -3.04, 4.66, .64);
    const lip = along(31, t => ring(0, 1.16, 0, 4.09, 1.95 + 1.12*t));
    strip(lip, lip.map(([x,y,z]) => [x, y-.51, z]), "#172340");
    strip(lip, lip.map(([x,y,z]) => [.94*x,y,.94*z]), "#39466b");
    g.stroke(lip, "#afa5f9", 2.68);
  } else {
    const d = family === 8 || family === 21 ? -1 : 1;
    trunk(d * 2.73, -1.61, family === 13 ? 5.4 : 4.51, d * .67);
    trunk(d * 3.18, -2.42, 3.72, d * .12);
    if (family === 13 || family === 19) trunk(-d * 3.06, -1.79, 5.33, -.24*d);
  }
}

function meadow(g, random, tint, [clumps, stones]) {
  const { drum, strip, glint } = masonry(g);
  const [shade, body, light] = tint;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + (i - 6) * .19, r = .2 + .13 * random(i, 61);
    const [x, , z] = ring(0, 0, 0, 4.66, a);
    const foot = along(4, (t) => ring(x, .3, z, r, a + t * tau));
    const top = along(4, (t, j) => ring(x, .69 + .42 * random(i, 62) + .09 * random(i, 63 + j % 4), z, r * .72, a + t * tau));
    strip(foot, top, [ink, "#514a78", "#3b365d"]);
    for (let j = 0; j < 4; j++) g.triangle(top[j], top[j + 1], [x, top[0][1], z], "#655b91", 6);
    g.stroke(top, light, 1.3);
  }
  for (let c = 0; c < clumps; c++) {
    const a = Math.PI + (c - (clumps - 1) / 2) * (1.92 / (clumps - 1)) + .12 * (random(c, 71) - .5);
    const [cx, , cz] = ring(0, 0, 0, 3.55 + .8 * random(c, 72), a);
    if (cz > -1.9) continue;
    const count = 2 + Math.floor(random(c, 73) * 4), tall = .3 + .5 * random(c, 74);
    for (let j = 0; j < count; j++) {
      const x = cx + .5 * (random(c, 80 + j) - .5), z = cz + .3 * (random(c, 90 + j) - .5);
      const h = .65 + tall * (.7 + .5 * random(c, 100 + j)), lean = .2 * (random(c, 110 + j) - .5);
      g.stroke([[x, .65, z], [x + lean * .3, (.65 + h) / 2, z], [x + lean, h, z]], "#6f9f8c", 2);
      for (const side of [j % 2 ? -1 : 1]) g.triangle([x, .66, z], [x + side * .2, .93, z], [x + side * .05, .7, z + .05], "#4d7c73", 5);
      for (let k = 0; k < 2; k++) {
        const u = x + lean - lean * .15 * k, v = h - .13 * k, w = .055 + .012 * k;
        g.triangle([u - w, v, z], [u, v + .12, z], [u + w, v, z], k ? light : "#fff4d6", 3);
      }
    }
  }
  for (let i = 0; i < stones; i++) {
    const side = i % 2 ? 1 : -1, far = random(i, 121);
    const x = side * (3.6 + 2.4 * random(i, 122) + 6 * far), z = -11 - 10 * far - .45 * i;
    const y = 1.5 + (1.4 + 3.6 * far) * random(i, 123), r = .5 + far + .5 * random(i, 124);
    const rim = (dy, k, n) => along(7, (t, j) =>
      ring(x, Math.max(.05, y + dy), z, r * k * (.8 + .4 * random(i, n + j % 7)), t * tau));
    const top = rim(0, 1, 130), under = rim(-.45 * r, .65, 140);
    strip(top, under, [body, shade, body]);
    strip(under, along(7, () => [x + .3 * r * (random(i, 125) - .5), Math.max(.04, y - 1.7 * r), z]), [ink, shade]);
    for (let j = 0; j < 7; j++) g.triangle([x, y, z], top[j], top[j + 1], j % 2 ? "#6c639c" : "#7c72ac", 6);
    g.stroke(top, light, 2.4);
    if (random(i, 126) > .45) {
      drum(x - side * .2 * r, y, z - .2, r * .52, .25 + .3 * r, body, 6);
      drum(x - side * .2 * r, y + .25 + .3 * r, z - .2, r * .3, .18, light, 5);
    }
    if (i % 3 === 0) glint([x + side * .5 * r, y + .3 + .5 * random(i, 127), z], .12, light);
  }
}

export function voidWorld(g, { id, seed, painting, scenery }) {
  const { stroke } = g, { drum, glint, strip } = masonry(g);
  const number = voidNumber(id);
  const deep = painting?.match(/void-(\d+)\./u)?.[1];
  const type = Number(deep) || number;
  const frontier = number >= 10 && number !== type && [8, 13, 19, 21].includes(type);
  const random = samples(seed, id)("basalt");
  const phase = random(1) * tau;
  drum(0, 0, 0, 4.65, .637, "#23213e", 56);
  for (let i = 0; i < 48; i++) {
    const edge = (j) => [.003, 1.84, 2.16, 3.8, 4.15, 4.62].map((r, k) =>
      ring(0, .65, 0, r, tau * (j + random(j % 48, k) * .42) / 48));
    const face = ["#373658", "#242641", "#2e2c4a", "#222442", "#2c2d4e"];
    strip(edge(i), edge(i + 1), face.slice(i % 5).concat(face.slice(0, i % 5)));
    if (i % 4 === 0) {
      const cut = (r, a) => ring(0, .662, 0, r, tau * i / 48 + phase + a);
      for (const sign of [-1, 1])
        stroke([cut(.47, 0), cut(1.48, .04 * sign), cut(1.98, 0)], bronze, 1.8);
      glint(cut(1.98, 0), .047);
    }
  }
  const circle = (r) => along(96, (t) => ring(0, .661, 0, r, t * tau));
  for (const r of [1.85, 2.14, 3.8, 4.14, 4.21, 4.51])
    stroke(circle(r), r === 4.14 || r === 1.85 ? gold : bronze, r === 4.14 ? 3 : 1.65);
  for (let i = 0; i < 96; i++) {
    const tick = (r) => ring(0, .662, 0, r, i * tau / 96 + phase);
    stroke([tick(i % 4 ? 3.98 : 3.82), tick(4.12)], gold, i % 4 ? 1 : 2.5);
    if (i % 8 === 0) stroke([tick(.02), tick(4.58)], "#131126", 2);
    const point = (j) => ring(0, .66, 0, .7 + j * .54,
      tau * (i + .96 * random(i, j)) / 96);
    stroke(along(7, (_, j) => point(j)), i % 8 ? "#3b3756" : bronze, .72);
  }

  const family = ({ 2:8, 3:13, 4:8, 5:8, 6:19, 7:21, 9:13 })[type] ?? type;
  const parent = frontierLayout.primeParents.get(number) ?? number;
  const district = frontier ? Math.floor(frontierLayout.products.indexOf(parent) / 2)
    : [8,13,19,21].includes(number) ? 4 : number < 5 ? 5 : 6;
  const glade = district % 4;
  shelter(g, id, number, family);
  meadow(g, random, facades[family] ?? ["#423d68", "#6a5f9c", "#c9b7f0"], number < 2 ? [2, 1] : [5, 3]);
  for (let i = 0; i < 12; i++) {
    if (i >= 4 && i < 8) continue;
    if (frontier && (i === 0 || i === 11 || i === 2)) continue;
    if (!number && i !== 3 && i !== 8) continue;
    if (number === 1 && i !== 2 && i !== 9) continue;
    const town = (i === 3 || i === 8) && facades[family];
    const side = i > 5 ? 1 : -1;
    if (number !== 1 && !town && (glade === 1 ? side > 0 : i === 1 || i === 10)) continue;
    const x = town ? side * (number === 82 ? 11 : 5.84 + .31*Math.sin(number)) : (i - 5.5) * 2.16;
    const y = town ? 1.96 + .34*(side+1) : 2.45 + random(i, 2) * 2.32;
    const townDepth = number === 82 ? -19 : number === 10 ? -15.6 : -9;
    const z = town ? townDepth : number ? -12 - random(i, 3) * 5 : -6.71;
    const r = town ? 2.08 : .49 + .86 * random(i);
    const finish = g.plant?.(x, .04, z, r, y + 4.36);
    const base = along(11, (t) => ring(x, y, z, r, tau * t));
    const cliff = town ? samples(number, id)("foundation") : random;
    const cleft = along(11, (t, j) => ring(x, y - (.22 + cliff(i, j % 11) * .65) * r,
      z, r * (.63 + .49 * cliff(i, j % 11 + 35)), tau * t + .2));
    strip(base, cleft, [ink, "#48406d", "#292440", "#47335c"]);
    strip(cleft, along(11, (t) => ring(x - .22, Math.max(.04, y - 1.6 * r), z, .08, tau * t)),
      [ink, "#282645", "#2f2c50"]);
    drum(x, y, z, r * .93, .13, slate, 11);
    stroke(base, gold, 1.85);
    if (town) settlement(g,x,y+.13,z,family,district);
    else if (glade !== 3 || i === 9) {
      const wind = glade === 1 ? 1.05 : side*.51;
      blackPine(g,x,y+.13,z,r*(glade === 2 ? 2.92 : 2.32),wind,side<0 ? "#af85fa" : "#51dabb");
      blackPine(g,x-side*r*.54,y+.13,z+.19,r*1.56,wind,"#727bf5");
      if (glade === 0) blackPine(g,x+side*r*.49,y+.13,z-.2,r*1.93,wind,"#6bb7f2");
    }
    if ((i + number) % 3 === 0)
      stroke(along(40, (t) => [x * t, .67 + (y - .54) * t ** 2, -4.32 + (z + 4.32 + .88*r) * t]), gold, 2.18);
    finish?.();
  }

  function spire(x, z, h, color) {
    const tiers = [[.01, .62], [.65, .62], [.72, .4], [h - .56, .19], [h - .45, .24], [h, .018]];
    let prev;
    for (const [y, r] of tiers) {
      const row = along(6, (t) => ring(x, y, z, r, tau * t));
      if (prev) strip(prev, row, [slate, color, ink]);
      stroke(row, gold, 1.55);
      prev = row;
    }
    for (const a of [0, .94, -.94])
      stroke(tiers.map(([y, r]) => ring(x, y, z, r, a)), a ? bronze : gold, 1.35);
    glint([x, h + .12, z], .13);
  }
  function halo(x, y, z, radius, tilt, tone = bronze, yaw = 0, facets = 0) {
    const point = (r, a) => {
      const k = r * outline(facets, a);
      const dx = k * Math.cos(a), dy = k * Math.sin(a), dz = Math.sin(tilt) * dy;
      return [x + dx * Math.cos(yaw) - dz * Math.sin(yaw),
        y + Math.cos(tilt) * dy, z + dz * Math.cos(yaw) + dx * Math.sin(yaw)];
    };
    const rim = (r) => along(80, (t) => point(r, tau * t));
    strip(rim(radius - .1), rim(radius), tone);
    for (const r of [radius - .1, radius]) stroke(rim(r), gold, 1.55);
    for (let i = 0; i < 36; i++) {
      const a = i * tau / 36;
      stroke([point(radius - .09, a), point(radius + (i % 3 ? 0 : .06), a)], sun, 1.42);
    }
    return point;
  }
  function spiral(x, y, z, radius) {
    for (let i = 0; i < 5; i++) {
      const thread = along(157, (t) => {
        const a = tau * 2.6 * t + .013 * i;
        const r = radius * (.022 + t ** 1.7 + i * .013);
        return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + t * 2 - .28 * Math.sin(a)];
      });
      stroke(thread, [bronze, gold, sun, gold, bronze][i], i === 2 ? 2.9 : 1.2);
      if (i === 1) for (let j = 19; j < thread.length; j += 13) glint(thread[j], .082);
    }
    glint([x, y, z], .24);
  }

  const shift = number > 9 ? .54 * Math.cos(phase) : 0;
  const sides = [-1, 1];
  if (id === "elysium-gold-spiral" || id === "elysium-keystone-ledge" || number === 1) {
    const large = id === "elysium-gold-spiral";
    spiral(large ? 0 : 2.71, large ? 3.7 : 4.75, -9, large ? 2.65 : 1.24);
    if (large) {
      const path = along(60, (t) => [6 * t, .68 + t * t * 3, -3.48 - t * 8]);
      stroke(painting?.includes("-open.") ? path : path.slice(21), gold, 2.55);
    } else if (!number) {
      drum(-1.46, .65, -2.3, .86, .22);
      drum(-1.46, .87, -2.3, .76, .1, bronze);
      drum(-1.46, .97, -2.3, .59, .015, ink);
    }
  } else if (id === "elysium-observatory") {
    for (const s of sides) {
      spire(s * 2.35, -5.2, 3.82, bronze);
      halo(0, 4.73, -5.2, 2.27, s * .47, bronze, s * .72);
    }
    halo(0, 4.73, -5.2, 2.48, 1.46);
    for (const x of [-1.91, 0, 1.91]) halo(x, 1.26, -3.3, .59, -.26, "#815248");
    glint([0, 4.73, -5.2], .44);
  } else if (number === 2) {
    for (const s of sides) {
      spire(s * 2.77, -5.9, 4.89, bronze);
      const point = (u, v, d = 0) => [s * 2.38 * u, 2.34 + v * 2.47 + .36 * Math.sin(2.7 * u),
        -5.69 + .6 * u - .32 * v + d];
      for (let j = 0; j < 4; j++) {
        const edge = (v) => along(18, (t) => point(t, v - .049 * j, .03 * j));
        strip(edge(0), edge(1), ["#553442", "#88522e", bronze, "#c77636"][j]);
        stroke(edge(0), gold, 1.75);
      }
      for (const v of [.02, .79]) stroke(along(32, (t) => point(t, v, .103)), sun, 2);
      for (let j = 0; j < 8; j++)
        stroke(along(18, (t) => point(.13 + t * (.48 + random(j) * .33), .1 + .062 * j, .102)), bronze, 1.65);
      stroke([[s * 2.77, 4.9, -5.9], point(1, 1)], gold, 2.1);
    }
  } else if (frontier) {
    numberedDiadem(g, number);
    inlay(g, number, type);
    frontierLandmark(g, number, type);
  } else if (type === 3 || type === 13) {
    const nine = number === 9;
    for (const [x, y, r] of nine ? [[-1.7, 2.15, 1.05], [1.7, 2.15, 1.05], [0, 4.1, 1.05]]
      : [[-1.86 + shift, 3.4, 1.82], [1.86 + shift, 3.4, 1.82]]) {
      const s = Math.sign(x);
      const facets = nine ? 6 : number === 13 ? 4 : 0;
      const round = halo(x, y, -5.6, r, -.19, nine ? dyes[1][1] : number === 13 ? dyes[2][1] : "#6b6997", -s * .91, facets);
      const p = (d, a) => round(d * r / 1.82, a);
      for (let j = 0; j < 36; j++)
        g.triangle(p(0, 0), p(1.7, j * tau / 36), p(1.7, (j + 1) * tau / 36),
          (nine ? [...dyes[1], dyes[1][1]] : number === 13 ? [...dyes[2], dyes[2][1]]
            : ["#6079a7", "#8bbbce", "#a2ccd5", "#8892b5"])[Math.floor(j / 9)], 6);
      stroke(along(40, (t) => p(1.57, t * tau)), frost, 2);
      for (let i = 0; i < 5; i++) stroke([p(1.66, .54 + .18 * i), p(1.66, 3.54 - .18 * i)], frost, 1.5);
      glint([x, y - .04, -5.4], .25, frost);
      if (y < 4) drum(x, .1, -5.6, .51, y - r - .08);
    }
    const points = number === 13 ? 12 : number === 9 ? 9 : 0;
    if (number !== 9) glint([shift, 3.43, -4.35], .21, frost);
    for (let j = 0; j < points; j++)
      glint([shift + (number === 13 ? (j - 5.5) * .26 : .29 * (j % 3 - 1)), number === 13 ? 1.69 : 4.26 - Math.floor(j / 3) * .29, -4.67], .076, frost);
  } else if (type === 4 || type === 8) {
    for (const s of sides) spire(s * 2.24 + shift, -6, 5.4, "#236979");
    for (let i = 0; i < (type === 8 ? 3 : 1); i++)
      drum(shift, 4.66 - .66 * i, -6, 2.13 - .15 * i, .105, bronze);
    const count = type === 8 ? 8 : 26;
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count - .5;
      const line = along(51, (t) => [shift + u * (3.49 + .28 * Math.sin(t * 8)),
        5 + .48 * Math.cos(u * 5) - t * 4.58, -6 + .22 * Math.sin(t * 14 + i) + t ** 5 * 2.4]);
      stroke(line, type === 8 || i % 3 === 1 ? gold : frost, type === 8 ? 3.55 : 2.1);
      glint(line[12 + i % 4 * 7], .057);
    }
  } else if (type === 5) {
    for (const s of sides) {
      spire(2.18 * s, -6.2, 4.72, "#a15646");
      spire(5.9 * s, -8.1, 5.42, bronze);
      for (let j = 0; j < 4; j++)
        stroke(along(36, (t) => [s * (2.18 + 3.72 * t),
          4.1 + .78 * t - .22 * j - (1.61 + .18 * j) * Math.sin(t * 3.14), -6.2 - t * 1.9]), gold, 1.45);
    }
    stroke(along(39, (t) => [4.36 * t - 2.18, 4.5 - Math.sin(t * 3.14), -6.2]), "#ef8a65", 1.61);
  } else if (type === 6 || type === 19) {
    for (let j = 0; j < 5; j++)
      drum(shift, .12 + j * .18, -4.6, 2.77 - .17 * j, .18, j === 4 ? "#211c58" : slate, 60);
    for (let j = 0; j < 5; j++) halo(shift, 1.23 + j * .59, -4.6, 2.04 - .19 * j, 1.49, "#6363ae");
    const count = type === 19 ? 19 : 12;
    for (let j = 0; j < count; j++)
      glint(ring(shift, 3.85, -4.6, 1.39, tau * j / count), .095, socketNumber(j + 1) ? sun : frost);
  } else {
    for (const s of sides) for (let j = 0; j < 17; j++) {
      const x = shift + s * (4.5 - j * .239);
      const y = .89 + j * .216, z = -4.95 - j * .29;
      drum(x, y - .47, z, .99, .47, j % 4 ? "#356460" : "#659e8b", 6);
      stroke([ring(x, y, z, .99, -.99), ring(x, y, z, .99, 0), ring(x, y, z, .99, .99)], frost, 1.46);
    }
    glint([shift, 5.18, -9.5], .26);
  }
  for (let i = 0; i < (scenery === 1 ? 140 : 46); i++) {
    const p = [(random(i, 41) - .5) * 13, .69 + random(i, 46) * 5.8, -1.8 - random(i, 49) * 8];
    glint(p, .02 + random(i, 51) * .045, scenery === 0 ? frost : sun);
  }
}
