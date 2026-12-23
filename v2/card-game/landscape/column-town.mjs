import { rgb } from "../shore-terrain.mjs";
import { chance } from "./giant-ruins.mjs";
import { hearth, hollow, humanDoor, humanWindow, jug, washing } from "./ruin-homes.mjs";

const tau = Math.PI * 2, sides = [-1, 1], floor = .65;
const salmon = ["#de9079", "#d3836f", "#e79f86", "#cb7a6d"], raw = "#f3bfa0", groove = "#9c5560", ink = "#352a3e";
const rope = "#d9b886", plum = "#763d60", teal = "#2f8587", lime = "#ffe9c6";
export const columnFloor = ["#dba88c", "#e4b697", "#d49c85", "#c99080", "#e9c1a0"];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lit = (color, light) => light === 1 ? color : rgb(color).map(v => Math.min(1, v * light));

function toolsOf({ quad, block, turn }) {
  const tag = light => light > 1.2 ? 4 : 0, tone = (m, light) => lit(m.color ?? m, light > 1.2 ? 1 : light);
  return {
    quad: (m, [a, b, c, d], _, light = 1) => quad(d, c, b, a, tone(m, light), tag(light)),
    box: (m, [x, y, z], [w, h, d], _, light = 1) => block(x, y - h / 2, z, w, h, d, tone(m, light), undefined, undefined, tag(light)),
    cylinder: (m, [x, y, z], h, low, high, _, light = 1, n = 9) => turn(x, y, z, [[0, low], [h, high], [h, 0]], [tone(m, light)], n),
    beam(m, a, b, r) {
      const ring = p => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([u, v]) => Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [p[0], p[1] + u, p[2] + v] : [p[0] + u, p[1], p[2] + v]);
      const [p, q] = [ring(a), ring(b)];
      for (let i = 0; i < 4; i++) quad(p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i], lit(m, .82 + .12 * (i % 3)));
    },
  };
}

function shaft({ quad, triangle, stroke }, { x, z, r, foot = floor, top, drums, seed, flutes = 14, bite, broken = 0 }) {
  const n = flutes * 2, near = z > -10;
  for (let d = 0; d < drums; d++) {
    const y0 = foot + (top - foot) * d / drums, y1 = foot + (top - foot) * (d + 1) / drums, last = broken && d === drums - 1;
    const cx = x + (chance(seed, d, 1) - .5) * .13 * r, cz = z + (chance(seed, d, 2) - .5) * .13 * r, color = salmon[Math.floor(4 * chance(seed, d))];
    const wide = r * (1.04 - .1 * d / drums) * (.98 + .04 * chance(seed, d, 3));
    const hurt = a => bite?.drum === d && a > bite.from && a < bite.to;
    const at = (i, y, k) => {
      const a = i / n * tau, turned = a > Math.PI ? a - tau : a, R = wide * k * (i % 2 ? .94 : 1) * (hurt(turned) ? .8 + .1 * chance(seed, i, y) : 1);
      return [cx + Math.sin(a) * R, y, cz + Math.cos(a) * R];
    };
    const lip = i => y1 - (last ? broken * (.5 + .5 * Math.sin(i / n * tau + seed)) + .3 * chance(seed, i % n) : 0);
    for (let i = 0; i < n; i++) {
      const paint = hurt((i + .5) / n * tau > Math.PI ? (i + .5) / n * tau - tau : (i + .5) / n * tau) ? raw : lit(color, i % 2 ? .84 : 1.06);
      quad(at(i, y0, .93), at(i + 1, y0, .93), at(i + 1, y0 + .07, 1), at(i, y0 + .07, 1), groove);
      quad(at(i, y0 + .07, 1), at(i + 1, y0 + .07, 1), at(i + 1, lip(i + 1) - .07, .99), at(i, lip(i) - .07, .99), paint);
      quad(at(i, lip(i) - .07, .99), at(i + 1, lip(i + 1) - .07, .99), at(i + 1, lip(i + 1), .93), at(i, lip(i), .93), raw);
      if (last) triangle([cx, y1 - broken * .55, cz], at(i, lip(i), .93), at(i + 1, lip(i + 1), .93), raw);
    }
    if (near) stroke(Array.from({ length: 15 }, (_, i) => at(i - 7 + (i < 7 ? n : 0), y0 + .03, .97)), "#5a3344", 3);
  }
}

