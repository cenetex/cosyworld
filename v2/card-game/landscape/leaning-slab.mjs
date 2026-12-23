import { giantBlock, giantWall, moved, rubble, ruinTones } from "./giant-ruins.mjs";
import { hearth, hollow, humanDoor, humanWindow, jug, lampLight, pottedGreen, washing } from "./ruin-homes.mjs";

const floor = .65, toe = 5, slope = .64, thick = 1.9, back = -9.2;
const mint = { day: "#bccab6", night: "#20222e", deep: "#6f8583" };
const paints = { cream: "#ffe6b4", mint: "#dfeac0", brick: "#b4573f", ochre: "#dcae66", sage: "#5f8a72", teal: "#2f6b70" };

const wave = (x, k) => Math.sin(x * 2.3 + k * 1.7) * .6 + Math.sin(x * 5.1 + k) * .4;
const under = (x, z = -3.2) => Math.max(-.2, (toe - x) * slope + (z + 3.2) * .16);
const front = x => -3.6 + .12 * wave(x, 2);

const hung = [[-5.05, 3.75, -3.8, 1], [-2.75, 2.75, -3.8, 1.1], [1.35, 1.6, -3.75, 1.1], [-1.3, 2.4, -6, 1]];
const kept = [2.28, .02, -2.55, .95];
export const slabLamps = [kept, ...hung].map(([x, y, z, power]) => [x, y + floor + .15, z, power]);

function slab({ quad }, tones, night) {
  const { stone, deep, k } = tones, cuts = Array.from({ length: 13 }, (_, i) => 3.85 - i * 1.05 + (i ? .2 * wave(i, 3) : 0));
  const low = x => under(x) + Math.max(0, .16 * wave(x, 1)), high = x => under(x) + thick + .2 * wave(x, 4);
  const profile = [[0, -.07], [.09, 0, .5], [.2, 0, .8], [.21, -.04, .4, deep], [.235, -.04, .42, deep], [.245, 0, 1.2], [.9, 0, 1.02], [1, -.06, 1.24, night ? "#2f3a38" : "#93a86c"]];
  for (let i = 1; i < cuts.length; i++) {
    const [r, l] = [cuts[i - 1], cuts[i]], hue = k * (.94 + .07 * wave(i, 5));
    const at = (x, v, out) => [i === 1 && x === r ? r - .35 * v : x, low(x) + (high(x) - low(x)) * v, front(x) + out];
    for (let j = 1; j < profile.length; j++) {
      const [s, back] = profile[j - 1], [t, out, light, color = stone] = profile[j];
      quad(color, [at(l, t, out), at(r, t, out), at(r, s, back), at(l, s, back)], undefined, light * hue);
    }
    for (let j = 0; j < 5; j++) {
      const at = (x, v) => { const z = (front(x) - .07) * (1 - v) + back * v; return [x, v ? under(x, z) : low(x), z]; };
      quad(night ? "#7a6a63" : deep, [at(l, j / 5), at(r, j / 5), at(r, (j + 1) / 5), at(l, (j + 1) / 5)], undefined, .82 - .09 * j);
    }
    quad(i % 3 ? stone : "#93a86c", [[l, high(l), back], [i === 1 ? r - .35 : r, high(r), back], [i === 1 ? r - .35 : r, high(r), front(r) - .06], [l, high(l), front(l) - .06]], undefined, hue * 1.15);
  }
  for (const [end, lean] of [[cuts[0], -.35], [cuts.at(-1), 0]]) {
    const face = (i, j) => {
      const z = front(end) + (back - front(end)) * i / 5, foot = i ? under(end, z) : low(end), rough = i % 5 && j % 3 ? .16 * wave(i * 2.7, j) : 0;
      return [end + lean * j / 3 + rough, foot + (high(end) - foot) * j / 3, z];
    };
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++)
      quad(stone, [face(i, j + 1), face(i + 1, j + 1), face(i + 1, j), face(i, j)], undefined, k * (1.05 + .2 * wave(i * 3.1, j)));
  }
  for (const x of [-4.4, -.9, 2.3]) {
    const y = under(x) + .92, z = front(x) + .09, s = .17;
    quad(deep, [[x - s, y + s, z], [x + s, y + s, z], [x + s, y - s, z], [x - s, y - s, z]], undefined, .55 * k);
    quad(stone, [[x - s, y - s, z + .01], [x + s, y - s, z + .01], [x + s, y - s - .05, z + .02], [x - s, y - s - .05, z + .02]], undefined, 1.3 * k);
  }
  const crack = [[.95, 1.7], [.75, 1.35], [.92, 1.02], [.62, .72], [.7, .42]];
  for (let i = 1; i < crack.length; i++) {
    const [[a, b], [c, d]] = [crack[i - 1], crack[i]], z = front(a) + .1, w = .07 - .012 * i;
    quad(deep, [[a - w, under(a) + b, z], [a + w, under(a) + b, z], [c + w * .7, under(c) + d, z], [c - w * .7, under(c) + d, z]], undefined, .5 * k);
  }
}

