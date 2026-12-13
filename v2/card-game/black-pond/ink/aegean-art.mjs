const sun = "#ffdfa2";
const tau = Math.PI * 2;
const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export function atelier({ triangle, stroke }, random) {
  let index = 0;
  const roll = () => random(index++);
  function quad(a, b, c, d, k, tag = 0) {
    triangle(a, b, c, k, tag);
    triangle(a, c, d, k, tag);
  }
  function block(x, y, z, w, h, depth, k, top = k, side = k, tag = 0) {
    const l = x - w / 2,
      r = l + w,
      f = z + depth / 2,
      b = f - depth,
      t = y + h;
    const a = [l, t, f],
      c = [r, t, f],
      d = [l, t, b],
      e = [r, t, b];
    quad([l, y, f], [r, y, f], c, a, k, tag);
    quad([l, y, b], [l, y, f], a, d, side, tag);
    quad([r, y, f], [r, y, b], e, c, side, tag);
    quad([r, y, b], [l, y, b], d, e, k, tag);
    quad(a, c, e, d, top, tag);
    quad([l, y, b], [r, y, b], [r, y, f], [l, y, f], side, tag);
  }
  function turn(x, y, z, profile, paint, n = 16) {
    let prev;
    for (const [height, radius, k] of profile) {
      const ring = steps(n, (a) => [
        x + Math.sin(tau * a) * radius,
        y + height,
        z + Math.cos(tau * a) * radius,
      ]);
      if (prev)
        for (let i = 0; i < n; i++)
          quad(prev[i], prev[i + 1], ring[i + 1], ring[i], k || paint[i % paint.length]);
      prev = ring;
    }
    return prev;
  }
  function column(x, y, z, h, r) {
    const marble = [
      "#ffdfa2",
      "#f3c08c",
      "#e7ae7d",
      "#ffc98d",
      "#f7d9ac",
      "#fff0c3",
      "#efd4b0",
      "#ffe1ac",
      "#f2d4aa",
      "#ddac8a",
      "#c2977d",
      "#936e67",
      "#9d7570",
      "#c4987d",
      "#aa7766",
      "#eeb88c",
    ];
    const s = r * 0.26;
    block(x, y, z, r * 2.89, s, r * 2.89, "#be7860", "#ffddad", "#755467");
    turn(
      x,
      y,
      z,
      [
        [s, r * 1.34],
        [s * 1.35, r * 1.34, "#825761"],
        [2 * s, r * 1.03, "#ecbf86"],
        [h - 3 * s, r * 0.82],
        [h - 2.9 * s, r * 0.94, "#704650"],
        [h - 2.5 * s, r, "#c99454"],
        [h - 1.26 * s, r * 1.34],
        [h - s, r * 1.36, "#643646"],
      ],
      marble,
    );
    block(x, y + h - s, z, r * 2.9, s, r * 2.9, "#ffc68e", "#fff3cf", "#925f59");
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.266;
      stroke(
        steps(4, (t) => [
          x + Math.sin(a) * r * (1.03 - t * 0.21),
          y + s * 2 + t * (h - s * 5),
          z + Math.cos(a) * r * (1.034 - t * 0.21),
        ]),
        i < 0 ? "#a46954" : "#fff1b9",
        i === -5 ? 1.75 : 0.89,
      );
    }
  }
  function frieze(x, y, z, w, scale = 1) {
    const s = scale;
    block(x, y, z, w, 0.36 * s, 0.64 * s, "#562f44", "#f4bc80", "#442940");
    block(x, y + 0.09 * s, z, w, 0.185 * s, 0.68 * s, "#23616b");
    for (const a of [0, 0.325]) block(x, y + a * s, z, w + 0.1 * s, 0.05 * s, 0.79 * s, "#f8bb79");
    const n = Math.ceil(w / (0.285 * s)),
      k = w / n;
    for (let i = 0; i < n; i++) {
      const l = x - w / 2 + i * k;
      stroke(
        [
          [0.5, 0.16],
          [0.72, 0.16],
          [0.72, 0.23],
          [0.2, 0.23],
          [0.2, 0.12],
          [1, 0.12],
          [1, 0.24],
        ].map(([a, b]) => [l + a * k, y + b * s, z + 0.342 * s]),
        sun,
        1.7 * s,
      );
    }
  }
  function temple(x, y, z, w, h, n) {
    const r = (w / n) * 0.155;
    for (let i = 0; i < 3; i++)
      block(
        x,
        y + i * r * 0.37,
        z,
        w + ((0.7 - i * 0.2) * w) / n,
        r * 0.38,
        2.1 - i * 0.31,
        "#c79175",
        "#f9d49e",
        "#805c6c",
      );
    y += 1.1 * r;
    block(x, y, z - 1, w, h, 0.3, "#754757");
    for (let i = 0; i < n; i++) column(x + w * ((i + 0.5) / n - 0.5), y, z, h, r);
    frieze(x, y + h, z, w + 0.08, h / 3);
    const t = y + h * 1.12,
      b = z + 0.12 * h;
    const roof = [
      [x - w * 0.55, t, b],
      [x, t + w * 0.143, b],
      [x + w * 0.55, t, b],
    ];
    triangle(...roof, "#aa4d42");
    triangle(
      [x - w * 0.45, t + 0.06, b + 0.01],
      [x, t + w * 0.12, b + 0.01],
      [x + w * 0.45, t + 0.06, b + 0.01],
      "#713443",
    );
    stroke(roof, sun, 3.2);
    for (let i = -4; i <= 4; i++) {
      const a = x + i * w * 0.071;
      stroke(
        [
          [a - 0.09, t + 0.09, b + 0.02],
          [a, t + w * (0.106 - 0.016 * Math.abs(i)), b + 0.02],
          [a + 0.09, t + 0.09, b + 0.02],
        ],
        "#efac5b",
        2.75,
      );
    }
  }
  function stone(x, y, z, w, h, d, colors, tag = 0) {
    const n = 9;
    const ring = steps(n - 1, (t) => [
      x + w * Math.cos(tau * t) * (0.68 + 0.25 * roll()),
      y + h * (0.25 + 0.38 * roll()),
      z + d * Math.sin(tau * t),
    ]);
    ring[n - 1] = ring[0];
    const top = [x + w * (roll() - 0.5) * 0.68, y + h, z];
    const upper = ring.map(([a, , b]) => [
      x + (a - x) * 0.73,
      y + h * (0.79 + roll() * 0.13),
      z + (b - z) * 0.7,
    ]);
    upper[n - 1] = upper[0];
    for (let i = 0; i < n - 1; i++) {
      quad(ring[i], ring[i + 1], upper[i + 1], upper[i], colors[i % colors.length], tag);
      triangle(top, upper[i], upper[i + 1], colors[2], tag);
      triangle([x, y, z], ring[i + 1], ring[i], tag === 2 ? "#527043" : colors.at(-1), tag);
    }
  }
  function cypress(x, y, z, h) {
    const r = h * (0.057 + 0.037 * roll());
    block(x, y, z, 0.105, h * 0.28, 0.09, "#4a3643");
    turn(
      x,
      y,
      z,
      [
        [0.12 * h, 0.025],
        [0.27 * h, r * 0.84],
        [0.5 * h, r],
        [0.72 * h, r * 0.67],
        [h, 0.018],
      ],
      ["#325554", "#39675a", "#5f7750", "#647744", "#a3a550", "#374954", "#2e394a", "#25444b", "#2a4c50"],
      9,
    );
    for (let i = 0; i < 32; i++) {
      const s = roll() * 1.7 - 0.85,
        t = 0.18 + roll() * 0.69;
      const p = x + s * r * Math.min(0.85, 2 * (0.91 - t)),
        a = y + h * t;
      stroke(
        [
          [p, a, z + r * 0.84],
          [p + r * 0.13, a + 0.046 * h, z + r],
          [p + 0.015, a + h * 0.067, z + r],
        ],
        s > 0.1 ? "#8c974f" : "#212f45",
        1 + roll() * 1.4,
      );
    }
  }
  function tree(x, y, z, s = 1) {
    const palette = ["#738748", "#536540", "#88a24e", "#496550", "#9da453", "#233e43"];
    for (let i = 0; i < 8; i++) {
      const b = x + (i - 3.5) * 0.44 * s,
        t = y + s * (1.85 + roll() * 0.86);
      const a = [x - 0.2 * s, y, z],
        c = [x + 0.22 * s, y, z],
        tip = [b, t + 0.22, z - 0.08];
      const m = [x - 0.27 * s, y + 1.35 * s, z + 0.24],
        o = [x + 0.12 * s, y + 1.24 * s, z + 0.16];
      quad(a, c, o, m, "#603c3b");
      triangle(m, [o[0] - 0.19 * s, o[1], o[2]], tip, "#4a3742");
      stroke([a, m, tip], "#c28255", 2.3);
      for (let j = 0; j < 5; j++) {
        const p = b + s * (roll() - 0.5),
          q = t + s * (roll() - 0.5) * 0.62,
          r = z + s * (roll() - 0.5);
        stone(p, q, r, s * 0.67, s * 0.61, s * 0.42, palette, 2);
        for (let k = 0; k < 17; k++) {
          const u = p + s * (roll() - 0.5) * 1.16,
            v = q + roll() * s * 0.47,
            l = s * (0.045 + roll() * 0.135);
          triangle(
            [u - l, v, r + 0.3],
            [u, v + l * 0.48, r + 0.3],
            [u + l * 0.52, v + l, r + 0.34],
            k % 3 ? palette[k % 6] : "#d0bd5a",
            2,
          );
        }
      }
    }
  }
  return { roll, block, quad, turn, tree, cypress, stone, column, temple, frieze, stroke, triangle };
}