function capital({ quad, triangle, turn }, { x, y, z, r, half, high, seed }) {
  turn(x, y, z, [[0, r * .97], [.09, r * 1.05, groove], [.16, r], [high * .6, half * .93]], salmon.slice(0, 3), 18);
  const chips = [0, 1, 2, 3].map(i => half * (.12 + .42 * chance(seed, i, 5)));
  const rim = [[-1, 1], [1, 1], [1, -1], [-1, -1]].flatMap(([a, c], i) => {
    const one = [x + a * half, z + c * (half - chips[i])], two = [x + a * (half - chips[i] * .8), z + c * half];
    return i % 2 ? [two, one] : [one, two];
  });
  const low = y + high * .6, top = y + high;
  rim.forEach(([a, c], i) => {
    const [e, g] = rim[(i + 1) % 8];
    quad([a, low, c], [e, low, g], [e, top, g], [a, top, c], i % 2 ? "#eba58c" : raw);
    triangle([x, top, z], [a, top, c], [e, top, g], "#f7cbae");
    triangle([x, low, z], [a, low, c], [e, low, g], groove);
  });
}

function house(art, { x, y, z, w, h, d, wall = lime, tile = teal, roof = "gable", door = -.2, seed, night }) {
  const { block, quad, triangle } = art, kit = toolsOf(art), front = z + d / 2, top = y + h, a = x - w / 2 - .18, b = x + w / 2 + .18;
  block(x, y, front - .02, w + .04, .22, .1, lit(tile, .8));
  if (roof === "gable") {
    for (const s of sides) triangle([a + .18, top, z + s * d / 2], [b - .18, top, z + s * d / 2], [x, top + w * .3, z + s * d / 2], wall);
    for (const [u, light] of [[a, 1.1], [b, .8]]) quad([u, top - .1, front + .22], [u, top - .1, z - d / 2 - .2], [x, top + w * .34, z - d / 2 - .2], [x, top + w * .34, front + .22], lit(tile, light));
  } else if (roof === "lean") {
    quad([a, top - .08, front + .5], [b, top - .08, front + .5], [b, top + .55, z - d / 2], [a, top + .55, z - d / 2], tile);
    quad([a, top - .2, front + .5], [b, top - .2, front + .5], [b, top - .08, front + .5], [a, top - .08, front + .5], lit(tile, .7));
  } else {
    block(x, top, z, w + .36, .16, d + .36, tile, lit(tile, 1.15));
    for (const u of [-.3, .34]) block(x + u * w, top + .16, z, .3 + .2 * chance(seed, u), .34, .36, hearth.clay);
  }
  const s = Math.min(1, h / 2.1);
  const way = { x: x + door * w, y, z: front, w: .78 * s, h: 1.5 * s, night, deep: true }, pane = { x: x + (door < 0 ? .28 : -.28) * w, y: y + h * .46, z: front, w: .52 * s, h: .56 * s, night, deep: true };
  hollow(kit, { x0: x - w / 2, x1: x + w / 2, y, z: front, h, depth: d, wall, night }, [way, pane]);
  humanDoor(kit, { ...way, open: .5, paint: seed % 2 ? hearth.madder : hearth.woad });
  humanWindow(kit, { ...pane, paint: tile });
}

function lantern({ block, stroke }, [x, y, z], s = 1, sway) {
  const kind = sway ? 10 : 4, hang = 3.8 + floor;
  if (sway) block(x, y + .2, z, .035, hang - y - .2, .02, "#4b3540", undefined, undefined, 10);
  else stroke([[x, y + .55 * s, z], [x, y + .2 * s, z]], ink, 2);
  block(x, y - .03, z, .26 * s, .05, .24 * s, ink, ink, ink, sway ? 10 : 0);
  block(x, y + .02, z, .19 * s, .24 * s, .18 * s, "#ffd48a", "#ffedb4", "#ffb95e", kind);
  block(x, y + .26 * s, z, .28 * s, .06, .26 * s, ink, ink, ink, sway ? 10 : 0);
}

function bridge(art, from, to, sag, lamps) {
  const { quad, stroke } = art, long = Math.hypot(to[0] - from[0], to[2] - from[2]), nx = -(to[2] - from[2]) / long * .36, nz = (to[0] - from[0]) / long * .36;
  const at = (t, side = 0, up = 0) => mix(from, to, t).map((v, i) => v + (i === 0 ? nx * side : i === 2 ? nz * side : up - sag * 4 * t * (1 - t)));
  const n = Math.round(long * 2.4);
  for (let i = 0; i < n; i++) if (chance(i, long) > .1) quad(at((i + .08) / n, 1), at((i + .82) / n, 1), at((i + .82) / n, -1), at((i + .08) / n, -1), i % 3 ? hearth.oakLit : "#c28a58");
  for (const side of sides) {
    for (const up of [0, .8]) stroke(Array.from({ length: 13 }, (_, i) => at(i / 12, side, up)), up ? rope : hearth.oakDark, up ? 2.6 : 3.4);
    for (let i = 1; i < 10; i++) stroke([at(i / 10, side), at(i / 10, side, .8)], rope, 1.3);
  }
  for (const t of lamps) lantern(art, at(t, 1, .35), 1.3);
}

