const brass = "#be8551", glint = "#ffda8e", walnut = "#50343c", shadow = "#281f31";
const mint = "#95fff4", silver = "#75bfbf", tarnish = "#2b4a56";
const { sin, cos, PI } = Math;

export function lookingGlass(kit, { x, y, z, night }) {
  const at = (u, v, d) => [x + u, y + v, z - d];
  const glow = night ? 1.94 : 1;
  const rim = (a, r, d) => at((1.29 + r) * sin(a), 1.84 + (1.56 + r) * cos(a), d);
  const count = 80;
  for (let i = 0; i < count; i++) {
    const a = i * 2 * PI / count, b = (i + 1) * 2 * PI / count;
    const tint = (t, r) => {
      const u = r * sin(t), v = r * cos(t);
      const streak = Math.max(0, cos(8 * u - 5 * v + .6)) ** 12;
      const sheen = .08 + .52 * r ** 7 + .11 * streak * r + .14 * (1 - v) ** 2;
      return [sheen * .53, sheen, .15 + sheen * .95];
    };
    const lens = (t, r) => at(1.3 * r * sin(t), 1.84 + 1.57 * r * cos(t), 1.68 + .11 * r * r);
    for (let j = 0; j < 14; j++) {
      const r = j / 14, s = (j + 1) / 14;
      const points = [[a, r], [b, r], [b, s], [a, s]];
      kit.quad("#cbefff", points.map(([t, k]) => lens(t, k)), undefined, night ? 1.46 : 1, 0,
        points.map(([t, k]) => tint(t, k)));
    }
    let prior = rim(a, 0, 1.82), next = rim(b, 0, 1.82);
    for (const [r, d, color, light] of [
      [.022, 1.64, mint, glow], [.05, 1.62, tarnish], [.074, 1.59, glint],
      [.096, 1.67, brass], [.17, 1.63, walnut], [.19, 1.55, brass],
      [.22, 1.53, glint], [.26, 1.56, brass], [.32, 1.72, shadow], [.32, 1.98, walnut],
    ]) {
      const p = rim(a, r, d), q = rim(b, r, d);
      kit.quad(color, [prior, next, q, p], undefined, light ?? .87 + .25 * cos(a + 1.26));
      prior = p;
      next = q;
    }
    if (i % 2 === 0) {
      kit.quad(glint, [rim(a, .135, 1.6), rim(a + .048, .165, 1.6),
        rim(a + .093, .135, 1.6), rim(a + .048, .105, 1.6)], undefined, .85 + .17 * sin(a * 4));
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
}