function stump(kit, tones, x, z, r, lift = 0) {
  const top = under(x, z) - .22, drums = Math.max(1, Math.round(top / 1.5));
  for (let i = 0; i < drums; i++) {
    const y = i * top / drums, h = top / drums, u = x + .09 * wave(i + x, 1), wide = r * (1 - .04 * i);
    kit.cylinder(tones.stone, [u, y, z], h - .05, wide * 1.03, wide, undefined, tones.k * (.8 + .06 * (i % 2)), 14);
    kit.cylinder(tones.deep, [u, y + h - .06, z], .06, wide * .93, wide * .93, undefined, .5 * tones.k, 14);
    for (let a = -3; a <= 3; a++) {
      const n = a * .43 + .1, s = Math.sin(n) * wide * 1.03, c = Math.cos(n) * wide * 1.03 + .02;
      kit.quad(tones.deep, [[u + s - .035, y + h * .93, z + c], [u + s + .035, y + h * .93, z + c], [u + s + .035, y + .08, z + c], [u + s - .035, y + .08, z + c]], undefined, .8 * tones.k);
    }
  }
  for (const [d, s] of [[-.45, .34], [.35, .42]]) kit.box(tones.stone, [x + d * r, top + .1 + lift, z + r * .55], [s * 1.5, .3, .5], undefined, 1.05 * tones.k, d * .4);
}

function house(kit, { x0, x1, z, h, depth = 2, wall, band, lean = 0, tile, night }, doors, panes = []) {
  const { box, quad } = kit;
  const x = (x0 + x1) / 2, w = x1 - x0, k = night ? .62 : 1.15;
  hollow(kit, { x0, x1, y: 0, z, h, depth, wall, night, k }, [...doors, ...panes]);
  for (const o of doors) humanDoor(kit, { z, night, deep: true, ...o });
  for (const o of panes) humanWindow(kit, { z, night, deep: true, ...o });
  const [first] = doors, gap = [first.x - first.w / 2 - .18, first.x + first.w / 2 + .18];
  if (band) for (const [a, b] of [[x0, gap[0]], [gap[1], x1]]) if (b - a > .02) box(band, [(a + b) / 2, .22, z], [b - a + .03, .44, .05], undefined, k);
  if (!tile) return box(wall, [x, h + .06, z - depth / 2], [w + .16, .16, depth + .2], undefined, 1.12 * k);
  const [l, r] = [h + .1 + Math.max(0, lean), h + .1 + Math.max(0, -lean)];
  quad(tile, [[x0 - .15, l + .3, z - depth], [x1 + .15, r + .3, z - depth], [x1 + .15, r, z + .3], [x0 - .15, l, z + .3]], undefined, 1.1 * k);
  quad(tile, [[x0 - .15, l, z + .3], [x1 + .15, r, z + .3], [x1 + .15, r - .13, z + .3], [x0 - .15, l - .13, z + .3]], undefined, .72 * k);
  quad(wall, [[x0, l, z + .001], [x1, r, z + .001], [x1, h - .02, z + .001], [x0, h - .02, z + .001]], undefined, .9 * k);
  for (let u = x0 - .1; u < x1 + .1; u += .24) {
    const y = l + (r - l) * (u - x0 + .15) / (w + .3);
    quad(tile, [[u, y + .3, z - depth], [u + .06, y + .3, z - depth], [u + .06, y + .03, z + .31], [u, y + .03, z + .31]], undefined, .8 * k);
  }
}