function cord(art, points, r = .022) {
  const kit = toolsOf(art);
  for (let i = 1; i < points.length; i++) kit.beam(rope, points[i - 1], points[i], r);
}

function hoist(art, [x, y, z], reach, drop) {
  const { turn } = art;
  toolsOf(art).beam(hearth.oak, [x, y, z], [x + reach, y + .35, z], .07);
  cord(art, [[x + reach, y + .3, z], [x + reach, y - drop, z]], .035);
  turn(x + reach, y - drop - .5, z, [[0, .2], [.4, .34], [.4, 0, ink]], ["#b98a4e", "#a87840"], 9);
}

function tunic({ quad, stroke, triangle }, [x, y, z], s, cloth, hem) {
  const at = (u, v, lift = 0) => [x + u * s, y + (v * .8 + lift * .6) * s, z - (v * .6 - lift * .8) * s];
  const patch = (color, points, lift) => quad(...points.map(([u, v]) => at(u, v, lift)), color);
  for (const [i, light] of [.62, .95, .7].entries())
    patch(lit(cloth, light), [[-.36, -.1 + i * .07], [.36, -.1 + i * .07], [.35, -.04 + i * .07], [-.35, -.04 + i * .07]], .1 - i * .03);
  patch(cloth, [[-.34, .08], [.34, .08], [.3, .8], [-.3, .8]], 0);
  patch(hem, [[-.34, .12], [.34, .12], [.335, .22], [-.335, .22]], .02);
  for (const side of sides) {
    patch(lit(cloth, .9), [[side * .29, .5], [side * .62, .4], [side * .66, .62], [side * .24, .84]], .01);
    patch(hem, [[side * .56, .42], [side * .62, .4], [side * .66, .62], [side * .6, .65]], .02);
    stroke([at(side * .3, .1, .02), at(side * .29, .5, .02), at(side * .61, .4, .02), at(side * .66, .62, .02), at(side * .2, .84, .02)], ink, 3);
  }
  triangle(at(-.14, .83, .02), at(.14, .83, .02), at(0, .64, .02), lit(cloth, .4));
  stroke([at(-.15, .84, .03), at(0, .62, .03), at(.15, .84, .03)], hem, 3);
}

function basket(art, [x, y, z], pulley) {
  const { turn, stroke } = art, rim = Array.from({ length: 17 }, (_, i) => [x + .66 * Math.sin(i / 16 * tau), y + .32, z + .44 * Math.cos(i / 16 * tau)]);
  for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) {
    const side = (j, t) => mix([x + (rim[j][0] - x) * .74, y, z + (rim[j][2] - z) * .74], rim[j], t);
    art.quad(side(i, k / 4), side(i + 1, k / 4), side(i + 1, (k + 1) / 4), side(i, (k + 1) / 4), (i + k) % 2 ? "#c79352" : "#9a6a38");
  }
  stroke(rim, "#e3b670", 7);
  turn(x, y + .18, z, [[0, .5], [.02, 0]], ["#5b3a30"], 12);
  const knot = [x - .03, y + 1.75, z - .25];
  for (const i of [4, 7, 9, 12]) cord(art, [rim[i], knot], .018);
  cord(art, Array.from({ length: 9 }, (_, i) => mix(knot, pulley, i / 8).map((v, k) => k === 1 ? v - .3 * Math.sin(i / 8 * Math.PI) : v)));
  tunic(art, [x - .27, y + .28, z + .14], .6, lime, hearth.madder);
  tunic(art, [x + .3, y + .26, z + .18], .47, "#6b9fb4", lime);
}

function stool(art, [x, y, z]) {
  const kit = toolsOf(art);
  for (const a of [.4, 2.5, 4.6]) kit.beam(hearth.oakDark, [x + .25 * Math.sin(a), y, z + .2 * Math.cos(a)], [x + .14 * Math.sin(a), y + .46, z + .11 * Math.cos(a)], .035);
  art.turn(x, y + .44, z, [[0, .27], [.07, .29], [.07, 0]], [hearth.oakLit, hearth.oak], 12);
  art.turn(x, y + .51, z, [[0, .22], [.05, .24], [.09, .17], [.09, 0]], ["#8d4b47", "#a4564b"], 12);
  kit.beam(hearth.oak, [x + .52, y, z + .1], [x + .24, y + 1.25, z - .5], .025);
}

