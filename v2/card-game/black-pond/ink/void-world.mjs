import { samples } from "../../landscape/relief.mjs";
import { voidNumber } from "../../world/elysium-frontier.mjs";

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

export function voidWorld(g, { id, seed }) {
  const { stroke } = g, { drum, glint, strip } = masonry(g);
  const number = voidNumber(id);
  const random = samples(seed, id)("basalt");
  const phase = random(1) * tau;
  drum(0, 0, 0, 4.65, .65, "#23213e", 56);
  const circle = (r) => along(96, (t) => ring(0, .653, 0, r, t * tau));
  for (const r of [1.85, 2.14, 3.8, 4.14, 4.21, 4.51])
    stroke(circle(r), r === 4.14 ? gold : bronze, r === 4.14 ? 2 : 1);
  for (let i = 0; i < 96; i++) {
    const tick = (r) => ring(0, .654, 0, r, i * tau / 96 + phase);
    stroke([tick(i % 4 ? 3.98 : 3.82), tick(4.12)], gold, i % 4 ? 1 : 2.5);
    if (i % 8 === 0) stroke([tick(.02), tick(4.58)], "#131126", 2);
    const point = (j) => ring(0, .652, 0, .7 + j * .54,
      tau * (i + .96 * random(i, j)) / 96);
    stroke(along(7, (_, j) => point(j)), i % 8 ? "#3b3756" : bronze, .72);
  }

  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 2.29, y = 2.45 + random(i, 2) * 3.4;
    const z = -10 - random(i, 3) * 9, r = .28 + .93 * random(i);
    const base = along(8, (t) => ring(x, y, z, r, tau * t));
    strip(base, along(8, (t) => ring(x, y - 1.9 * r, z, .13, tau * t)),
      [ink, "#282645", "#2f2c50"]);
    drum(x, y, z, r * .9, .13, slate, 8);
    drum(x, y + .13, z, r * .23, r, ink, 6);
    glint([x, y + .29 + r, z], .11);
    if ((i + number) % 3 === 0)
      stroke(along(40, (t) => [x * t, .67 + (y - .67) * t ** 2, -4.32 + (z + 4.32) * t]), gold, 1.45);
  }
}