function village(kit, night) {
  const { box, quad, beam } = kit, k = night ? .62 : 1;
  house(kit, { x0: -5.9, x1: -4.15, z: -4, h: 4.15, wall: paints.brick, band: paints.cream, night }, [{ x: -4.75, y: 0, w: .85, h: 1.75, paint: paints.teal, open: .3 }, { x: -5.1, y: 2.35, w: .75, h: 1.5, paint: paints.ochre }]);
  box(hearth.oakLit, [-5, 2.28, -3.62], [1.9, .1, .85], undefined, k);
  for (const x of [-5.9, -5.45, -5, -4.55, -4.1]) beam(hearth.oak, [x, 2.3, -3.24], [x, 2.95, -3.24], .06);
  beam(hearth.oakLit, [-5.95, 2.96, -3.24], [-4.05, 2.96, -3.24], .08);

  house(kit, { x0: -3.75, x1: -1.95, z: -4.7, h: 2.25, wall: paints.cream, tile: paints.teal, lean: .55, night }, [{ x: -3.25, y: 0, w: .8, h: 1.65, paint: paints.sage, open: .75 }], [{ x: -2.4, y: 1.05, w: .5, h: .6, paint: paints.brick }]);

  house(kit, { x0: -.7, x1: 1.5, z: -4.1, h: 1.86, wall: paints.mint, band: paints.brick, tile: paints.brick, lean: .75, night }, [{ x: .5, y: .14, w: .92, h: 1.62, paint: paints.brick, open: .32 }], [{ x: -.28, y: 1.02, w: .44, h: .62, paint: paints.teal }]);
  box(paints.cream, [.55, .07, -3.78], [1.7, .14, .7], undefined, k);
  quad(paints.brick, [[-.49, 1.64, -4.07], [-.24, 1.64, -4.07], [-.34, 1.02, -4.07], [-.5, 1.02, -4.07]], undefined, night ? 1.2 : 1);

  house(kit, { x0: 1.8, x1: 2.8, z: -4.3, h: .88, wall: paints.ochre, tile: hearth.oak, lean: .3, depth: 1.4, night }, [{ x: 2.25, y: 0, w: .56, h: .78, paint: paints.sage, open: .5 }]);
}

function dailyLife(kit, night) {
  const { beam } = kit;
  washing(kit, [-3.9, 3.95, -3.5], [-.55, 3.1, -3.5], .2, [paints.cream, paints.brick, hearth.linen, paints.sage, paints.cream], night, .95);
  washing(kit, [-.3, 2.86, -3.5], [1.25, 2.02, -3.5], .08, [hearth.linen, paints.ochre, paints.brick, hearth.linen], night, .42);
  for (const [x, y, z, s, color] of [[-1.05, 0, -3.75, .62], [-1.45, 0, -3.5, .42, "#d9a066"], [1.55, 0, -3.72, .4], [-2.2, 0, -4.3, .5]]) jug(kit, [x, y, z], s, color);
  pottedGreen(kit, [-3.95, 0, -3.75], .8, "#d8513a");
  pottedGreen(kit, [-5.75, 2.33, -3.45], .5, "#e9c46a");
  stool(kit, [1.14, .14, -3.66], .3, paints.sage);
  for (const [i, x] of [-2.95, -2.58].entries()) beam(hearth.oakLit, [x, 0, -4.05], [x + .06 * (i ? -1 : 1), 2.5, -4.5], .06);
  for (let i = 1; i < 8; i++) beam(hearth.oak, [-2.95, i * .31, -4.05 - i * .055], [-2.6, i * .31, -4.05 - i * .055], .045);
}