export function columnTown(art, night) {
  const { block, stone, light } = art, kit = toolsOf(art);
  const x = 3.9, z = -8.4, r = 2.15, top = 6;
  shaft(art, { x, z, r, top, drums: 4, seed: 3, flutes: 16, bite: { drum: 2, from: -.15, to: .75 } });
  capital(art, { x, y: top, z, r: r * .95, half: 3.05, high: .95, seed: 6 });
  for (let k = 0; k < 8; k++) {
    const a = .95 - .12 * k, y = 1 + .36 * k, u = x + Math.sin(a) * (r + .03), w = z + Math.cos(a) * (r + .03);
    block(u, y, w, .32, .17, .06, ink);
    block(u, y - .05, w + .02, .36, .05, .08, raw);
  }
  house(art, { x: x - .5, y: top + .95, z: z + 1.4, w: 3, h: 2.6, d: 1.9, wall: plum, tile: "#4e344e", roof: "gable", seed: 1, night });

  const pulley = [1.65, 5.35, -4.5], arm = t => mix([2.7, 4.75, -7], pulley, t);
  kit.beam(hearth.oakLit, arm(0), arm(1.04), .08);
  kit.beam(hearth.oakLit, [2.8, 3.8, -6.8], arm(.55), .055);
  art.turn(pulley[0], pulley[1] - .3, pulley[2], [[0, .1], [.05, .17], [.12, .17], [.17, .1]], [hearth.oakLit], 10);
  cord(art, [pulley, [2.2, 7.1, -5.6]]);
  basket(art, [2, floor, -2.7], pulley);
  stool(art, [3.1, floor, -2.5]);
  lantern(art, [2.72, floor + .04, -2.3], .8);
  const [lx, ly, lz] = arm(.5);
  lantern(art, [lx, 2.85, lz], 1.2, true);
  block(lx, 4.4, lz, .035, ly - 4.4, .02, "#4b3540");

  const posts = [
    { x: .2, z: -17, r: 1.1, top: 5, half: 1.65, wall: lime, tile: teal, roof: "gable", w: 2.1, h: 1.8 },
    { x: 3.1, z: -20, r: .9, top: 3.4, half: 1.35, wall: "#f6c9a6", tile: "#b0553e", roof: "flat", w: 1.8, h: 1.6, door: .2 },
    { x: 11.8, z: -14, r: 1.3, top: 3.9, half: 1.85, wall: lime, tile: "#b0553e", roof: "lean", w: 2.4, h: 1.9 },
    { x: 21.2, z: -17, r: 1.15, top: 5.6, half: 1.7, wall: "#f3d9c0", tile: teal, roof: "flat", w: 2.3, h: 1.9, door: .22 },
    { x: -10.6, z: -15.5, r: 1.45, top: 5.9, half: 2.2, wall: "#f8dcb4", tile: teal, roof: "lean", w: 2.7, h: 2 },
  ];
  for (const [i, p] of posts.entries()) {
    shaft(art, { ...p, foot: -6, drums: 6, seed: i + 11, flutes: 9 });
    capital(art, { ...p, y: p.top, high: .6, seed: i + 2 });
    house(art, { ...p, y: p.top + .6, z: p.z + .5, d: 1.9, seed: i, night });
  }
  const deck = ({ x, z, top, half }, side) => [x + side * half, top + .62, z + .5];
  const line = t => mix([1.5, 6.6, -16.4], [2.3, 5.5, -19.4], t).map((v, i) => i === 1 ? v - 1.2 * t * (1 - t) : v);
  cord(art, [0, .25, .5, .75, 1].map(line), .03);
  lantern(art, line(.5).map((v, i) => i === 1 ? v - .6 : v), 1.3);
  bridge(art, deck(posts[2], 1), deck(posts[3], -1), .7, [.25, .7]);
  washing(kit, [14.2, 5.3, -14], [18.6, 6.6, -15.8], .6, [hearth.linen, hearth.madder, "#8fb4bd", hearth.linen], night, 1.2);
  hoist(art, [-8.9, 6.7, -14.2], .55, 1.4);
  hoist(art, [10.2, 4.7, -13], -.9, 1.6);
  shaft(art, { x: -6.3, z: -4.9, r: 1.2, top: 2.5, drums: 2, seed: 8, broken: .5 });
  shaft(art, { x: 15.8, z: -26, r: 1.3, foot: -6, top: 4.4, drums: 5, seed: 9, flutes: 9, broken: 1.2 });
  shaft(art, { x: 5.2, z: -3.9, r: .55, top: 1.25, drums: 1, seed: 5, flutes: 8, broken: .2 });
  for (const [a, c, s] of [[-4.3, -4, .55], [-7.7, -3.6, .7]]) stone(a, floor - .1, c, s, s * .8, s * .7, salmon, 0, true);
  jug(kit, [-4.5, floor, -3.2], .6);
  for (const p of [[2.2, 2.95, -5.75, 1.1], [2.72, .85, -2.3, .8], [3.4, 7.6, -5.6, 1], [2.2, 5, -18.6, .9], [15.5, 4.4, -15, 1], [-9, 6.5, -14, .9]]) light(...p);
}
