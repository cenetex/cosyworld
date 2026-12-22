const tau = 2 * Math.PI;
const ring = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i % n));
const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(
  parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t,
).toString(16).padStart(2, "0")).join("");
const near = ["#1b332f", "#28452f", "#385732", "#566c34"];
const middle = ["#1b333d", "#234047", "#2d5049", "#3c614e"];
const far = ["#283f5a", "#304c64", "#39596c", "#476a75"];

export function gladeWood({ triangle, quad, stroke }, noise) {
  let n = 0;
  const next = () => noise(n++);
  function mass([x, y, z], rx, ry, tones, kind = 2, sides = 6, fringe = true) {
    const spin = next() * tau;
    const [low, hip, high] = [[-.42, .7], [0, 1], [.4, .68]].map(([up, out], j) => {
      const points = Array.from({ length: sides }, (_, i) => {
        const a = spin + (i + j * .5) * tau / sides, d = rx * out * (.82 + .36 * next());
        return [x + Math.cos(a) * d, y + ry * (up + .22 * (next() - .5)), z + Math.sin(a) * d * .7];
      });
      return ring(sides, (i) => points[i]);
    });
    for (let i = 0; i < sides; i++) {
      triangle([x, y - ry * .55, z], low[i + 1], low[i], tones[0], kind);
      quad(low[i], low[i + 1], hip[i + 1], hip[i], tones[1], kind);
      quad(hip[i], hip[i + 1], high[i + 1], high[i], tones[2], kind);
      triangle(high[i], high[i + 1], [x, y + ry * .72, z], tones[3], kind);
      if (fringe) {
        const [a, b, c] = hip[i];
        triangle(hip[i], hip[i + 1], [a + (a - x) * .28, b - ry * .3, c + (c - z) * .28], tones[1 + i % 2], kind);
      }
    }
  }
  function trunk([x, y, z], profile, paint, sides = 6) {
    const lean = (next() - .5) * .3;
    const rings = profile.map(([h, r], j) => ring(sides, (i) => [
      x + Math.sin(i * tau / sides) * r + lean * Math.sin(j * 1.3),
      y + h,
      z + Math.cos(i * tau / sides) * r,
    ]));
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < sides; i++)
        quad(rings[j - 1][i], rings[j - 1][i + 1], rings[j][i + 1], rings[j][i], paint[(i + j) % paint.length], 1);
  }
  function bole(x, z) {
    const bark = ["#3a2c38", "#5a4034", "#7a5840", "#46343a"];
    trunk([x, .61, z], [[0, .37], [7, .14]], bark);
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3 + next(), dx = Math.cos(a), dz = Math.sin(a);
      const top = [x + dx * .26, 1.12, z + dz * .26], tip = [x + dx * (.75 + .25 * next()), .66, z + dz * .7];
      for (const s of [-.17, .17]) triangle(top, [x + dx * .34 - dz * s, .65, z + dz * .34 + dx * s], tip, bark[s < 0 ? 0 : 2], 1);
      stroke([top, tip], "#29213b", 1.3);
    }
    mass([x + (next() - .5) * .5, .82, z + .2], .66, .34 + .28 * next(), near);
  }
  function behind() {
    for (let i = 0; i < 11; i++) {
      const x = i * 1.7 - 8.5 + next() * .7, z = -7.6 - next() * .9;
      trunk([x, .45, z], [[0, .23], [4.4 + next(), .1]], ["#33333a", "#433d3a", "#2e3338"], 5);
      mass([x + .7, 1 + next() * .3, z + .2], 1.2, .8 + .45 * next(), near, 2, 6, false);
      if (i % 3 !== 1) mass([x + next() - .5, 3.7 + next() * 1.2, z], 1.3 + .3 * next(), .95, near);
      stroke([[x, 2.2, z + .15], [x + .6 - next() * 1.2, 3.4, z + .1]], "#35383c", 3);
    }
    for (let i = 0; i < 12; i++) {
      const x = i * 1.6 - 9 + next() * .6, z = -10 - next();
      trunk([x, .3, z], [[0, .17], [4.6 + next() * 1.2, .07]], ["#263c4e", "#2f4a59"], 4);
      mass([x + .4, 1.4 + next() * .7, z], 1.25, 1.4 + next() * .6, middle, 0, 6, false);
      if (i % 2) mass([x, 4.1 + next() * 1.1, z], 1.6, 1.15, middle, 0, 6, false);
    }
    for (let i = 0; i < 12; i++)
      mass([i * 1.85 - 10.5 + next(), 1.8 + next() * 1.8, -12.6 - next()], 1.6, 1.8 + next() * 1.4, far, 0, 6, false);
  }
  function thicket(x, y, z) {
    const tones = ["#28462f", "#416236", "#62803a", "#8c9c45"];
    for (const [u, v, w, r] of [[-.86, .3, .1, .46], [-.45, .42, -.25, .52], [.05, .34, .2, .5], [.55, .44, -.2, .55],
      [.93, .28, .15, .42], [-.6, .22, .4, .38], [.5, .2, .42, .4]]) {
      mass([x + u, y + v, z + w], r, r * .85, tones);
      for (let i = 0; i < 9; i++) {
        const a = next() * tau, p = [x + u + Math.cos(a) * r * .85, y + v + (next() - .35) * r * .8, z + w + Math.abs(Math.sin(a)) * r * .7];
        triangle([p[0] - .07, p[1], p[2]], [p[0] + .02, p[1] + .08, p[2] + .03], [p[0] + .09, p[1] - .02, p[2]], tones[2 + i % 2], 2);
      }
    }
  }
  function ground(worn) {
    const corner = (i, j) => [
      -5.4 + i * .6 + (noise(i * 31 + j + 900) - .5) * .34,
      .6508,
      -5.6 + j * .6 + (noise(i * 37 + j + 1900) - .5) * .34,
    ];
    const patch = (a, b, c, k) => {
      const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      const green = .5 + .3 * Math.sin(x * 1.6 + 2 * Math.sin(z * .8)) + .2 * Math.sin(z * 2.2 - x * .9);
      const tone = mix(mix("#4a5f36", "#77823d", green), "#90704a", Math.max(0, Math.min(1, worn(x, z) + .2 * Math.sin(x * 3 + z * 2))));
      triangle(a, b, c, mix(tone, noise(k + 2900) > .5 ? "#000000" : "#ffffff", noise(k + 3900) * .025), 17);
    };
    for (let i = 0; i < 18; i++)
      for (let j = 0; j < 17; j++) {
        const a = corner(i, j), b = corner(i + 1, j), c = corner(i + 1, j + 1), d = corner(i, j + 1);
        patch(a, b, c, i * 41 + j);
        patch(a, c, d, i * 41 + j + 997);
      }
    quad([-12, .6, -5.4], [12, .6, -5.4], [12, .6, -13], [-12, .6, -13], "#35493a", 17);
  }
  return { behind, bole, ground, thicket };
}