function liftingStone(kit, tones, night) {
  const { box, beam, quad, cylinder } = kit;
  const [x, z] = [1.5, -2.62], stone = night ? "#77727c" : "#74857c", rub = night ? "#8c8280" : "#a9b8a2", shine = night ? "#b9a994" : "#d3dac0";
  quad(night ? "#4b4148" : "#a58b6c", [[x - .75, .006, z - .3], [x + .75, .006, z - .25], [x + .62, .006, z + .55], [x - .6, .006, z + .62]]);
  quad("#33283a", [[x - .5, .012, z - .1], [x + .5, .012, z - .1], [x + .56, .012, z + .3], [x - .54, .012, z + .3]]);
  giantBlock(moved(kit, [x, .09, z]), { ...tones, stone, k: 1 }, { x0: -.52, x1: .52, y0: 0, y1: .5, z: .24, depth: .55, seed: 6 });
  for (const s of [-1, 1]) {
    const u = x + s * .3;
    for (const [w, color, lift] of [[.14, rub, 0], [.08, shine, .004]]) {
      const worn = (y0, z0, y1, z1, a, b, light) => quad(color, [[u - a, y0 + lift, z0], [u + a, y0 + lift, z0], [u + b, y1 + lift, z1], [u - b, y1 + lift, z1]], undefined, light);
      worn(.6, z + .1, .53, z + .27 + lift, w * .7, w, 1.1);
      worn(.53, z + .3 + lift, .47, z + .3 + lift, w, w, 1.05);
      worn(.47, z + .3 + lift, .38 + w * .2, z + .3 + lift, w, w * .45, .95);
    }
    box(tones.stone, [x + s * .47, .05, z + .1], [.16, .1, .2], undefined, .9, s * .4);
  }
  stool(kit, [2.68, 0, -2.72], .46, paints.brick);
  beam(hearth.oakLit, [2.56, .5, -2.67], [2.88, .56, -2.77], .025);
  cylinder(hearth.linen, [2.62, .48, -2.7], .13, .07, .05, undefined, 1.1, 8);
}

function stool({ box, beam, cylinder }, [x, y, z], s, cloth) {
  for (const a of [.5, 2.6, 4.7]) beam(hearth.oak, [x + .5 * s * Math.cos(a), y, z + .5 * s * Math.sin(a)], [x + .28 * s * Math.cos(a), y + s * .95, z + .28 * s * Math.sin(a)], .055);
  cylinder(hearth.oakLit, [x, y + s * .92, z], .06, s * .5, s * .52, undefined, 1, 10);
  box(cloth, [x, y + s * .92 + .08, z], [s * .8, .06, s * .7], undefined, 1.05, .2);
}

function slabTree({ beam, rock }, night) {
  const x = 2.75, y = under(x) + thick - .05, z = -4.2, k = night ? .4 : 1;
  for (const [a, b, w] of [[[0, 0], [.1, .55], .13], [[.1, .5], [-.22, .95], .08], [[.1, .5], [.42, .98], .08], [[0, .06], [-.4, -.1], .06], [[0, .06], [.38, -.3], .06]])
    beam(hearth.oak, [x + a[0], y + a[1], z], [x + b[0], y + b[1], z + (b[1] < 0 ? .62 : 0)], w, undefined, k);
  for (const [dx, dy, s] of [[-.28, 1.1, .62], [.45, 1.12, .6], [.08, 1.36, .74]]) rock("#74925a", [x + dx, y + dy, z], [s * 1.25, s * .8, s], undefined, k, dx * 5);
}

export function leaningSlab(place, night) {
  const kit = moved(place, [0, floor, 0]), tones = ruinTones(mint, night), dark = { ...tones, stone: night ? "#2c2a36" : "#5d6d6e" };
  for (let i = 0; i < 8; i++) kit.quad(night ? "#3a3440" : "#8a8f86", [[-8 + i * 1.6, .004, back], [-6.4 + i * 1.6, .004, back], [-6.4 + i * 1.6, .004, -3.3 + .2 * wave(i + 1, 2)], [-8 + i * 1.6, .004, -3.3 + .2 * wave(i, 2)]], undefined, .8);
  giantWall(kit, dark, { x0: -8.4, x1: 3.6, base: 0, courses: [1.5, 1.3, 1.4, 1.2, 1.4], z: back + .5, depth: .6, top: x => under(x, back) + .9, seed: 31 });
  slab(kit, tones, night);
  for (const [x, z, r] of [[-7.4, -4.6, 1.2], [-1.3, -5.7, .72], [3.3, -5.6, .4]]) stump(kit, tones, x, z, r);
  giantBlock(kit, dark, { x0: 2.95, x1: 3.95, y0: -.05, y1: .72, z: -3.72, depth: 1.5, seed: 4 });
  rubble(kit, tones, [[3.35, 0, -3.35, .34], [3.72, 0, -3.45, .22], [-6.3, 0, -3.2, .5]]);
  const homes = moved(kit, [0, 0, -.35]);
  village(homes, night);
  dailyLife(homes, night);
  liftingStone(kit, tones, night);
  slabTree(kit, night);
  for (const [x, y, z] of hung) lampLight(kit, [x, y, z], night, Math.max(.1, under(x, z) - y - .2));
  lampLight(kit, kept, night, 0);
}
