import { bark, foliage, theban } from "../shore-materials.mjs";
import { chance, giantBlock, giantWall, ruinTones } from "./giant-ruins.mjs";
import { humanDoor, humanWindow } from "./ruin-homes.mjs";

const feet = .65, soil = .62, reach = 7;
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (from, to, x) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const lane = x => .35 * Math.sin(x / 4.6 + .7);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const patch = (x, z) => .5 + .26 * Math.sin(x * .53 + 1.7 * Math.sin(z * .31)) + .24 * Math.sin(z * .71 - x * .23 + 2);
const blend = (colors, t) => {
  const at = Math.max(0, Math.min(.999, t)) * (colors.length - 1), i = Math.floor(at);
  const a = rgb(colors[i]), b = rgb(colors[i + 1]);
  return a.map((n, k) => mix(n, b[k], at - i));
};

function land(kit, { x0, x1, z0, z1, step, height, color }) {
  const cols = Math.ceil((x1 - x0) / step), rows = Math.ceil((z1 - z0) / step);
  const point = (i, j) => {
    const x = x0 + (x1 - x0) * i / cols + (chance(i, j, 1) - .5) * step * .5;
    const z = z0 + (z1 - z0) * j / rows + (chance(i, j, 2) - .5) * step * .5;
    return [x, height(x, z), z];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const at = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
    kit.quad("#ffffff", at, undefined, .97 + .06 * chance(i, j, 3), undefined, at.map(([x, y, z]) => color(x, y, z)));
  }
}

function road(kit, colors, width = 1.5) {
  for (let x = -26; x < 26; x += .8) {
    const at = (u, side, up) => [u, soil + up, lane(u) + side];
    for (const [a, b, color, up] of [[-width / 2, -width * .28, colors[1], .012], [-width * .28, width * .28, colors[0], .016], [width * .28, width / 2, colors[1], .012]])
      kit.quad(color, [at(x, a, up), at(x + .8, a, up), at(x + .8, b, up), at(x, b, up)], undefined, .95 + .1 * chance(x, a));
    for (const side of [-1, 1]) if (chance(x, side, 7) > .45)
      kit.rock(colors[2], [x + chance(x, side), soil + .04, lane(x) + side * (width / 2 + .12 * chance(x, side, 3))],
        [.2 + .2 * chance(x, side, 4), .14, .2], undefined, 1, x);
  }
}

function mass(kit, [x, y, z], radius, height, shape, colors, turn) {
  const sides = 8, ring = ([rise, wide], i) => {
    const a = i % sides * Math.PI * 2 / sides + turn, r = radius * wide * (.8 + .4 * chance(i % sides, turn, wide));
    return [x + r * Math.cos(a), y + height * (rise + .08 * (chance(turn, i % sides) - .5)), z + r * Math.sin(a)];
  };
  for (let k = 1; k < shape.length; k++) for (let i = 0; i < sides; i++)
    kit.quad(foliage(colors[k === 1 ? 2 : i % 2]), [ring(shape[k], i), ring(shape[k], i + 1), ring(shape[k - 1], i + 1), ring(shape[k - 1], i)],
      undefined, k === 1 ? .8 : 1);
}

const cone = [[.16, 0], [0, 1], [1, 0]];
const puff = [[0, 0], [.14, .82], [.45, 1], [.8, .72], [1, 0]];
const flame = [[0, 0], [.12, .8], [.34, 1], [.62, .72], [.84, .38], [1, 0]];

function pine(kit, x, y, z, h, colors) {
  kit.cylinder(bark, [x, y - .3, z], h * .4 + .3, h * .045, h * .025, undefined, 1, 5);
  for (let i = 0; i < 5; i++)
    mass(kit, [x, y + h * (.16 + .15 * i), z], h * (.26 - .036 * i), h * (.3 - .012 * i), cone, colors, i * 1.3 + x);
}

function cypress(kit, x, y, z, h, colors = ["#1c4a38", "#356b40", "#12302c"]) {
  kit.cylinder(bark, [x, y - .2, z], h * .2, .09, .07, undefined, 1, 5);
  mass(kit, [x, y + h * .08, z], h * .13, h * .92, flame, colors, x);
}

