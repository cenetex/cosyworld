import { worldOrigin } from "../realm-routes.mjs";
import { theban } from "../shore-materials.mjs";

const home = [-46, 0, -116], summit = 22;
const streets = /^greek-(road-theban-stair|heracles-altar|fates-terrace)$/;

export function seesLastStone(site) {
  return site.region.id === "theban-coast" || streets.test(site.id);
}

const profile = [[0, -.88, .9], [.08, -1, .99], [.36, -1.02, 1.02], [.66, -.97, 1], [.93, -.98, .95], [1, -.86, .84]];

function boulder(quad, place, { width, height, depth, turn, tones, pocks = 0 }) {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const at = (a, b, c) => place(a * cos - b * sin, a * sin + b * cos, c);
  const edge = (i, side) => profile[i][side < 0 ? 1 : 2] * width / 2;
  const lift = i => profile[i][0] * height;
  const columns = 4;
  for (let i = 1; i < profile.length; i++) {
    for (let k = 0; k < columns; k++) {
      const x = (row, s) => edge(row, -1) + (edge(row, 1) - edge(row, -1)) * s / columns;
      const swell = (row, s) => depth / 2 + (row % 5 && s % columns ? .5 + .16 * Math.sin(row * 5 + s * 3) : 0);
      const shade = tones.face * (1 + .05 * Math.sin(i * 7 + k * 4 + pocks));
      quad(tones.stone, [at(x(i, k), lift(i), swell(i, k)), at(x(i, k + 1), lift(i), swell(i, k + 1)),
        at(x(i - 1, k + 1), lift(i - 1), swell(i - 1, k + 1)), at(x(i - 1, k), lift(i - 1), swell(i - 1, k))], undefined, shade);
    }
    for (const side of [-1, 1])
      quad(tones.stone, [at(edge(i, side), lift(i), depth / 2), at(edge(i, side), lift(i), -depth / 2),
        at(edge(i - 1, side), lift(i - 1), -depth / 2), at(edge(i - 1, side), lift(i - 1), depth / 2)], undefined, side < 0 ? tones.lit : tones.dark);
  }
  for (const [i, tone] of [[0, tones.dark], [profile.length - 1, tones.top]])
    quad(tones.stone, [at(edge(i, -1), lift(i), -depth / 2), at(edge(i, 1), lift(i), -depth / 2),
      at(edge(i, 1), lift(i), depth / 2), at(edge(i, -1), lift(i), depth / 2)], undefined, tone);
  return at;
}

function crag(quad, place, tones) {
  const rows = [[summit, 11, 6], [summit - 3.4, 13.5, 8], [10.5, 19, 11], [4, 26, 15], [-6, 34, 21]];
  const columns = 9;
  const point = (r, k) => {
    const [y, half, z] = rows[r], s = k / columns * 2 - 1;
    const jag = r ? 1.1 * Math.sin(k * 2.7 + r * 4.1) : 0;
    return place(s * half + (r ? .8 * Math.sin(k * 4 + r) : 0), y + jag - (r ? 0 : .5 * s * s), z * (1 - .55 * s * s) + jag);
  };
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < columns; k++)
    quad(tones.rock, [point(r - 1, k), point(r - 1, k + 1), point(r, k + 1), point(r, k)], undefined,
      (r === 1 ? 1.02 : .8) * (1 + .13 * Math.sin(k * 3 + r * 5)));
  for (let k = 0; k < columns; k++) {
    const back = place(0, summit, -7);
    quad(tones.rock, [back, back, point(0, k + 1), point(0, k)], undefined, 1.1);
  }
}

function carvedStair(quad, place, front, night) {
  const step = .6, rise = .52;
  let y = summit + .3;
  for (const [from, to] of [[7.4, -3.4], [-3.4, .8]]) {
    const way = Math.sign(to - from), count = Math.round(Math.abs(to - from) / step);
    for (let i = 0; i < count; i++) {
      const x = from + way * (i + .5) * step, l = x - .36, r = x + .36, top = y + rise;
      quad(theban.crag, [place(l, top + 1.5, front), place(r, top + 1.5, front), place(r, top, front), place(l, top, front)], undefined, night ? .2 : .32);
      quad(theban.lime, [place(l, top, front + .04), place(r, top, front + .04), place(r, top - .3, front + .04), place(l, top - .3, front + .04)], undefined, night ? .9 : 1.25);
      y = top;
    }
  }
}

function shrine({ quad, box, cylinder }, place, [x, y], night) {
  const at = (a, b, c) => place(x + a, y + b, c + 3.1);
  box(theban.lime, at(0, .9, 0), [2.6, 2.8, 2.2], undefined, night ? 1 : 1.3);
  for (const s of [-1, 1])
    quad(night ? "#6d3a48" : "#c0583c", [at(0, 3.5, 1.4), at(0, 3.5, -1.4), at(s * 1.7, 2.2, -1.4), at(s * 1.7, 2.2, 1.4)], undefined, s < 0 ? 1.1 : .8);
  quad(theban.lime, [at(0, 3.4, 1.15), at(0, 3.4, 1.15), at(1.4, 2.3, 1.15), at(-1.4, 2.3, 1.15)], undefined, 1);
  box(night ? "#ff9d3c" : "#41314a", at(0, 1.05, 1.14), [.8, 1.5, .1], undefined, night ? 1.6 : 1);
  cylinder(night ? "#26304a" : "#3c5a4e", at(2.7, -1.6, .4), 4.9, .62, .04, undefined, 1, 6);
}

export function lastStone(kit, fixed, night) {
  const { quad, box } = kit;
  const place = (a, b, c) => [home[0] + a - fixed[0], home[1] + b - fixed[1], home[2] + c - fixed[2]];
  const stone = night ? "#8d7690" : "#ffc386";
  const tones = { stone: { ...theban.crag, color: stone }, rock: { ...theban.crag, color: night ? "#4a4363" : "#9a7f80" }, face: 1.02, lit: 1.3, dark: .46, top: 1.35 };
  const seat = (x, y, z) => (a, b, c) => place(x + a, y + b, z + c);
  crag(quad, place, tones);
  boulder(quad, seat(0, summit + 1.9, 0), { width: 17, height: 12, depth: 9, turn: -.3, tones });
  for (const [x, y, z, width, height, turn] of [[-5.4, summit - .5, 2.6, 2.5, 3.7, .12], [-2.9, summit - .4, 3.2, 1.8, 2.1, -.2],
    [15.5, 14.4, 3, 5.2, 6.5, .24], [22, 8, 6, 4.2, 5.2, -.3], [28, 2.4, 9, 3.2, 4, .16]])
    boulder(quad, seat(x, y, z), { width, height, depth: width * .7, turn, tones, pocks: x });
  carvedStair(quad, place, 5.6, night);
  shrine(kit, place, [3.3, summit + 13.3], night);
  box(night ? "#ff9d3c" : "#41314a", place(-1.4, summit + 9.8, 5.55), [.9, 1.5, .16], undefined, night ? 1.6 : 1);
}
