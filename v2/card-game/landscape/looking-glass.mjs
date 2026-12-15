import { glassWater, shadow } from "../shore-materials.mjs";
import { atticFrame } from "../black-pond/ink/looking-glass.mjs";

const brass = "#be8551", glint = "#ffda8e", walnut = "#50343c";
const mint = "#95fff4", silver = "#75bfbf", tarnish = "#2b4a56";
const { sin, cos, PI } = Math;

export function atticWater({ quad }, { offset }) {
  const { origin, scale } = atticFrame;
  const [x, y, z] = [4.04, 1.97, .165].map((v, i) => origin[i] + offset[i] + scale * v);
  const surface = a => [x + .877 * scale * sin(a), y + 1.826 * scale * cos(a), z];
  const uv = a => [sin(a), cos(a)];
  for (let i = 0; i < 80; i++) {
    const a = i * PI / 40, b = (i + 1) * PI / 40, mid = [x, y, z];
    quad(glassWater, [surface(a), surface(b), mid, mid], [uv(a), uv(b), [0, 0], [0, 0]]);
  }
}

export function lookingGlass(kit, { x, y, z, night, open = false }) {
  const at = (u, v, d) => [x + u, y + v, z - d];
  const glow = night ? 1.94 : 1;
  const oval = (a, r, d) => {
    const drop = open ? .94 * Math.max(0, -Math.cos(a)) ** 2 : 0;
    return at((1.29 + r) * sin(a), 1.84 + (1.56 + r + drop) * cos(a), d);
  };
  const count = 80;
  for (let i = 0; i < count; i++) {
    const a = i * 2 * PI / count, b = (i + 1) * 2 * PI / count;
    const tint = (t, r) => {
      const u = r * sin(t), v = r * cos(t);
      const streak = Math.max(0, cos(8 * u - 5 * v + .6)) ** 12;
      const sheen = .08 + .52 * r ** 7 + .11 * streak * r + .14 * (1 - v) ** 2;
      return [sheen * .53, sheen, .15 + sheen * .95];
    };
    const lens = (t, r) => {
      if (open) return oval(t, (r - 1) * Math.min(1.28, Math.max(0, 4 * (cos(t) + .38))), 1.68 + .11 * r * r);
      return at(1.3 * r * sin(t), 1.84 + 1.57 * r * cos(t), 1.68 + .11 * r * r);
    };
    for (let j = open ? 12 : 0; j < 14; j++) {
      if (open && cos(a) < -.38) continue;
      const r = j / 14, s = (j + 1) / 14;
      const points = [[a, r], [b, r], [b, s], [a, s]];
      kit.quad("#cbefff", points.map(([t, k]) => lens(t, k)), undefined, night ? 1.46 : 1, undefined,
        points.map(([t, k]) => tint(t, k)));
    }
    let prior = oval(a, 0, 1.82), next = oval(b, 0, 1.82);
    for (const [r, d, color, light] of [
      [.022, 1.64, mint, glow], [.05, 1.62, tarnish], [.074, 1.59, glint],
      [.096, 1.67, brass], [.17, 1.63, walnut], [.19, 1.55, brass],
      [.22, 1.53, glint], [.26, 1.56, brass], [.32, 1.72, shadow], [.32, 1.98, walnut],
    ]) {
      const p = oval(a, r, d), q = oval(b, r, d);
      kit.quad(color, [prior, next, q, p], undefined, light ?? .87 + .25 * cos(a + 1.26));
      prior = p;
      next = q;
    }
    if (i % 2 === 0) {
      kit.quad(glint, [oval(a, .135, 1.6), oval(a + .048, .165, 1.6),
        oval(a + .093, .135, 1.6), oval(a + .048, .105, 1.6)], undefined, .85 + .17 * sin(a * 4));
    }
  }

  for (const side of [-1, 1]) {
    const foot = (color, v, h, r, top) =>
      kit.cylinder(color, at(side * 1.65, v, 1.73), h, r, top, undefined, 1, 12);
    foot(shadow, -.08, .21, .48, .48);
    foot(brass, .13, .07, .46, .41);
    foot(walnut, .2, .36, .37, .21);
    foot(brass, .56, .12, .25, .18);
    foot(walnut, .68, 1.63, .14, .082);
    for (const v of [.74, 1.46, 2.12, 2.29]) foot(brass, v, .08, .16, .16);
    foot(silver, 2.37, .29, .15, 0);
  }

  function curl(color, side, d, width, [a, b, c, e], end = 0) {
    const point = t => a.map((v, j) => (j ? 1 : side) * (
      (1 - t) ** 3 * v + 3 * t * (1 - t) ** 2 * b[j] + 3 * t * t * (1 - t) * c[j] + t ** 3 * e[j]));
    function edge(t) {
      const [u, v] = point(t), [p, q] = point(t + .002);
      const w = width * (1 - t) + end * t;
      const k = w / Math.hypot(q - v, p - u);
      return [at(u + k * (q - v), v - k * (p - u), d),
        at(u, v, d - .63 * w), at(u - k * (q - v), v + k * (p - u), d)];
    }
    let prev = edge(0);
    for (let i = 1; i <= 14; i++) {
      const ring = edge(i / 14);
      for (let j = 0; j < 2; j++) {
        kit.quad(color, [prev[j], ring[j], ring[j + 1], prev[j + 1]], undefined,
          j ? .71 : 1.13);
      }
      prev = ring;
    }
  }
  const jewel = (color, u, v, d, w, h, light = 1) => {
    const edge = [at(u, v + h, d), at(u + w, v, d), at(u, v - h, d), at(u - w, v, d)];
    const center = at(u, v, d - w * .5);
    for (let i = 0; i < 4; i++)
      kit.quad(color, [center, center, edge[i], edge[(i + 1) % 4]], undefined, light * [.97, .68, .8, 1.21][i]);
  };
  for (const s of [-1, 1]) {
    curl(walnut, s, 1.45, .18, [[1.34, .56], [1.78, 2.31], [2.42, 2.11], [2.4, 3.24]]);
    curl(brass, s, 1.33, .034, [[1.38, .66], [1.78, 2.31], [2.42, 2.11], [2.4, 3.24]]);
    curl(brass, s, 1.42, .08, [[1.69, 1.59], [2.06, 2.54], [1.79, 3.4], [1.11, 3.21]]);
    curl(walnut, s, 1.49, .083, [[1.57, 1.19], [1.74, 2.26], [2.9, 1.81], [2.95, 2.84]]);
    curl(brass, s, 1.43, .086, [[.06, 3.54], [.76, 4.03], [.94, 3.52], [1.58, 3.76]]);
    curl(brass, s, 1.4, .057, [[.07, 3.6], [.35, 3.68], [.48, 3.97], [.35, 4.12]]);
    curl(walnut, s, 1.39, .19, [[1.56, 1.27], [1.91, .04], [2.21, .65], [3.15, .01]]);
    curl(brass, s, 1.26, .044, [[1.54, 1.18], [1.91, .04], [2.21, .65], [3.15, .01]]);
    curl(walnut, s, 1.32, .13, [[1.83, .55], [1.5, .34], [1.13, .43], [.52, .02]]);
    curl(shadow, s, 1.28, .09, [[1.74, .66], [1.78, .27], [2.22, .16], [2.35, .01]]);
    for (const [u, v, length] of [[2.79, 2.45, .87], [2.31, 2.72, .32], [1.85, 2.85, .74]]) {
      const end = v - length + s * .087;
      kit.beam(brass, at(s * u, v, 1.47), at(s * u, end, 1.47), .014);
      jewel(brass, u * s, end, 1.46, .081, .185);
      jewel(mint, u * s, end, 1.4, .047, .129, glow);
    }
    for (let i = 0; i < 4; i++) {
      const u = s * (2.17 + i * .23), h = .24 + .29 * (1 + sin(i * 2 + s)) / 2;
      kit.cylinder(brass, at(u, -.01, 1.06), .074, .11, .084, undefined, 1, 8);
      kit.cylinder("#eabf98", at(u, .064, 1.06), h, .07, .063, undefined, 1, 8);
      jewel("#ff893e", u, h + .15, 1.06, .05, .11, glow);
      jewel("#fff4a1", u, h + .129, 1.03, .028, .072, glow);
    }
    const veil = "#285965";
    if (!open) curl(veil, s, 1.676, .114, [[0, 2.81], [.72, 2.85], [.37, 1.68], [1.08, 1.04 + s * .28]]);
    if (!open) curl("#346574", s, 1.672, .078, [[.13, 2.58], [.24, 1.72], [.99, 2.05], [.77, .77 - s * .18]]);
    if (!open) curl(veil, s, 1.657, .025, [[.1, 2.27], [.28, 2.36], [.48, 2.13], [1.08, 1.48]]);
    if (!open) curl("#347380", s, 1.658, .015, [[0, 2.86], [.96, 2.67], [.42, 2.18], [.98, 1.81]]);
    curl("#3c7b85", s, 1.656, .04, [[.08, 2.65], [.17, 2.62], [.18, 2.69], [.31, 2.71]]);
    jewel("#a1eddb", s * .146, 2.65, 1.61, .026, .052, glow);
    curl("#518993", s, 1.663, .011, [[.147, 2.64], [.11, 2.48], [.19, 2.4], [.1, 2.26 - .055 * s]]);
  }
  jewel(brass, 0, 3.72, 1.35, .215, .44);
  jewel(tarnish, 0, 3.72, 1.21, .172, .347);
  jewel(mint, 0, 3.72, 1.09, .088, .25, glow);
  for (let i = 0; i < 43; i++) {
    const r = .48 + .46 * sin(i * 45) ** 2, a = i * 2.4, w = .008 + .016 * cos(i) ** 6;
    if (open && r < .87 && cos(a) < .56) continue;
    jewel(silver, 1.23 * r * sin(a), 1.84 + 1.55 * r * cos(a), 1.59, w, w * 2, glow);
  }
}