function olive(kit, x, y, z, s, turn = 0, crowns = 7) {
  const at = (dx, dy, dz = 0) => [x + (dx * Math.cos(turn) - dz * Math.sin(turn)) * s, y + dy * s, z + (dx * Math.sin(turn) + dz * Math.cos(turn)) * s];
  const wood = "#7a604e";
  kit.beam(wood, at(.05, -.1), at(-.14, .62), .34 * s);
  kit.beam(wood, at(.2, -.1, .1), at(.1, .55), .2 * s);
  kit.beam(wood, at(-.14, .58), at(.18, 1.16), .24 * s);
  for (const [tip, wide] of [[[-.82, 1.55, .1], .14], [[.86, 1.5, -.1], .13], [[.12, 1.9, 0], .13]])
    kit.beam(wood, at(.14, 1.08), at(...tip), wide * s);
  for (const [i, [dx, dy, dz, w]] of [[-.86, 1.62, .1, .66], [.9, 1.56, -.14, .62], [.1, 1.94, 0, .76], [-.34, 1.82, -.4, .55], [.42, 1.72, .42, .5], [-1.28, 1.36, -.2, .4], [1.3, 1.3, .1, .36]].slice(0, crowns).entries())
    mass(kit, at(dx, dy - .28, dz), w * s, w * .95 * s, puff, [["#6f8a5c", "#9db07a", "#44624f"], ["#82985f", "#b9c488", "#527058"]][i % 2], i * 2.1 + x);
}

function cliff(kit, x, z, base, top, wide, colors, grass) {
  const sides = 11, tiers = 6;
  const ring = (i, t) => {
    const a = i % sides * Math.PI * 2 / sides, ledge = 1 + .34 * (chance(i % sides, x) - .5) + .2 * (chance(i % sides, t, z) - .5) + .3 * (1 - t / tiers) ** 2;
    return [x + wide * ledge * Math.cos(a), mix(base, top, t / tiers) + (t && t < tiers ? (chance(t, i % sides) - .5) * .5 : 0), z + wide * .8 * ledge * Math.sin(a)];
  };
  for (let t = 0; t < tiers; t++) for (let i = 0; i < sides; i++)
    kit.quad(colors[(t + (chance(i, t, x) > .7)) % colors.length], [ring(i, t + 1), ring(i + 1, t + 1), ring(i + 1, t), ring(i, t)]);
  for (let i = 0; i < sides; i++) kit.quad(grass, [[x, top + .15, z], [x, top + .15, z], ring(i + 1, tiers), ring(i, tiers)]);
}

function boulder(kit, color, x, y, z, w, h = w * .7) {
  kit.rock(color, [x, y + h * .4, z], [w, h, w * .85], undefined, 1, x * 2.3 + z);
}

function tuft(kit, x, y, z, s, colors) {
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + x, r = .22 * s * chance(x, i), tip = [x + Math.cos(a) * r * 2.4, y + s * (.25 + .28 * chance(z, i)), z + Math.sin(a) * r];
    const foot = [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    kit.quad(colors[i % colors.length], [tip, tip, [foot[0] + .05 * s, y, foot[2]], [foot[0] - .05 * s, y, foot[2]]]);
  }
}

function peak(kit, { x, z, base, h, w, rock, snow, seed }) {
  const n = 11;
  const apex = [x + (chance(seed, 1) - .5) * w * .2, base + h, z];
  const ring = (i, level) => {
    const a = i / n * Math.PI, spread = (1 - level) * (1 + (i % 2 ? .24 : -.16) * chance(seed, i, 2) * 2);
    const lift = level ? h * level * (1 + (chance(seed, i, level * 10) - .5) * .42) : 0;
    return [mix(x, apex[0], level) - Math.cos(a) * w * spread, base + lift, z + Math.sin(a) * w * .42 * spread];
  };
  const tiers = snow ? [0, .28, .58] : [0, .34, .66];
  for (let i = 0; i < n; i++) {
    for (let t = 1; t < tiers.length; t++)
      kit.quad(rock, [ring(i, tiers[t]), ring(i + 1, tiers[t]), ring(i + 1, tiers[t - 1]), ring(i, tiers[t - 1])]);
    kit.quad(snow ?? rock, [apex, apex, ring(i + 1, tiers.at(-1)), ring(i, tiers.at(-1))]);
  }
}

const range = (kit, peaks, shared) => peaks.forEach(([x, h, w, z = shared.z], i) =>
  peak(kit, { ...shared, x, h, w, z, seed: shared.seed + i }));

