import { bark, foliage } from "../shore-materials.mjs";
import { chance } from "./giant-ruins.mjs";

const soil = .62, long = 17;
const mix = (a, b, t) => a + (b - a) * t;
export const tunnelLane = x => .3 * Math.sin(x / 3);
const leaves = ["#4c5c4e", "#5f6e58", "#3b4a42", "#76816a"];

function limb(kit, spine, widths) {
  const sides = 7;
  const ring = (n, i) => {
    const a = i % sides * Math.PI * 2 / sides, r = widths[n] * (1 + .22 * Math.sin(3 * a + n)), [x, y, z] = spine[n];
    return [x + r * Math.cos(a), y + (n > 2 ? r * .7 * Math.sin(a) : 0), z + r * Math.sin(a)];
  };
  for (let n = 1; n < spine.length; n++) for (let i = 0; i < sides; i++)
    kit.quad(bark, [ring(n, i), ring(n, i + 1), ring(n - 1, i + 1), ring(n - 1, i)], undefined, .72 + .28 * chance(i, n));
}

function strand(kit, [x, y, z], length, seed, drift) {
  const joints = Math.max(3, Math.round(length / .2));
  const at = i => [x + .05 * Math.sin(i * .9 + seed), y - length * i / joints, z + drift * (i / joints) ** 2 * length];
  for (let i = 0; i < joints; i++) {
    const [a, b, c] = at(i), [u, v, w] = at(i + 1), side = i % 2 ? 1 : -1, tone = foliage(leaves[(seed + i) % 4]);
    kit.quad(leaves[2], [[a, b, c - .007], [a, b, c + .007], [u, v, w + .006], [u, v, w - .006]]);
    for (const way of [side, -side])
      kit.quad(tone, [[a, b, c], [a + .02, b - .07, c + way * .035], [a + .03, b - .2, c + way * .06], [a, b - .1, c + way * .008]], undefined, way > 0 ? 1 : .82);
  }
}

function crown(kit, [x, y, z], radius, seed) {
  const sides = 8, shape = [[-.5, .3], [-.3, .95], [.1, 1], [.5, .6], [.7, 0]];
  const ring = ([rise, wide], i) => {
    const a = i % sides * Math.PI * 2 / sides + seed, r = radius * wide * (.75 + .5 * chance(seed, i % sides, wide));
    return [x + 1.2 * r * Math.cos(a), y + radius * (rise + .16 * chance(i % sides, seed)), z + r * Math.sin(a)];
  };
  for (let k = 1; k < shape.length; k++) for (let i = 0; i < sides; i++)
    kit.quad(foliage(leaves[(k + i + seed) % 4]), [ring(shape[k], i), ring(shape[k], i + 1), ring(shape[k - 1], i + 1), ring(shape[k - 1], i)],
      undefined, .55 + .12 * k);
}

function willow(kit, x, side, seed, out = 0) {
  const roll = n => chance(seed, n), z0 = tunnelLane(x) + side * (1.35 + .5 * roll(1) + out), wide = .17 + .13 * roll(3), up = 2.75 + .6 * roll(2);
  const bend = .5 * (roll(4) - .5), at = [[0, -.4], [.02, .3], [.16, 1.05], [.05, 1.8], [-.6, 2.45], [-1.5, up]];
  limb(kit, at.map(([dz, y], i) => [x + bend * i * .5, soil + y, z0 + side * dz]), [2.1, 1.25, 1, .85, .6, .3].map(n => n * wide));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + seed, r = wide * (2 + 1.1 * roll(i + 5));
    limb(kit, [[x, soil + .2, z0], [x + r * .5 * Math.cos(a), soil + .06, z0 + r * .5 * Math.sin(a)], [x + r * Math.cos(a), soil - .08, z0 + r * Math.sin(a)]],
      [wide * .7, wide * .4, .02]);
  }
}

export function willowTunnel(kit) {
  for (let x = -long; x < long; x += .7) {
    const next = x + .7, verge = (u, side) => tunnelLane(u) + side * (.92 + .22 * chance(Math.round(u * 10), side));
    for (const side of [-1, 1]) {
      const a = verge(x, side), b = verge(next, side), tone = ["#6f6250", "#665a4a", "#776a56"][Math.round((x + long) / .7) % 3];
      kit.quad(tone, [[x, soil + .03, tunnelLane(x)], [next, soil + .03, tunnelLane(next)], [next, soil, b], [x, soil, a]]);
      kit.quad("#40433a", [[x, soil, a], [next, soil, b], [next, soil - .3, b + side * .3], [x, soil - .3, a + side * .3]]);
    }
  }
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 34; j++) {
    const z = side * (.8 + i * 1.4), x = j - long;
    kit.quad(["#22363c", "#263e42", "#1d2f36"][(i + 2 * j) % 3], [[x, soil - .14, z], [x + 1, soil - .14, z], [x + 1, soil - .14, z + side * 1.4], [x, soil - .14, z + side * 1.4]]);
    if (chance(i, j, side) > .72) kit.quad("#8fa29a", [[x, soil - .13, z + .5], [x + .8, soil - .13, z + .5], [x + .7, soil - .13, z + .54], [x + .1, soil - .13, z + .54]]);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 24; i++) {
    const x = (i + .5 + .7 * (chance(i, side, 8) - .5) + side * .25) * 34 / 24 - long;
    willow(kit, x, side, 40 + i * 2 + side);
    if (i % 2) willow(kit, x + .5, side, 140 + i * 2 + side, 1.7);
    crown(kit, [x, 3.95 + .5 * chance(i, 9), tunnelLane(x) + side * .75], 1.05 + .3 * chance(i, 10), i + 3);
    crown(kit, [x + .3, 4.3 + .4 * chance(i, 14), tunnelLane(x) + side * 2.3], 1.25, i + 5);
    crown(kit, [x + .6, 2.9 + .5 * chance(i, 11), side * (3.7 + .7 * chance(i, 12))], 1.3, i + 7);
    crown(kit, [x - .3, 1.3, side * (5.1 + .6 * chance(i, 13))], 1.6, i + 11);
  }
  for (let i = 0; i < 230; i++) {
    const side = i % 2 ? 1 : -1, x = (chance(i, 21) - .5) * 2 * long, off = .62 + 2.1 * chance(i, 22) ** 1.4;
    const top = 3.5 - .45 * Math.max(0, off - 1.2), over = i % 7 === 0;
    const length = over ? .7 + .35 * chance(i, 23) : Math.min(top - soil - .1, 1 + 1.9 * chance(i, 23));
    strand(kit, [x, top, tunnelLane(x) + side * (over ? off * .3 : off)], length, i, over ? 0 : side * -.05 * chance(i, 24));
  }
  for (let i = 0; i < 260; i++) {
    const side = i % 2 ? 1 : -1, x = (chance(i, 31) - .5) * 2 * long, z = tunnelLane(x) + side * (.95 + 1.5 * chance(i, 32)), h = .3 + .6 * chance(i, 33);
    const lean = .18 * (chance(i, 34) - .5);
    kit.quad(["#5b6446", "#47533f", "#77775a"][i % 3], [[x + lean, soil + h, z + lean], [x + lean, soil + h, z + lean], [x + .02, soil - .15, z + .025], [x - .02, soil - .15, z - .025]]);
  }
  for (const end of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = (i - 4) * 1.25;
    crown(kit, [end * (long - .4 + .4 * chance(i, end)), 1 + 1.2 * (i % 3), z], 1.45, i + 20);
  }
}