function lamps(kit, spots, night) {
  for (const [x, y, z] of spots) {
    kit.beam("#4a3330", [x, y - 1.5, z], [x, y - .16, z], .09);
    kit.box(night ? "#ffcb6a" : "#e8b25c", [x, y, z], [.2, .28, .2], undefined, night ? 2.4 : 1);
    kit.box("#4a3330", [x, y + .2, z], [.34, .09, .34]);
  }
}

function hut(kit, [x, y, z], w, h, wall, night) {
  const mid = x + w / 2, ridge = y + h + w * .28, eave = y + h;
  kit.box(wall, [mid, y + h / 2, z], [w, h, 1.3]);
  for (const [end, light] of [[x - .14, 1.12], [x + w + .14, .78]])
    kit.quad("#c4553a", [[end, eave, z + .8], [mid, ridge, z + .8], [mid, ridge, z - .8], [end, eave, z - .8]], undefined, light);
  kit.quad(wall, [[mid, ridge, z + .66], [mid, ridge, z + .66], [x + w, eave, z + .66], [x, eave, z + .66]]);
  humanDoor(kit, { x: x + w * .3, y, z: z + .66, w: w * .24, h: h * .7, night });
  humanWindow(kit, { x: x + w * .72, y: y + h * .45, z: z + .67, night, w: w * .16, h: h * .28 });
}

function pinePass(kit, night) {
  lamps(kit, posts["pine-pass"], night);
  const drop = (x, z) => ramp(4.6, 13, -z - Math.abs(x + 1.5) * .34);
  const bank = (x, z) => ramp(1.9, 9, -z) * ramp(2.4, 11, Math.abs(x + 1)) * 3.4;
  const height = (x, z) => {
    const rough = .5 * chance(Math.round(x * .8), Math.round(z * .8)) - .2;
    const off = ramp(1.1, 3, Math.abs(z - lane(x)));
    return soil + off * rough * .55 + bank(x, z) - 8 * drop(x, z) - ramp(2.2, 7, z) * 1.1;
  };
  land(kit, { x0: -34, x1: 34, z0: -24, z1: 9, step: 1.1, height,
    color: (x, y, z) => y < -1 ? blend(["#27504d", "#3a6658"], patch(x, z)) : blend(["#7d6c60", "#5f7a43", "#748a45", "#a09a54"], patch(x, z)) });
  road(kit, ["#c99a68", "#a67f5c", "#8d8088"]);
  const green = [["#1f4c3f", "#3d7048", "#163532"], ["#24563f", "#55804a", "#193b35"]];
  for (let i = 0; i < 130; i++) {
    const x = -30 + 60 * chance(i, 11), z = -3.4 - 19 * chance(i, 12);
    if (Math.abs(x + 1.5) < 2.6 - z * .28) continue;
    pine(kit, x, height(x, z) - .1, z, 1.7 + 2 * chance(i, 13), green[i % 2]);
  }
  for (const [x, z, h] of [[-4.1, -2.6, 4.4], [-6.2, -1.7, 5], [6.6, -3, 4.8], [-9, -3, 5], [9.4, -2, 4.2], [-2.9, -3.4, 2.1]])
    pine(kit, x, height(x, z) - .1, z, h, green[0]);
  const stone = "#8b8390";
  for (const [x, z, w, h] of [[-2.5, 2.7, 1.2], [-3.4, 2.2, 1.7, 1.3], [2.5, 2.9, 1.3], [3.7, 2.4, 2, 1.2], [6.2, 1.8, 1.6], [-6.4, 2.6, 2.2, 1.6], [1.5, -2, .7], [-1.9, -2.1, .9]])
    boulder(kit, stone, x, height(x, z) - .25, z, w, h);
  for (let i = 0; i < 70; i++) {
    const x = -9 + 18 * chance(i, 31), z = i % 3 ? 1.2 + 2.6 * chance(i, 32) : -1.3 - 1.8 * chance(i, 32);
    tuft(kit, x, height(x, z) - .02, z, .6 + .5 * chance(i, 33), ["#96a04a", "#c2a455", "#5f7c45"]);
  }
  for (const [x, z, w] of [[-1.4, 3.8, .7], [1.6, 4.4, .9]]) boulder(kit, stone, x, height(x, z) - .3, z, w);
  const tones = ruinTones({ day: "#c3ab9c", night: "#6d647c", deep: "#6f5a66" }, night);
  giantWall(kit, tones, { x0: 2.2, x1: 9.4, base: -.4, courses: [1.5, 1.25, 1.1], z: -3.6, depth: 2, seed: 4, top: x => x > 7.4 ? 2.5 : Infinity });
  giantBlock(kit, tones, { x0: 2.6, x1: 6.4, y0: 3.45, y1: 4.5, z: -3.8, depth: 1.7, seed: 12 });
  hut(kit, [3.1, 4.5, -4.5], 1.9, 1.15, "#e9d6b6", night);
  hut(kit, [6.6, 3.45, -4.4], 1.3, .8, "#d9b592", night);
  for (let k = 0; k < 7; k++) giantBlock(kit, tones, { x0: 1.5 + k * .12, x1: 2.25 + k * .12, y0: soil + k * .42, y1: soil + .4 + k * .42, z: -2.9 - k * .1, depth: .8, seed: 60 + k });
  range(kit, [[-30, 9, 13], [-15, 5.4, 9], [15, 7, 10], [29, 11, 14]],
    { z: -36, base: -7, rock: "#35605c", seed: 50 });
  range(kit, [[-44, 24, 24], [-17, 19, 17], [8, 15, 16], [27, 27, 22], [52, 21, 24]],
    { z: -70, base: -8, rock: "#566a94", snow: "#f4ead9", seed: 70 });
  range(kit, [[-66, 34, 34], [-6, 37, 27], [62, 40, 38]],
    { z: -128, base: -10, rock: "#8092b8", snow: "#fdf0dc", seed: 90 });
}

function coastRoad(kit, night) {
  lamps(kit, posts["coast-road"], night);
  const sea = -6;
  const edge = x => -2.4 - .7 * Math.sin(x / 3.1) - .5 * Math.sin(x / 1.3 + 2) - 5 * ramp(8, 14, x) + 1.1 * ramp(5, 9, -x);
  const height = (x, z) => soil + ramp(1.1, 2.6, Math.abs(z - lane(x))) * (.24 * chance(Math.round(x), Math.round(z)) - .1) - ramp(1.8, 7, z) * 1.3;
  for (let x = -34; x < 34; x += 1.1) {
    const next = x + 1.1, a = edge(x), b = edge(next), ha = height(x, a), hb = height(next, b);
    for (const [from, to, color] of [[0, .45, "#97914f"], [.45, 1, "#b29a62"]])
      kit.quad(color, [[x, mix(ha, height(x, 1.2), from), mix(a, 1.2, from)], [next, mix(hb, height(next, 1.2), from), mix(b, 1.2, from)],
        [next, mix(hb, height(next, 1.2), to), mix(b, 1.2, to)], [x, mix(ha, height(x, 1.2), to), mix(a, 1.2, to)]]);
    const face = ["#d9a97c", "#c98d68", "#a9705f"];
    let top = [[x, ha, a], [next, hb, b]];
    for (let tier = 1; tier <= 3; tier++) {
      const y = mix(soil, sea, tier / 3), bulge = i => .55 * tier * (.4 + chance(Math.round(i * 10), tier));
      const low = [[x, y, a - bulge(x)], [next, y, b - bulge(next)]];
      kit.quad(face[(tier + Math.round(x)) % 3 ? tier - 1 : 0], [top[0], top[1], low[1], low[0]]);
      top = low;
    }
    kit.quad("#f4f4e6", [[x, sea + .06, top[0][2] - .3 - .5 * chance(x, 5)], [next, sea + .06, top[1][2] - .3 - .5 * chance(next, 5)],
      [next, sea + .05, top[1][2] + .3], [x, sea + .05, top[0][2] + .3]]);
  }
  land(kit, { x0: -34, x1: 34, z0: 1.2, z1: 9, step: 1.1, height,
    color: (x, y, z) => blend(["#a2805a", "#77823f", "#8d9145", "#c0a75c"], patch(x, z)) });
  road(kit, ["#eccb94", "#cda678", "#d8c3a8"]);
  const bands = [[-3, -12, "#149a94"], [-12, -24, "#0c6f88"], [-24, -48, "#0d5080"], [-48, -100, "#17447a"], [-100, -320, "#2f5f90"]];
  for (const [near, far, color] of bands) kit.quad(color, [[-260, sea, far], [260, sea, far], [260, sea, near], [-260, sea, near]]);
  for (let i = 0; i < 150; i++) {
    const z = -7 - 70 * chance(i, 41) ** 1.6, x = (chance(i, 42) - .5) * (16 - z * 1.7), long = .5 + 1.7 * chance(i, 43);
    kit.quad(i % 4 ? "#64c0bc" : "#dcefe2", [[x, sea + .08, z], [x + long, sea + .08, z], [x + long * .8, sea + .08, z + .16], [x + long * .2, sea + .08, z + .16]]);
  }
  const marble = ruinTones({ day: "#bfa283", night: "#8b86a4", deep: "#8a7670" }, night);
  for (let x = -13, i = 0; x < 13; x += 1.55, i++) if (i % 5 !== 3 && i !== 8)
    giantBlock(kit, marble, { x0: x, x1: x + 1.3, y0: soil - .1, y1: soil + .26 + .2 * chance(i, 3), z: Math.min(-1.25 + lane(x), edge(x) + .9), depth: .5, seed: i });
  const strata = ["#d08a56", "#a9603f", "#e0ac74"];
  cliff(kit, 8, -13.5, sea, sea + 8.2, 3.6, strata, "#8d9148");
  cliff(kit, 4.3, -12.4, sea, sea + 3.6, 1.4, strata, "#8d9148");
  cliff(kit, 14, -16, sea, sea + 9, 4.8, strata, "#7e8844");
  cliff(kit, 22.5, -20, sea, sea + 7.6, 6.5, strata, "#8d9148");
  for (const [x, y, z, h] of [[12.1, sea + 9, -15, 2.8], [13.7, sea + 9, -16.5, 2], [4.3, sea + 3.6, -12.4, 1.6]]) cypress(kit, x, y, z, h);
  const deck = sea + 8.35;
  giantBlock(kit, marble, { x0: 4.9, x1: 10.9, y0: deck, y1: deck + .5, z: -12.6, depth: 2.4, seed: 5 });
  for (const [i, x] of [5.5, 6.9, 8.3, 9.7].entries()) {
    const tall = [3.4, 3.4, 3.4, 1.7][i];
    kit.cylinder("#f3e4c6", [x, deck + .5, -13.6], tall, .34, .28, undefined, 1, 8);
    if (i < 3) giantBlock(kit, marble, { x0: x - .5, x1: x + .5, y0: deck + .5 + tall, y1: deck + .85 + tall, z: -13.2, depth: .8, seed: i + 30 });
  }
  giantBlock(kit, marble, { x0: 5, x1: 8.9, y0: deck + 4.25, y1: deck + 4.9, z: -13.1, depth: 1, seed: 40 });
  for (const [x, z, w, h] of [[-9, -15, 1.3, 5.4], [-11.6, -17, .9, 3.2], [-6.8, -26, .8, 2.2]]) {
    cliff(kit, x, z, sea, sea + h, w, ["#b98672", "#9d6d66"], "#8d9148");
    kit.quad("#eef2e6", [[x - w * 1.4, sea + .09, z + .4], [x, sea + .09, z - 1.2], [x + w * 1.4, sea + .09, z + .4], [x, sea + .09, z + w]]);
  }
  range(kit, [[-92, 11, 30], [-52, 6, 18], [58, 8, 34]], { z: -130, base: sea - .5, rock: "#2f4f74", seed: 110 });
  for (const [x, z, h] of [[-3.7, -1.9, 3.6], [-4.5, -1.5, 2.7], [6.8, -2, 3.2], [-10, -2, 4], [11.5, -5.5, 3.3]])
    cypress(kit, x, soil - .1, z, h);
  for (const [x, z, w] of [[-2.6, 2.7, 1.1], [-3.8, 2.2, 1.8], [2.7, 2.8, 1.3], [4.1, 2.1, 1.7], [6.8, 1.9, 1.9], [-7, 2.4, 2.1], [3.2, -1.6, .8]])
    boulder(kit, "#bd9880", x, height(x, z) - .25, z, w);
  for (const [x, z, w] of [[-1.4, 3.8, .7], [1.6, 4.4, .9]]) boulder(kit, "#bd9880", x, height(x, z) - .3, z, w);
  for (let i = 0; i < 90; i++) {
    const x = -10 + 20 * chance(i, 51), z = i % 3 ? 1.2 + 2.8 * chance(i, 52) : -1.1 - 1.1 * chance(i, 52);
    tuft(kit, x, height(x, z) - .02, z, .55 + .55 * chance(i, 53), ["#7d8c3d", "#d2b15a", "#4f6b3c"]);
    if (!(i % 4)) for (let j = 0; j < 4; j++)
      kit.rock(j % 2 ? "#fbf3e2" : "#e25a48", [x + .14 * (j - 1.5), height(x, z) + .2 + .05 * chance(i, j), z + .1], [.09, .09, .09]);
  }
}

function oliveLane(kit, night) {
  lamps(kit, posts["olive-lane"], night);
  const rise = z => .55 * ramp(2.6, 3.6, -z) + .75 * ramp(8.4, 9.6, -z) + .9 * ramp(15, 16.4, -z) + 1.3 * ramp(21, 30, -z);
  const height = (x, z) => soil + rise(z) + ramp(1.2, 2.4, Math.abs(z - lane(x))) * (.14 * chance(Math.round(x), Math.round(z)) - .06) - ramp(2.4, 8, z) * 1.1;
  land(kit, { x0: -40, x1: 40, z0: -40, z1: 9, step: 1.15, height,
    color: (x, y, z) => z < -20 ? blend(["#7f8a44", "#b0904c"], patch(x, z)) : blend(["#a95f3c", "#c4894a", "#8a8a3c", "#c0a852"], patch(x, z)) });
  road(kit, ["#e3b47e", "#c58a5c", "#d9c2a4"], 1.7);
  const walling = (x0, x1, z, base, s) => {
    for (let x = x0, i = 0; x < x1; x += .42, i++)
      kit.rock(["#d3bfa4", "#bba48e", "#e0cfb0"][i % 3], [x, base + .14 * s, z + .1 * chance(i, z)], [.46 * s, .3 * s, .36], undefined, 1, i);
  };
  walling(-20, -1.6, -1.6, soil, 1);
  walling(.4, 16, -1.7, soil, 1);
  for (const z of [-8.6, -15.2]) walling(-22, 22, z, soil + rise(z + .9), 1.3);
  const tones = ruinTones({ day: "#d9bd9c", night: "#776a80", deep: "#86685c" }, night);
  const y = x => height(x, -6);
  giantWall(kit, tones, { x0: 1.4, x1: 8.4, base: y(4) - .4, courses: [1.35, 1.2, 1.1], z: -6.2, depth: 2.4, seed: 6, top: x => x < 2.6 ? y(4) + 1.6 : Infinity });
  const floor = y(4) + 3.25;
  hut(kit, [3.1, floor, -7], 1.9, 1.3, "#f2e2c4", night);
  hut(kit, [5.5, floor, -7.3], 2.1, 1, "#e6bd92", night);
  cypress(kit, 8.1, floor, -7.4, 3.2);
  for (const [x, w] of [[-9.4, 2.4], [-6.9, 2.1]]) {
    for (let k = 0; k < 3; k++)
      kit.cylinder(tones.stone, [x, height(x, -7) + k * .9 - .2, -7.2], .86, w * .34, w * .34, undefined, 1 - .08 * (k % 2), 11);
  }
  giantBlock(kit, tones, { x0: -10.8, x1: -5.6, y0: height(-8, -7) + 2.5, y1: height(-8, -7) + 3.4, z: -6.6, depth: 1.5, seed: 21 });
  giantBlock(kit, tones, { x0: -1.2, x1: .6, y0: soil - .2, y1: soil + .75, z: -4.6, depth: 1.1, seed: 23 });
  olive(kit, -3.5, soil - .05, -2.3, 1.45, .25);
  olive(kit, 5.6, soil - .05, -2.7, 1.2, -.5);
  olive(kit, -7.8, soil - .05, -3, 1.3, 1);
  olive(kit, 10.4, soil - .05, -2.4, 1.35, .4);
  for (let row = 0; row < 3; row++) for (let i = -8; i <= 8; i++) {
    const x = i * 3.1 + (row % 2) * 1.5 + chance(i, row), z = [-4.9, -11.6, -18.4][row] - chance(row, i);
    if (row === 0 && x > -1.2 && x < 9) continue;
    olive(kit, x, height(x, z) - .08, z, .8 + .3 * chance(i, row, 3), i + row, row ? 3 : 5);
  }
  for (let i = 0; i < 44; i++) {
    const x = -38 + 76 * chance(i, 61), z = -23 - 15 * chance(i, 62);
    cypress(kit, x, height(x, z) - .2, z, 2.2 + 2.6 * chance(i, 63));
  }
  range(kit, [[-38, 8, 22], [-6, 6, 18], [26, 10, 24]], { z: -48, base: 1.4, rock: "#76804e", seed: 150 });
  range(kit, [[-56, 20, 34], [-10, 15, 26], [22, 22, 28], [62, 18, 34]], { z: -84, base: -1, rock: "#7280a8", seed: 170 });
  range(kit, [[-30, 27, 44], [50, 30, 48]], { z: -140, base: -3, rock: "#9a9cc0", snow: "#f3e2d8", seed: 190 });
  for (const [x, z, w] of [[-2.7, 2.6, 1], [-3.9, 2.1, 1.6], [2.8, 2.8, 1.1], [4.3, 2.2, 1.5], [7, 2, 1.8], [-6.8, 2.5, 1.8]])
    boulder(kit, "#c4a98e", x, height(x, z) - .25, z, w);
  for (const [x, z, w] of [[-1.4, 3.8, .7], [1.6, 4.4, .9]]) boulder(kit, "#c4a98e", x, height(x, z) - .3, z, w);
  for (let i = 0; i < 110; i++) {
    const x = -11 + 22 * chance(i, 71), z = i % 4 ? 1.2 + 2.9 * chance(i, 72) : -2 - .5 * chance(i, 72);
    tuft(kit, x, height(x, z) - .02, z, .55 + .55 * chance(i, 73), ["#8f8f3c", "#e0b552", "#6c7a38"]);
    if (!(i % 5)) for (let j = 0; j < 4; j++)
      kit.rock(j % 2 ? "#f6d24a" : "#d9473c", [x + .15 * (j - 1.5), height(x, z) + .18 + .06 * chance(i, j), z + .1], [.09, .09, .09]);
  }
}

const posts = {
  "pine-pass": [[-2.4, 2.1, -1.6], [2.1, 2.1, -2], [4, 5.5, -3], [7.2, 4.2, -3.4], [-6.5, 2.1, -1.8], [-3.8, 2, -6]],
  "coast-road": [[-2.5, 2.1, -1.3], [2.4, 2.1, -1.4], [6, 3.6, -12.6], [9.6, 3.6, -12.6], [-9, 2.1, -1.2], [8, 2.1, -1.4]],
  "olive-lane": [[-2.2, 2.1, -1.7], [2.3, 2.1, -1.8], [4, 4.6, -5.6], [6.7, 4.4, -6], [-7.5, 2.4, -6], [9.5, 2.1, -1.8]],
};

const framing = {
  wide: { eye: [0, 3.7, 9], aim: [0, 1.75, 0], lens: 1 },
  tall: { eye: [0, 4, 8.2], aim: [0, 2.15, 0], lens: 1.15 },
};

const set = (name, build, views = {}) => ({
  build,
  lights: posts[name].map(at => [...at, 2]),
  extent: [[-60, 0, -150], [60, 0, 12]],
  path: Array.from({ length: 29 }, (_, i) => {
    const x = i / 2 - reach;
    return [x, feet, lane(x)];
  }),
  views: { main: framing, ...views },
});

export const roadSets = {
  "pine-pass": set("pine-pass", pinePass),
  "coast-road": set("coast-road", coastRoad),
  "olive-lane": set("olive-lane", oliveLane, {
    other: { wide: { ...framing.wide, eye: [-2.6, 3.7, 8.7] }, tall: { ...framing.tall, eye: [-1.7, 4, 8] } },
  }),
};

export function roadCamera({ set: name, offset: [x, y, z], view }, finder) {
  const { eye, aim, lens: held } = roadSets[name].views[view][finder.w < finder.h ? "tall" : "wide"];
  const lens = held * (finder.w > finder.h && finder.h < 500 ? 1.15 : 1);
  const [ex, ey, ez] = [eye[0] + x, eye[1] + y, eye[2] + z];
  const camera = [ex, ey, ez, Math.atan2(aim[0] + x - ex, ez - aim[2] - z), lens, 0];
  camera[5] = .5 - finder.project({ x: aim[0] + x, y: aim[1] + y, z: aim[2] + z }, camera).top / finder.h;
  return (k, point) => [ex + .2 * (point.x - x), ey, ez, camera[3], lens, camera[5]];
}
