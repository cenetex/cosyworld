import { samples } from "../landscape/relief.mjs";
import { atelier } from "./aegean-art.mjs";
import { radioDecor } from "./station-decor.mjs";

import { ink, ruby, teal, cream, courtyardWings, brickPier, glasshouse, lockers, booth, labRoof, lunchCounter, cabinet, workbench } from "./ruby-campus.mjs";

const oak = "#925039",
  walnut = "#56313a",
  maple = "#d89456",
  brass = "#e2a84c",
  twilight = "#29324e",
  paper = "#eee3bc";
const sides = [-1, 1],
  tau = Math.PI * 2;
const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
const circle = (x, y, z, r, stretch = 1) =>
  steps(24, (t) => [
    x + r * Math.sin(t * tau),
    y + r * stretch * Math.cos(t * tau),
    z,
  ]);

function workshop(g, id, seed, night) {
  const art = atelier(g, samples(seed, id)("interior"));
  const { block, stroke, quad, turn, roll, triangle } = art;
  function panel(x, y, z, w, h, k, tag = 0) {
    const l = x - w / 2,
      r = l + w;
    quad([l, y, z], [r, y, z], [r, y + h, z], [l, y + h, z], k, tag);
  }
  function frame(x, y, z, w, h, k = walnut, s = 0.075) {
    for (const d of sides) {
      block(x + (d * w) / 2, y, z, s, h, 0.09, k, maple, ink);
      block(x, y + ((d + 1) * h) / 2 - s / 2, z, w + s, s, 0.12, k, maple, ink);
    }
  }
  function pin(a, b, r, k, tag = 6) {
    const [x, y, z] = a,
      [p, q, t] = b,
      scale = r / Math.hypot(q - y, p - x),
      u = (q - y) * scale,
      v = (x - p) * scale;
    quad(
      [x - u, y - v, z],
      [x + u, y + v, z],
      [p + u, q + v, t],
      [p - u, q - v, t],
      k,
      tag,
    );
  }
  function dial(x, y, z, r) {
    const rim = circle(x, y, z, r);
    for (let i = 0; i < 24; i++)
      triangle([x, y, z], rim[i], rim[i + 1], paper, 6);
    stroke(rim, ink, 7);
    stroke(circle(x, y, z + 0.001, r * 0.93), brass, 2);
    for (let i = 0; i < 12; i++) {
      const tick = (rho) => [
        x + rho * r * Math.sin((tau * i) / 12),
        y + rho * r * Math.cos((tau * i) / 12),
        z + 0.01,
      ];
      pin(tick(0.84), tick(0.9), r * 0.018, oak);
    }
    pin(
      [x - r * 0.55, y + r * 0.42, z + 0.012],
      [x, y, z + 0.012],
      r * 0.041,
      ink,
    );
    pin(
      [x, y, z + 0.013],
      [x + r * 0.58, y + r * 0.63, z + 0.013],
      r * 0.031,
      ink,
    );
  }
  function badge(x, y, z, s) {
    const p = (a, b) => [x + a * s, y + b * s, z];
    const edge = [
      p(-0.48, 0.59),
      p(0.48, 0.59),
      p(0.48, -0.21),
      p(0, -0.63),
      p(-0.48, -0.21),
    ];
    for (let i = 0; i < 5; i++)
      triangle(p(0, 0), edge[i], edge[(i + 1) % 5], ruby);
    stroke([...edge, edge[0]], brass, 4);
    const glyph = [
      [-0.2, -0.26],
      [-0.2, 0.35],
      [0.1, 0.35],
      [0.21, 0.25],
      [0.21, 0.13],
      [0.09, 0.04],
      [-0.2, 0.04],
      [0.03, 0.04],
      [0.26, -0.26],
    ].map(([u, v]) => [x + u * s, y + v * s, z + 0.018]);
    for (let i = 1; i < glyph.length; i++)
      pin(glyph[i - 1], glyph[i], 0.025 * s, cream);
    for (let i = 0; i < 5; i++)
      pin(
        edge[i].map((n, j) => (j === 2 ? n + 0.01 : n)),
        edge[(i + 1) % 5].map((n, j) => (j === 2 ? n + 0.01 : n)),
        0.013 * s,
        brass,
      );
    block(x, y + 0.6 * s, z - 0.04, 1.18 * s, 0.046, 0.09, brass);
  }
  function planks(tiles = false, bright = false) {
    const colors = tiles
      ? bright
        ? ["#cf886a", "#c88063", "#e09c76"]
        : ["#6a837b", "#47676a"]
      : ["#8a4f40", "#915442", "#a06347", "#8f5942"];
    const h = tiles ? 0.72 : 0.38;
    const rows = Array.from({ length: Math.ceil(11.4 / h) }, (_, i) => i);
    for (let i = 1; i * h < 2.6 && id !== "ruby-high-courtyard"; i++) rows.push(-i);
    for (const i of rows) {
      const z = (id === "ruby-high-science-lab" ? 4.44 : 3.72) - i * h;
      stroke(
        [
          [-8, 0.652, z],
          [8, 0.652, z],
        ],
        ink,
        1.35,
      );
      const pitch = tiles ? 0.72 : 2.45;
      let j = 0;
      for (
        let x = -8 + (tiles && !bright ? 0 : (i & 1) * pitch * 0.5);
        x < 8;
        x += pitch
      ) {
        const tone = colors[(((i + j++) % colors.length) + colors.length) % colors.length];
        if (i < 0 && Math.abs(x + pitch / 2) > 4.6) continue;
        quad(
          [x, 0.65, z],
          [x + pitch, 0.65, z],
          [x + pitch, 0.65, z - h],
          [x, 0.65, z - h],
          tone,
        );
        stroke(
          [
            [x, 0.652, z],
            [x, 0.652, z - h],
          ],
          walnut,
          1.15,
        );
        if (!tiles)
          stroke(
            [
              [x, 0.652, z - 0.12],
              [x + (i < 0 ? 0.55 : roll() * 1.1), 0.652, z - 0.15],
              [x + 1.55, 0.652, z - 0.11],
            ],
            maple,
            1.24,
          );
      }
    }
  }
  function room(k, passage = false, exit = 0) {
    if (id === "ratiradio-staff-kitchen") {
      block(-8.1, .65, -3.3, 7.8, 6, .2, k);
      block(6.05, .65, -3.3, 11.9, 6, .2, k);
      block(-2.05, 3.32, -3.3, 4.3, 3.33, .2, k);
      frame(-2.05, 1.74, -3.35, 4.3, 1.58, maple, .12);
    } else block(0, 0.65, -3.3, 24, 6, 0.2, k);
    block(0, 0.65, -3.13, 24, 1.05, 0.14, walnut, maple);
    for (let x = -9; x <= 9; x += 0.56)
      block(x, 0.65, -3.04, 0.04, 1.06, 0.05, oak);
    for (const y of [0.67, 1.68, 4.78, 5.16])
      block(0, y, -3.03, 22, 0.11, 0.22, oak, maple, ink);
    for (const d of sides) {
      if (d === exit) {
        const x = d * 5.15;
        block(x, 0.65, -2.16, 0.3, 4.83, 2.26, k, walnut, k);
        block(x, 3.48, 0.34, 0.3, 2, 2.78, k);
        block(x, 0.65, -1.07, 0.46, 2.91, 0.21, walnut, maple, oak);
        block(x, 3.44, 0.31, 0.5, 0.21, 3.02, oak, maple, walnut);
        for (const y of [0.69, 0.92, 3.25, 3.37])
          block(x, y, -1.06, 0.5, 0.065, 0.25, brass, cream);
        continue;
      }
      if (passage) {
        const x = d * 5.15;
        for (const side of sides) {
          block(x, 0.65, side * 2.2, 0.29, 4.8, 2.2, k, walnut, k);
          block(x, 0.65, side * 1.1, 0.46, 3, 0.16, oak, maple, walnut);
          block(x, 0.65, side * 1.1, 0.52, 0.21, 0.22, brass);
        }
        block(x, 3.6, 0, 0.29, 1.85, 2.2, k);
        block(x, 3.5, 0, 0.46, 0.24, 2.47, oak, maple, walnut);
      } else block(d * 5.15, 0.65, 0.3, 0.29, 6, 7, k, walnut, k);
      for (let z = -3; z < 2; z += 1.6)
        if (!passage || Math.abs(z) > 1) block(d * 4.96, 0.65, z, 0.18, 5.1, 0.21, walnut, maple, oak);
    }
    if (id === "ruby-high-science-lab") return;
    block(0, 5.42, 0, 11, 0.16, 7, walnut);
    for (let z = -3; z < 2; z += 1.6)
      block(0, 5.05, z, 10, 0.37, 0.25, oak, walnut, ink);
  }
  function window(x, y, w, h, dark = night, z = -3) {
    panel(x, y, z, w, h, dark ? "#213452" : "#84cde0", 6);
    panel(x, y, z + 0.008, w, h * 0.59, dark ? "#384266" : "#ffecac", 6);
    for (let j = 0; j < 12; j++) {
      const a = x - w / 2 + (w * (j + 0.5)) / 12,
        t = h * (0.09 + 0.23 * roll());
      panel(a, y, z + 0.02, w / 12, t, dark ? twilight : "#709198");
      if (dark) panel(a, y + t * 0.64, z + 0.025, 0.043, 0.075, cream, 4);
      stroke(
        [
          [a, y + h * 0.97, z + 0.045],
          [a - 0.063, y + h * 0.76, z + 0.045],
        ],
        dark ? "#6482a7" : paper,
        1.48,
      );
    }
    frame(x, y, z + 0.065, w, h);
    for (let j = 1; j < 4; j++)
      block(x + w * (j / 4 - 0.5), y, z + 0.075, 0.046, h, 0.056, oak);
    block(x, y + h * 0.63, z + 0.08, w, 0.058, 0.065, oak);
    block(x, y - 0.068, z + 0.06, w + 0.22, 0.092, 0.32, oak, maple);
  }
  function table(x, z, w, h = 0.87, d = 0.82, k = maple) {
    block(x, 0.65 + h - 0.1, z, w, 0.1, d, oak, k, walnut);
    for (const a of sides)
      for (const b of sides)
        block(
          x + a * (w / 2 - 0.108),
          0.65,
          z + b * (d / 2 - 0.108),
          0.085,
          h - 0.1,
          0.085,
          walnut,
          oak,
          ink,
        );
    stroke(
      [
        [x - w / 2, 0.65 + h, z + d / 2],
        [x + w / 2, 0.65 + h, z + d / 2],
      ],
      cream,
      1.2,
    );
  }
  function shade(x, y, z, r, k = brass, hanging = true) {
    if (hanging) block(x, y, z, 0.022, 5.52 - y, 0.022, ink);
    turn(
      x,
      y,
      z,
      [
        [0, 0.12 * r],
        [r * 0.14, r, cream],
        [r * 0.55, r * 0.63],
        [r * 0.78, r * 0.56],
        [r * 0.85, 0.15 * r, walnut],
      ],
      [k],
      12,
    );
    panel(x, y - 0.072, z, 0.15, 0.1, cream, 4);
    for (let i = 0; i < 10; i++) {
      const point = (j, s, h) => [
        x + r * s * Math.sin((j * tau) / 10),
        y + h * r,
        z + r * s * Math.cos((j * tau) / 10),
      ];
      quad(
        point(i, 0.86, 0.16),
        point(i + 1, 0.86, 0.16),
        point(i + 1, 0.44, -0.116),
        point(i, 0.44, -0.116),
        i % 2 ? cream : "#ffbe64",
        4,
      );
    }
    stroke(
      steps(20, (t) => [
        x + r * Math.sin(t * tau),
        y + 0.14 * r,
        z + r * Math.cos(t * tau),
      ]),
      cream,
      2.2,
    );
  }
  function plant(x, y, z, r) {
    turn(
      x,
      y,
      z,
      [
        [0, 0.72 * r],
        [r, r, "#ac5037"],
        [1.12 * r, 1.12 * r, maple],
        [1.16 * r, 0.04 * r, walnut],
      ],
      [],
      9,
    );
    panel(x, y + r * 0.36, z + r, 0.72 * r, 0.4 * r, paper);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        l = r * (1 + roll() * 1.2),
        tip = [
          x + l * Math.cos(a),
          y + r * (1.3 + roll() * 2.55),
          z + l * Math.sin(a),
        ];
      const p = [x, y + r, z],
        m = p.map((v, j) => (v + tip[j]) / 2);
      const side = (d) => [
        m[0] + d * r * 0.53 * Math.sin(a),
        m[1] + r * 0.5,
        m[2] - d * r * 0.53 * Math.cos(a),
      ];
      quad(
        p,
        side(1),
        tip,
        side(-1),
        ["#97bb55", "#3e8a50", "#296050", "#6ea542"][i % 4],
        2,
      );
      stroke([p, [m[0], m[1] + r * 0.55, m[2]], tip], "#dcda73", 1.4);
    }
  }
  function shelf(x, w = 1.95, cards = false) {
    block(x, 0.65, -2.79, w, 4.18, 0.47, ink);
    for (const d of sides)
      block(x + (d * w) / 2, 0.65, -2.64, 0.13, 4.21, 0.59, oak, maple, walnut);
    for (let j = 0; j <= 6; j++) {
      const y = 0.65 + j * 0.68;
      block(x, y, -2.52, w, 0.085, 0.5, oak, maple, walnut);
      if (j === 6) break;
      for (
        let a = x - w / 2 + 0.16;
        a < x + w / 2 - 0.13;
        a += cards ? 0.27 : 0.15
      ) {
        const h = 0.23 + roll() * 0.32,
          k = cards
            ? paper
            : [ruby, teal, maple, walnut, "#626643"][Math.floor(roll() * 5)];
        block(
          a,
          y + 0.085,
          -2.44,
          cards ? 0.24 : 0.142,
          h,
          0.23,
          k,
          paper,
          ink,
        );
        stroke(
          [
            [a - 0.055, y + h, -2.32],
            [a + 0.055, y + h, -2.32],
          ],
          cards ? ruby : brass,
          2.2,
        );
      }
    }
  }
  return {
    ...art,
    light: g.light,
    pin,
    room,
    planks,
    window,
    dial,
    badge,
    plant,
    table,
    shade,
    shelf,
    panel,
    frame,
    night,
  };
}

function academy(a, id, exit, garden) {
  const {
    room,
    planks,
    night,
    light,
    pin,
    triangle,
    dial,
    badge,
    table,
    shade,
    shelf,
    panel,
    frame,
    block,
    turn,
    stroke,
    tree,
    roll,
    quad,
  } = a;
  const lab = id.endsWith("lab"),
    lunch = id.endsWith("cafeteria");
  function glazing(x, y, w, h, z = -3) {
    const outside = z < -5,
      trim = outside ? cream : teal;
    panel(x, y, z, w, h, night ? twilight : "#80c6d4", 6);
    panel(x, y, z + 0.01, w, h * 0.56, night ? "#49537a" : "#fbe7bd", 6);
    for (let i = 0; i < 7; i++) {
      const u = x + w * ((i + 0.5) / 7 - 0.5);
      const rise = h * (0.12 + 0.2 * roll());
      panel(u, y, z + 0.02, w / 7, rise, night ? ink : "#578782");
      triangle(
        [u - w / 14, y + rise, z + 0.02],
        [u, y + rise + 0.14, z + 0.02],
        [u + w / 14, y + rise, z + 0.02],
        night ? ink : "#578782",
      );
      if (night && i % 2) panel(u, y + 0.09, z + 0.03, 0.045, 0.09, cream, 4);
    }
    for (const u of [-0.42, -0.3, 0.11]) {
      const p = (v, t) => [x + w * v, y + h * t, z + 0.035];
      const s = u === -0.3 ? 0.025 : 0.085;
      quad(p(u, 0.45), p(u + s, 0.45), p(u + s + 0.25, 0.99), p(u + 0.25, 0.99), night ? "#56668c" : "#c2e3db", 6);
    }
    frame(x, y, z + 0.06, w, h, trim);
    block(x, y - 0.1, z + 0.1, w + 0.17, 0.12, 0.38, trim, cream, walnut);
    block(x, y, z + 0.08, 0.047, h, 0.09, trim);
    for (const t of [0.42, 0.79]) block(x, y + h * t, z + 0.08, w, 0.043, 0.085, trim);
  }

  function arch(x, y, z, r, h) {
    const point = (i, edge, depth) => {
      const t = (Math.PI * i) / 13;
      return [x + (r + edge) * Math.cos(t), y + (h + edge) * Math.sin(t), z + depth];
    };
    for (let i = 0; i < 13; i++) {
      const w = i === 6 ? 0.22 : 0.145;
      const p = (j, e = 0, d = 0.12) => point(i + j, e, d);
      triangle([x, y, z], p(0, 0, 0), p(1, 0, 0), teal);
      quad(p(0), p(1), p(1, w), p(0, w), i % 2 ? "#f5c892" : cream);
      quad(p(0, 0, 0), p(1, 0, 0), p(1), p(0), oak);
      if (i % 2) pin([x, y, z + 0.02], p(0.5, 0, 0.02), 0.019, brass);
    }
  }

  function plant(x, y, z, r) {
    const flower = roll() > 0.38,
      tall = 0.55 + roll();
    const color = [ruby, "#ec7d69", cream, "#be77b9"][Math.floor(roll() * 4)];
    turn(x, y, z, [[0, 0.65 * r], [r, r], [r * 1.12, 1.1 * r, brass], [r * 1.18, 0.01, walnut]], [oak, "#cd6046", "#bb513a"], 9);
    for (let i = 0; i < 14; i++) {
      const theta = i * 2.4,
        dx = r * Math.cos(theta),
        dz = r * Math.sin(theta);
      const length = 1 + roll(),
        height = ((i % 3) + 0.6) * tall;
      const p = (u, h, t = 0) => [x + dx * u + dz * t, y + r * (1.15 + h), z + dz * u - dx * t];
      const tip = p(length, height * 0.67),
        mid = p(length * 0.56, height);
      for (const d of sides)
        quad(p(0, 0), p(length * 0.45, height * 0.7, d * 0.39), tip, mid, d > 0 ? "#6aa342" : i % 2 ? "#368061" : "#aec75e", 2);
      if (flower && i % 3 === 2) {
        const [u, v, w] = mid;
        pin(p(0, 0), mid, r * 0.042, "#437048", 2);
        for (const d of sides)
          quad(
            mid,
            [u + d * r * 0.34, v + r * 0.16, w],
            [u + d * r * 0.23, v + r * 0.49, w - r * 0.17],
            [u, v + r * 0.28, w],
            color,
            2,
          );
        panel(u, v + r * 0.08, w + 0.02, r * 0.17, r * 0.23, brass);
      }
    }
  }

  function desk(x, z, w, height = 0.86) {
    table(x, z, w, height, 0.84, lab ? twilight : maple);
    const y = 0.65 + height;
    block(x, y - 0.27, z, w - 0.18, 0.17, 0.6, walnut);
    for (const side of sides) {
      const leg = x + side * (w / 2 - 0.108);
      const pull = x + side * (w / 4 - 0.05);
      block(leg, 0.68, z, 0.09, 0.068, 0.7, oak, maple);
      block(leg, 0.65, z + 0.312, 0.092, 0.078, 0.092, brass);
      block(pull, y - 0.254, z + 0.31, w / 2 - 0.14, 0.139, 0.04, oak, maple);
      block(pull, y - 0.205, z + 0.345, 0.162, 0.042, 0.041, brass);
    }
  }
  function books(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const u = x + roll() * 0.054;
      const h = y + i * 0.074,
        k = [teal, ruby, walnut, oak][i % 4];
      block(u, h, z, 0.46, 0.074, 0.32, k);
      block(u, h + 0.011, z + 0.014, 0.444, 0.05, 0.31, paper);
      block(u - 0.172, h + 0.006, z + 0.172, 0.043, 0.06, 0.018, k);
      block(u + 0.172, h + 0.006, z + 0.172, 0.043, 0.06, 0.018, k);
    }
  }

  if (garden) {
    for (const side of sides) {
      for (let i = -9; i <= 9; i++) plant(side * (4.12 + .18 * Math.sin(i * 4)), .68, i * .213, .071 + roll() * .066);
    }
    if (garden === "border") return;
    if (garden === "library") {
      for (let j = -21; j <= 21; j++)
        plant(j * .33, .57, 10.72 + .54 * Math.cos(j * .23), .12 + .21 * roll());
    }
    for (const side of sides) {
      tree(side * 1.57, 0.52, -3.58, 1.14, side > 0);
      for (let i = 0; i < 5; i++) plant(side * (1.37 + i * .36), .58, -2.2 + i * .37, .23 + roll() * .22);
      for (let i = 0; i < 4; i++) {
        const u = side * (1.72 + i * .37);
        block(u, .5, -1.32, .18, .8, .19, walnut, maple);
        for (const y of [.78, 1.12]) block(u, y, -1.32, .48, .08, .1, oak, maple);
      }
    }
    for (let i = -10; i <= 10; i++) {
      const t = i / 10, u = 3 * t, d = 2.41 + .67 * Math.cos(t * Math.PI);
      plant(u, .46, d + roll() * .27, .122 + roll() * .14);
      if (i > -10) pin([u - .3, .62, 2.51 + .67 * Math.cos((t - .1) * Math.PI)], [u, .62, d + .1], .06, oak);
    }
    return;
  }
  if (id.endsWith("courtyard")) {
    planks(true, true);
    courtyardWings(a, glazing, arch);
    for (const d of sides) {
      table(d * 3, -1.68, 2, 0.47, 0.54);
      for (const side of sides) {
        const x = d * 3 + side * 0.83;
        block(x, 0.65, -1.92, 0.067, 1, 0.069, teal);
        block(x, 1.26, -1.7, 0.061, 0.05, 0.5, teal);
        block(x, 1.12, -1.48, 0.061, 0.19, 0.061, teal);
      }
      for (let i = 0; i < 3; i++) block(d * 3, 1.16 + i * 0.16, -1.94, 2, 0.124, 0.07, oak, maple, walnut);
      for (const z of d === exit ? [-1.75] : [-1.75, 1.83])
        for (let i = 0; i < 3; i++) plant(d * ((z < 0 ? 4.24 : 2.91) + i * 0.42), 0.65, z, 0.22 + roll() * 0.13);
    }
    return;
  }
  if (id.endsWith("greenhouse")) {
    planks(true, true);
    glasshouse(a, exit);
    for (let i = -3; i <= 3; i++) glazing(i * 1.43, 0.79, 1.43, 3.4, -4.3);
    for (const d of sides) {
      tree(d * 4.2, 0.65, -6.4, 1.6);
      for (const x of [0, 1.3, 2.6, 3.86]) block(d * x, 5.34 - x * 0.34, -0.84, 0.088, 0.12, 6.85, teal, brass);
      shade(d * 1.04, 3.72, -2.56, 0.29, brass, false);
      block(d * 1.04, 3.93, -2.56, 0.033, 1.18, 0.033, teal);
      light(d * 1.04, 3.55, -2.56, 0.82);
      block(d * 0.6, 0.65, -4.06, 1.16, 0.65, 0.13, teal);
      frame(d * 0.6, 0.68, -3.97, 1.18, 2.64, teal);
      block(d * 0.13, 1.56, -3.88, 0.055, 0.32, 0.078, brass);
      for (const z of [-4, -2.56, -1.12, 1.12, 2.56]) {
        if (d === exit && z > 0) continue;
        block(d * 3.86, 0.65, z, 0.11, 3.52, 0.12, teal);
        quad(
          [0, 5.51, z],
          [0, 5.4, z],
          [d * 3.92, 4.07, z],
          [d * 3.92, 4.2, z],
          teal,
        );
        stroke(
          [
            [0, 5.4, z],
            [d * 3.92, 4.07, z],
          ],
          cream,
          2,
        );
      }
      for (let i = 0; i < 4; i++) {
        const x = d * (1.41 + 0.63 * i),
          y = 3.01 + roll() * 0.38,
          z = i % 2 ? -1.12 : -2.56;
        plant(x, y, z, 0.22);
        for (const f of sides) pin([x + f * 0.21, y + 0.21, z], [x, 5.43 - Math.abs(x) * 0.34, z], 0.011, ink);
      }
      for (const z of [-3.55, -2.65, -1.75, 1.64, 2.54]) {
        if (d === exit && z > 0) continue;
        table(d * 2.98, z, 1.58);
        for (let j = 0; j < 3; j++)
          plant(d * (2.47 + j * 0.51), 1.52, z, 0.17 + roll() * 0.13);
        plant(d * 2.15, 0.65, z, 0.14 + roll() * 0.06);
      }
    }
    badge(0, 3.92, -3.9, 1.02);
    return;
  }
  room(lab ? "#6e8890" : lunch ? "#b96a4b" : "#e5b887", true, exit);
  for (const d of sides) {
    brickPier(a, d * 4.82, -1.25, .65, .33, 3.12, .37);
    if (d === exit) continue;
    glazing(d * 6.48, 1.76, 2.18, 2.56);
    if (id.endsWith("library")) shelf(d * 7.86, 1.3);
    else lockers(a, d, 7.98);
    plant(d * 6.62, .65, -2.14, .36);
    block(d * 8.87, .65, -.7, .22, 4.7, 5.1, teal, cream, ink);
  }
  if (id.endsWith("library")) {
    planks();
    glazing(0, 1.35, 2.54, 2.66);
    arch(0, 4.04, -2.95, 1.24, 0.59);
    for (const d of sides) {
      block(d * 1.34, 1.1, -2.76, .19, 3.04, .24, ruby, brass, walnut);
      block(d * 1.34, 1.05, -2.75, .32, .21, .39, brass, cream);
    }
    if (night) {
      const moon = circle(.5, 3.22, -2.9, .27);
      for (let i = 0; i < 24; i++) triangle([.5, 3.22, -2.9], moon[i], moon[i + 1], paper, 4);
      turn(-.55, 1.29, -2.45, [[0, .07], [.34, .06, paper], [.36, 0, paper]], [], 8);
      turn(-.55, 1.65, -2.45, [[0, .02], [.08, .065, "#ffbe64"], [.24, 0, "#fff4bf"]], [], 8);
      light(-.55, 1.8, -2.45, .8);
    }
    block(0, 1.08, -2.59, 2.53, .21, .62, ruby, "#d04c58", ink);
    block(0, .65, -2.59, 2.45, .43, .55, walnut, maple, oak);
    for (const d of sides) {
      for (const x of [2.3, 4.28]) shelf(d * x);
      desk(d * 2.76, -1.62, 2.04, 0.87);
      if (d !== exit) desk(d * 2.67, 1.61, 1.89, 0.87);
      books(d * 2.18, 1.52, -1.58, 4);
      if (d === exit) continue;
      books(d * 2.1, 1.52, 1.64, d < 0 ? 3 : 2);
      plant(d * 2.71, 1.52, 1.52, 0.18);
      turn(d * 2.97, 1.52, -1.62, [[0, 0.16], [0.046, 0.16, teal], [0.09, 0.032, brass]], [], 12);
      light(d * 2.97, 1.89, -1.62, 0.74);
      block(d * 2.97, 1.52, -1.62, 0.04, 0.55, 0.04, brass);
      shade(d * 2.97, 2.02, -1.62, 0.31, "#298c64", false);
    }
    for (const x of [-3.68, -3.03])
      block(x, 0.65, -2.1, 0.074, 3.86, 0.1, maple);
    for (let i = 0; i < 10; i++)
      block(-3.36, 0.89 + i * 0.37, -2.1, 0.61, 0.064, 0.12, oak, maple);
    badge(1.45, 3.79, -2.2, 0.94);
    return;
  }
  planks(lab || lunch);
  if (lab) labRoof(a);
  for (const d of sides) {
    if (lab) cabinet(a, d);
    else if (lunch) glazing(d * 3.8, 1.73, 2.11, 2.92);
    else {
      glazing(d * 3.78, 3.63, 2.56, 1.05);
      lockers(a, d);
    }
    shade(d * 2.26, 3.84, -1, .39, teal);
    light(d * 2.26, 3.65, -1, 1.05);
    if (lunch) plant(d * 4.47, 0.65, -2.52, 0.24);
    for (const z of [lunch ? -1.92 : -2.14, 1.52]) {
      if (d === exit && z > 0) continue;
      const x = d * (lunch ? 3.27 : 2.68);
      if (lunch) booth(a, d, z);
      else if (lab) workbench(a, x, z, night);
      else {
        desk(x, z, 1.84);
        if (!night) quad([x - .8, 1.512, z + .4], [x - .26, 1.512, z + .4],
          [x + .39, 1.512, z - .4], [x - .15, 1.512, z - .4], cream);
      }
      for (const b of sides) {
        block(x + b * 0.52, 1.51, z, 0.43, 0.028, 0.36, lunch ? ruby : paper);
        const u = x + b * 0.52;
        if (lab && b === (z > 0 ? -1 : 1)) {
          for (const y of [1.54, 1.74]) block(u, y, z, 0.47, 0.043, 0.13, oak, maple, walnut);
          for (const side of sides) block(u + side * 0.213, 1.56, z, 0.043, 0.21, 0.1, brass);
          for (let i = -1; i <= 1; i++) {
            const k = ["#dd5979", "#f8b43c", "#50c8be"][i + 1];
            turn(u + i * 0.122, 1.582, z, [[0, 0.046], [0.21 + roll() * 0.134, 0.047, k], [0.373, 0.046, "#addce0"], [0.403, 0.059, paper]], [], 8);
          }
        } else if (lab) {
          const k = b === 1 ? "#42dbec" : "#cd80ed";
          turn(
            x + b * 0.52,
            1.54,
            z,
            [
              [0, 0.178],
              [0.185, 0.19, k],
              [0.32, 0.068, "#99c4ca"],
              [0.54, 0.061, "#bcdce1"],
              [0.57, 0.09, paper],
            ],
            [],
            10,
          );
          stroke(
            [
              [x + b * 0.52 - 0.065, 2.1, z],
              [x + b * 0.52 - 0.068, 1.88, z + 0.06],
              [x + b * 0.52 - 0.17, 1.64, z + 0.11],
            ],
            cream,
            2,
          );
        } else if (lunch) {
          turn(u + b * .31, 1.51, z, [[0, .077], [.235, .105, ruby], [.26, .113, paper], [.28, .059, cream]], [], 9);
          pin([u + b * .31, 1.77, z], [u + b * .37, 1.93, z], .014, cream);
          turn(
            x + b * 0.52,
            1.54,
            z,
            [
              [0, .155], [.059, .164, maple], [.08, .181, "#7ab147"],
              [.102, .166, ruby], [.146, .156, brass], [.18, .014, cream],
            ],
            [],
            10,
          );
        } else if (b === 1) {
          books(u - 0.04, 1.54, z, z > 0 ? 2 : 3);
        } else {
          turn(u, 1.54, z, [[0, 0.097], [0.24, 0.109, teal], [0.26, 0.112, brass]], [], 10);
          for (let i = -1; i <= 1; i++)
            pin([u, 1.67, z], [u + i * 0.114, 1.93 + roll() * 0.08, z], 0.017, [ruby, brass, teal][i + 1]);
        }
      }
      if (lunch) continue;
      block(x, 1.08, z + 0.54, 0.7, 0.09, 0.31, ruby);
      for (const b of sides)
        block(
          x + b * 0.27,
          0.65,
          z + 0.54,
          0.065,
          0.97,
          0.08,
          ink,
        );
      block(x, 1.41, z + 0.66, 0.7, 0.24, 0.06, ruby);
    }
  }
  panel(0, 2.02, -3, 4.72, 1.93, lab ? "#205056" : lunch ? walnut : paper);
  frame(0, 2.02, -2.94, 4.72, 1.93);
  if (lunch) {
    lunchCounter(a);
    for (const [i, k] of [ruby, paper, maple].entries()) {
      const r = .42 - i * .1, y = 1.91 + i * .2;
      turn(.66, y, -2.12, [[0, r], [.15, r, k], [.2, r * 1.06, cream], [.2, 0, cream]], [], 14);
    }
    turn(.66, 2.51, -2.12, [[0, .075], [.09, .09, ruby], [.15, 0, ruby]], [], 8);
    turn(-.3, 1.91, -2.15, [[0, .27], [.12, .4, teal], [.38, .4, teal], [.43, .44, brass], [.44, 0, walnut]], [], 14);
    for (let i = -1; i <= 1; i++) stroke(steps(12, (t) => [-.3 + i * .15 + .08 * Math.sin(t * tau + i),
      2.4 + t * (.55 + .12 * i), -2.12]), paper, 2.2);
    for (const d of sides) {
      for (let i = 0; i < 4; i++) {
        const u = d * (0.9 + i * 0.394);
        block(u, 3.12, -2.92, 0.349, 0.552, 0.128, i % 2 ? teal : ruby);
        for (let j = 0; j < 3; j++) panel(u, 3.26 + j * 0.09, -2.84, 0.158 + roll() * 0.098, 0.018, cream);
      }
    }
    block(0, 1.98, -2.84, 4.42, .65, .17, "#315d65");
    for (const d of sides) {
      const x = d * 1.91;
      block(x, 2, -2.74, .54, .61, .06, ruby);
      for (let j=0;j<4;j++) {
        const y = 2.1+j*.126;
        stroke([[x-.17,y,-2.7],[x+.1+.06*(j%2),y,-2.7]],cream,2.1);
      }
    }
    block(0, 2.63, -2.71, 4.92, .14, .73, "#ab543d", brass);
    badge(0, 3.27, -2.61, .84);
  } else {
    block(0, 1.95, -2.86, 4.9, 0.071, 0.28, oak, maple);
    for (let i = 0; i < 6; i++) {
      const x = -1.92 + (i % 3) * 0.64,
        y = 2.28 + Math.floor(i / 3) * 0.8;
      if (!lab) {
        panel(x, y, -2.948, 0.55, 0.685, ["#ecb253", "#86c1b9", "#de8a73"][i % 3]);
        panel(x, y + 0.59, -2.925, 0.039, 0.04, ruby);
        for (let j = 0; j < 4; j++) panel(x - 0.03, y + 0.18 + j * 0.092, -2.926, 0.17 + roll() * 0.226, 0.022, teal);
      } else {
        for (let j = 0; j < 6; j++) {
          const p = (v) => [x + 0.28 * Math.cos((v * tau) / 6), y + 0.34 + 0.26 * Math.sin((v * tau) / 6), -2.98];
          pin(p(j), p(j + 1), 0.011, i % 2 ? cream : paper);
        }
      }
    }
    if (lab) {
      for (let i = 0; i < 3; i++) {
        const orbit = steps(36, (t) => {
          const theta = (i * Math.PI) / 3,
            x = 0.96 * Math.sin(t * tau),
            y = 0.32 * Math.cos(t * tau);
          return [1.01 + x * Math.cos(theta) - y * Math.sin(theta), 2.97 + x * Math.sin(theta) + y * Math.cos(theta), -2.986];
        });
        for (let j = 1; j < orbit.length; j++) pin(orbit[j - 1], orbit[j], 0.012, paper);
      }
    } else badge(0.95, 3.62, -2.88, 1.18);
    dial(0, 4.43, -2.98, 0.353);
  }
}

function station(a, id, open, exit) {
  const {
    room,
    planks,
    window,
    dial,
    plant,
    table,
    shade,
    shelf,
    panel,
    frame,
    block,
    stroke,
    turn,
    quad,
  } = a;
  const kitchen = id.endsWith("kitchen"),
    dispatch = id.endsWith("window"),
    booth = id.endsWith("booth"),
    parlour = id.endsWith("parlour");
  const chair = (x, z, k) => {
    block(x, 0.68, z, 1.22, 0.51, 1, walnut);
    block(x, 0.76, z, 1.18, 0.51, 1.06, k, maple);
    block(x, 1.1, z - 0.45, 1.23, 1.23, 0.24, k);
    for (let j = -2; j <= 2; j++)
      stroke(
        [
          [x + j * 0.208, 1.22, z - 0.315],
          [x + j * 0.208, 2.24, z - 0.315],
        ],
        walnut,
        1.6,
      );
    for (const d of sides)
      block(x + d * 0.57, 1.14, z, 0.18, 0.41, 1.16, k, brass);
  };
  const radio = (x, y, z) => {
    block(x, y, z, 0.83, 0.49, 0.37, oak, maple, walnut);
    panel(x, y + 0.1, z + 0.19, 0.71, 0.31, twilight);
    panel(x + 0.16, y + 0.23, z + 0.2, 0.29, 0.11, brass, 4);
    for (let j = 0; j < 8; j++)
      stroke(
        [
          [x - 0.31 + j * 0.036, y + 0.13, z + 0.21],
          [x - 0.31 + j * 0.036, y + 0.37, z + 0.21],
        ],
        brass,
        2,
      );
    for (const d of sides)
      stroke(circle(x + 0.16 + 0.085 * d, y + 0.16, z + 0.2, 0.039), cream, 3);
  };
  const door = (x, ajar) => {
    panel(x, 0.65, -2.97, 1.87, 3.23, ajar ? ink : oak);
    frame(x, 0.65, -2.88, 1.87, 3.23, walnut, 0.14);
    if (ajar) {
      if (parlour) window(x, 0.65, 1.84, 3.23, a.night, -2.95);
      else {
        panel(x, 1.65, -2.96, 1.78, 0.22, maple, 4);
        panel(x, 3.24, -2.96, 0.38, 0.156, "#ff4931", 4);
        for (let i = 0; i < 9; i++)
          panel(x - 0.68 + i * 0.165, 1.74, -2.945, 0.09, 0.076, ink);
      }
      quad(
        [x + 0.91, 0.65, -2.89],
        [x + 0.91, 3.85, -2.89],
        [x + 0.42, 3.85, -1.72],
        [x + 0.42, 0.65, -1.72],
        oak,
      );
      block(x + 0.43, 2, -1.68, 0.11, 0.13, 0.11, brass);
      quad(
        [x - 0.89, 0.658, -2.8],
        [x + 0.42, 0.658, -2.8],
        [x - 0.5, 0.658, 0.32],
        [x - 2.18, 0.658, 0.32],
        maple,
        6,
      );
    } else {
      panel(x, 2.12, -2.93, 1.41, 1.48, twilight);
      frame(x, 2.12, -2.84, 1.41, 1.48);
      frame(x, 1, -2.84, 1.41, 0.85);
      block(x - 0.74, 2, -2.8, 0.14, 0.12, 0.14, brass);
    }
  };
  room(parlour ? "#c7844d" : teal, false, exit);
  planks(kitchen || dispatch || booth);
  if (!parlour) radioDecor(a, kitchen ? "kitchen" : dispatch ? "dispatch" : booth ? "booth" : "listening");
  if (kitchen) {
    for (let i = 0; i < 5; i++) {
      const x = 1.06 + i * 0.94;
      block(
        x,
        0.65,
        -2.23,
        0.93,
        2.74,
        1.12,
        i === 0 ? twilight : "#9dbeac",
        paper,
        teal,
      );
      block(x, 2.68, -1.59, 0.89, 0.63, 0.118, "#cee0bc");
      if (i) {
        block(x, 0.72, -1.59, 0.89, 1.91, 0.12, "#b6cebc");
        block(x, 0.68, -1.59, 0.89, 0.05, 0.13, ink);
        block(x, 2.63, -1.59, 0.89, 0.05, 0.13, ink);
        block(x - 0.31, 2.04, -1.48, 0.076, 0.44, 0.095, walnut);
      } else {
        for (let j = 0; j < 4; j++)
          block(x, 0.85 + j * 0.51, -1.96, 0.86, 0.06, 0.72, cream);
        quad(
          [x + 0.45, 0.72, -1.59],
          [x + 0.45, 2.63, -1.59],
          [x + 0.09, 2.63, -0.78],
          [x + 0.09, 0.72, -0.78],
          paper,
        );
      }
    }
    radio(1, 3.39, -2.18);
    for (let i = 0; i < 5; i++) {
      const x = -0.3 - i * 0.88;
      block(x, 0.65, -2.51, 0.86, 1.04, 0.92, "#498584", paper, teal);
      block(x, 3.32, -2.75, 0.86, 1.32, 0.53, "#5a8781", teal, teal);
      for (const y of [1.48, 3.48])
        block(x - 0.31, y, y > 2 ? -2.46 : -2.04, 0.07, 0.084, 0.1, brass);
    }
    frame(-2.05, 1.74, -3.01, 4.36, 1.57, maple);
    block(-2, 1.69, -2.55, 1.27, 0.03, 0.68, twilight);
    block(-2, 1.7, -2.84, 0.065, 0.78, 0.065, teal);
    block(-2, 2.45, -2.65, 0.065, 0.065, 0.44, teal);
    block(-2, 2.31, -2.45, 0.065, 0.18, 0.065, teal);
    plant(-3, 1.7, -2.33, 0.33);
    block(-2.05, 1.74, -3.02, .08, 1.57, .06, maple);
    block(-2.05, 2.62, -3.02, 4.36, .08, .06, maple);
    turn(-.6, 1.69, -2.3, [[0, .3], [.09, .43, "#c4683c"], [.3, .45, "#d9803f"], [.5, .3, "#c4683c"], [.55, .12, brass], [.66, .09, walnut], [.67, 0, walnut]], [], 14);
    const handle = steps(10, (t) => [-.6 - .31 * Math.cos(t * Math.PI), 2.14 + .46 * Math.sin(t * Math.PI), -2.3]);
    for (let i = 1; i < handle.length; i++) a.pin(handle[i - 1], handle[i], .045, walnut);
    a.pin([-.98, 1.87, -2.3], [-1.24, 2.3, -2.3], .065, "#d9803f");
    for (let i = 0; i < 2; i++) stroke(steps(12, (t) => [-1.26 - .2 * t + .08 * Math.sin(t * tau + i), 2.32 + t * (.65 - .2 * i), -2.28]), paper, 2.2);
    for (const [x, k] of [[.02, ruby], [.36, cream]])
      turn(x, 1.69, -2.1, [[0, .1], [.24, .13, k], [.25, .1, walnut], [.25, 0, walnut]], [], 10);
    shade(-1.47, 2.82, -3.14, .39, "#df7039");
    a.light(-1.47, 2.79, -3.14, 1.15);
  } else if (dispatch) {
    door(3.24, true);
    panel(-0.42, 1.4, -2.94, 4.37, 2.51, "#c7894c", 6);
    frame(-0.42, 1.4, -2.84, 4.37, 2.51, walnut, 0.16);
    for (let j = 0; j < 27; j++) {
      const x = -2.59 + j * 0.155;
      stroke(
        [
          [x, 1.4, -2.91],
          [x + 0.26, 3.9, -2.91],
        ],
        walnut,
        1.23,
      );
      stroke(
        [
          [x, 3.9, -2.91],
          [x + 0.26, 1.4, -2.91],
        ],
        walnut,
        1.23,
      );
    }
    window(0.51, 1.41, 2.13, 1.64, a.night, -2.81);
    for (const [x, y, w, h] of [[1.26, 1.58, .62, .36], [1.3, 1.94, .46, .28], [.62, 1.58, .34, .22]]) {
      block(x, y, -2.2, w, h, .42, maple, cream, oak);
      stroke([[x, y, -1.98], [x, y + h, -1.98]], ruby, 2.6);
      stroke([[x - w / 2, y + h / 2, -1.98], [x + w / 2, y + h / 2, -1.98]], ruby, 2.6);
    }
    block(-0.31, 0.65, -2.41, 5.18, 0.93, 1.14, oak, maple);
    for (let i = 0; i < 12; i++)
      block(-2.74 + i * 0.438, 0.65, -1.83, 0.044, 0.89, 0.063, walnut);
    for (let i = 0; i < 5; i++)
      panel(-2.39 + i * 0.31, 2 + (i % 2) * 0.14, -2.81, 0.28, 0.43, paper, 6);
    dial(-0.43, 4.34, -2.63, 0.37);
    shade(0.52, 2.57, -2.39, 0.24);
    shade(-3.57, 3.46, -1, 0.46);
  } else if (booth) {
    window(1.05, 2.19, 4.78, 2.13, true);
    for (let j = 0; j < 18; j++)
      block(-4.6 + j * 0.175, 2, -2.93, 0.115, 2.46, 0.14, twilight, teal, ink);
    table(0.28, -1.93, 5.35, 0.92, 1.4, twilight);
    quad(
      [-1.58, 1.58, -1.24],
      [2.64, 1.58, -1.24],
      [2.64, 2.14, -2.58],
      [-1.58, 2.14, -2.58],
      teal,
    );
    for (let j = 0; j < 21; j++) {
      const x = -1.47 + j * 0.195;
      stroke(
        [
          [x, 1.6, -1.25],
          [x, 1.94, -2.09],
        ],
        ink,
        3,
      );
      const h = a.roll() * 0.25;
      block(
        x,
        1.62 + h,
        -1.35 - h * 2.39,
        0.103,
        0.06,
        0.08,
        j % 4 ? paper : ruby,
      );
      block(x, 2, -2.2, 0.076, 0.091, 0.08, brass);
    }
    for (const d of sides)
      panel(0.53 + d * 0.46, 2.04, -2.32, 0.77, 0.25, brass, 4);
    block(-1.55, 3.78, -2.82, 1.62, .66, .1, ink, brass);
    panel(-1.55, 3.84, -2.75, 1.48, .54, "#e8392a", 4);
    const letters = [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]], [[0, 0], [0, 1], [1, 0], [1, 1]], null,
      [[0, 0], [.5, 1], [1, 0], [.8, .4], [.2, .4]], [[.5, 0], [.5, 1]], [[0, 0], [0, 1], [1, 1], [1, .55], [0, .55], [1, 0]]];
    for (const [i, path] of letters.entries())
      for (let j = 1; j < (path?.length ?? 0); j++) {
        const [p, q] = [path[j - 1], path[j]].map(([u, v]) => [-2.2 + i * .23 + u * .15, 3.91 + v * .4, -2.73]);
        a.pin(p, q, .027, paper, 4);
      }
    a.light(-1.55, 4.1, -2.45, .7);
    chair(-3.36, -1.53, teal);
    const boom = [
      [-2.31, 1.58, -1.89],
      [-1.75, 3.34, -1.89],
      [-0.21, 3.6, -1.89],
      [-0.21, 3.37, -1.89],
    ];
    for (let i = 1; i < boom.length; i++)
      a.pin(boom[i - 1], boom[i], 0.033, ink);
    stroke(boom, brass, 1.5);
    turn(
      -0.21,
      2.45,
      -1.89,
      [
        [0, 0.07],
        [0.18, 0.29, brass],
        [0.76, 0.29, ink],
        [1.02, 0.07, brass],
      ],
      [],
      12,
    );
    for (let j = 0; j < 7; j++)
      stroke(
        [
          [-0.48, 2.7 + j * 0.085, -1.66],
          [-0.21, 2.7 + j * 0.085, -1.58],
          [0.06, 2.7 + j * 0.085, -1.66],
        ],
        cream,
        1.5,
      );
  } else {
    const d = parlour ? -1 : 1;
    door(d * 3.81, parlour || open);
    window(
      parlour ? 0.46 : -2.52,
      parlour ? 1.78 : 1.95,
      3.64,
      2.69,
      !parlour || a.night,
    );
    shelf(d * 1.98, 1.6, parlour);
    if (parlour) shelf(3.55, 1.44, true);
    for (let i = 0; i < 3; i++) {
      const w = 6.3 - i * 0.24,
        t = 1.49 - i * 0.13;
      quad(
        [-w / 2, 0.654 + i * 0.002, -2],
        [w / 2, 0.654 + i * 0.002, -2],
        [w / 2, 0.654 + i * 0.002, t],
        [-w / 2, 0.654 + i * 0.002, t],
        [ruby, brass, "#8f403e"][i], 17,
      );
    }
    for (const f of sides)
      for (let i = -9; i <= 9; i++)
        stroke(
          [
            [i * 0.28 - 0.12, 0.661, f * 1.42 - 0.31],
            [i * 0.28, 0.661, f * 1.32 - 0.31],
            [i * 0.28 + 0.12, 0.661, f * 1.42 - 0.31],
          ],
          brass,
          1.75,
        );
    chair(1.91, -1.33, parlour ? ruby : "#b47242");
    table(-0.24, -1.79, 1.92);
    if (parlour) {
      chair(-1.92, -1.43, "#8d9349");
      turn(
        0,
        1.52,
        -1.82,
        [
          [0, 0.18],
          [0.14, 0.28, teal],
          [0.36, 0.19, teal],
          [0.4, 0.039, brass],
        ],
        [],
        12,
      );
      stroke(
        [
          [-0.21, 1.8, -1.82],
          [-0.17, 2.12, -1.82],
          [0.16, 2.12, -1.82],
          [0.23, 1.8, -1.82],
        ],
        ink,
        4,
      );
      plant(0.52, 1.52, -1.76, 0.185);
    } else {
      radio(-0.59, 1.52, -1.74);
      const spine = [[-.6, 2, -1.9, .06], [-.82, 2.4, -2.05, .09], [-.6, 2.82, -2.12, .15], [-.12, 3.02, -2, .3], [.12, 3.08, -1.76, .55], [.22, 3.1, -1.52, .9]];
      const ring = ([x, y, z, r]) => steps(16, (t) => [x + r * Math.cos(t * tau), y + r * Math.sin(t * tau), z]);
      for (let i = 1; i < spine.length; i++) {
        const near = ring(spine[i - 1]), far = ring(spine[i]);
        for (let j = 0; j < 16; j++)
          quad(near[j], near[j + 1], far[j + 1], far[j], i === spine.length - 1 ? (j % 2 ? brass : "#f0b957") : (j % 2 ? "#a9713a" : brass));
      }
      stroke(ring(spine.at(-1)), cream, 3.4);
      stroke(ring([.2, 3.09, -1.6, .66]), walnut, 2);
    }
    const x = parlour ? -2.41 : 0.48;
    block(x, 1.51, -1.78, 0.064, 1.39, 0.064, brass);
    shade(x, 2.86, -1.78, 0.46, "#ffbb54", false);
    plant(d * 1.53, 4.77, -2.55, 0.21);
  }
}
function lakeside(a, id, exit) {
  const {
    planks,
    table,
    shade,
    shelf,
    panel,
    block,
    stroke,
    quad,
    tree,
    triangle,
    turn,
    roll,
  } = a;
  const train = id === "train",
    theatre = id === "theatre",
    loft = id === "loft",
    pavilion = id === "pavilion";
  const posts = train ? 2.58 : 3.47;
  planks();
  if (!theatre) {
    quad(
      [-30, 0.34, -6],
      [30, 0.34, -6],
      [30, 0.34, -29],
      [-30, 0.34, -29],
      a.night ? twilight : "#508799",
    );
    for (let i = 0; i < 170; i++) {
      const x = roll() * 22 - 11,
        z = -6 - roll() * 16;
      stroke(
        [
          [x, 0.35, z],
          [x + 0.24 + roll() * 1.35, 0.35, z - 0.03],
        ],
        i % 3 ? "#88bbc2" : cream,
        1.54,
      );
    }
    for (let i = -26; i < 26; i++) {
      const y = 0.46 + Math.pow(Math.abs(i) / 7, 1.2) * (0.63 + roll());
      triangle(
        [i - 4, 0.34, -16],
        [i, y, -16],
        [i + 3, 0.34, -16],
        i % 2 ? "#345670" : "#497277",
      );
    }
  }
  for (const d of sides) {
    if (!train) tree(d * 6.5, 0.65, -5.46, 1.41);
    for (let j = 0; j < 3; j++) {
      const z = -3.42 + j * 2.13,
        x = posts * d;
      if (loft && d === exit && z > 0) continue;
      block(x, 0.65, z, 0.24, 4.39, 0.27, oak, maple, walnut);
      for (const y of [0.69, 1.02, 4.04, 4.31])
        block(x, y, z, 0.33, 0.097, 0.35, brass, maple, walnut);
      const top = loft ? 5.87 : 5.18;
      quad([x, 4.38, z], [0, top, z], [0, top + 0.2, z], [x, 4.58, z], walnut);
      stroke(
        [
          [x, 4.38, z],
          [0, top, z],
        ],
        brass,
        2,
      );
      if (!loft)
        quad(
          [x, 4.59, z],
          [0, top + 0.21, z],
          [0, top + 0.21, z + 2.13],
          [x, 4.59, z + 2.13],
          train ? oak : "#ca8857",
        );
      stroke(
        [
          [x, 3.43, z + 0.15],
          [x - d * 0.32, 4.16, z + 0.15],
          [x - d * 0.88, 4.58, z + 0.15],
        ],
        ink,
        7,
      );
      if (!theatre) shade(x - d * 0.4, 3.65, z, 0.24);
    }
    block(posts * d, 4.2, -0.41, 0.19, 0.32, 6.42, walnut, maple, oak);
    if (!loft) {
      block(posts * d, 0.65, -0.46, 0.13, 0.95, 6.18, oak);
      block(posts * d, 1.56, -0.46, 0.24, 0.092, 6.18, brass);
    }
  }
  if (train || pavilion) {
    block(0, 1.54, -3.51, posts * 2, 0.13, 0.21, walnut, maple);
    for (let i = -8; i <= 8; i++)
      block((posts * i) / 8, 0.65, -3.51, 0.068, 0.92, 0.068, oak);
  }
  if (train) {
    for (const d of sides) {
      const x = d * 2.02;
      block(x, 0.68, -0.46, 0.91, 0.41, 5.91, walnut);
      block(x, 1.05, -0.46, 0.96, 0.24, 5.91, "#b05a42", "#d98a5c", "#a8553f");
      for (let i = 0; i < 3; i++) {
        const z = -2.42 + i * 1.96;
        block(x + d * 0.38, 1.23, z, 0.22, 0.5, 1.5, "#b05a42", "#d98a5c", "#b86049");
        block(x + d * 0.38, 1.73, z, 0.28, 0.07, 1.58, brass, maple, brass);
      }
      for (let i = 0; i < 3; i++)
        block(x, 1.22, -3.28 + i * 2.56, 0.98, 0.22, 0.09, walnut, brass);
      for (const y of [1.8, 3.81])
        block(d * 2.54, y, -0.48, 0.21, 0.12, 6.17, oak, brass);
      for (const x of [1.37, 2.48])
        block(d * x, 0.65, -3.26, 0.16, 3.74, 0.19, oak);
    }
    block(0, 4.12, -3.26, 5.14, 0.34, 0.22, oak);
    shade(0, 3.71, -2.46, 0.38);
  } else if (pavilion) {
    shade(0, 3.64, -1.96, 0.44);
    table(0, -2.38, 2.11, 0.86, 1.47);
    for (let i = 0; i < 5; i++) {
      const x = -2.55 + i * .5, z = i % 2 ? -3.05 : -3.3, next = i % 2 ? -3.3 : -3.05;
      quad([x, .72, z], [x + .5, .72, next], [x + .5, 2.95, next], [x, 2.95, z], [ruby, paper, teal, "#d9933f", paper][i]);
      stroke([[x, .72, z], [x, 2.95, z], [x + .5, 2.95, next], [x + .5, .72, next]], walnut, 5);
      stroke([[x + .08, 1.5, z], [x + .25, 2.2, (z + next) / 2], [x + .42, 1.5, next]], ink, 3);
    }
    for (const [x, z, h, r, k] of [[-1.05, -1.5, .42, .24, ruby], [1.15, -1.45, .62, .17, teal], [1.85, -1.25, .28, .3, "#d9933f"]]) {
      block(x, .65, z, r * .5, h, r * .5, walnut, maple, oak);
      turn(x, .65 + h, z, [[0, r], [.09, r, k], [.12, r * .6, k], [.13, 0, k]], [k], 11);
    }
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const x = (i - 3.5) * 0.151,
          z = (j - 3.5) * 0.151 - 2.38;
        block(x, 1.51, z, 0.151, 0.046, 0.151, (i + j) % 2 ? teal : paper);
        if ((i + j) % 2 && (j < 2 || j > 5))
          turn(
            x,
            1.56,
            z,
            [
              [0, 0.054],
              [0.07, 0.041, j < 2 ? ink : ruby],
              [0.093, 0.015, brass],
            ],
            [],
            7,
          );
      }
    for (const d of sides) {
      table(1.69 * d, -2.38, 0.77, 0.44, 0.68);
      block(1.69 * d, 1.08, -2.64, 0.71, 0.85, 0.095, walnut);
      for (let i = 0; i < 3; i++)
        a.plant(d * (2.7 + i * 0.34), 0.65, -1.96, 0.18 + i * 0.042);
    }
  } else if (loft) {
    const sail = (t, v) => [
      (t - 0.5) * 6.59,
      4.82 -
        0.13 * v -
        1.61 * Math.sin(t * Math.PI) * (0.78 + 0.16 * Math.sin(v * 4.2)) +
        0.11 * Math.sin(t * 13),
      -3.22 + v * 4.88,
    ];
    for (let j = 0; j < 16; j++) {
      const l = j / 16,
        r = (j + 1) / 16;
      for (let i = 0; i < 12; i++) {
        const f = i / 12,
          b = (i + 1) / 12;
        quad(
          sail(l, f),
          sail(r, f),
          sail(r, b),
          sail(l, b),
          ["#f8d29f", "#ffe3b4", "#ffebc1", "#e3bb89"][Math.floor(j / 4)],
        );
      }
      if (j % 4 === 0)
        stroke(
          steps(24, (t) => sail(l, t)),
          oak,
          1.67,
        );
    }
    stroke(
      steps(32, (t) => sail(t, 1)),
      walnut,
      2,
    );
    for (let i = 0; i < 9; i++)
      block(
        -3.03,
        0.65,
        -i * 0.31 - (exit === -1 ? 1 : 0),
        0.94,
        0.25 + i * 0.267,
        0.32,
        oak,
        maple,
        walnut,
      );
    stroke(
      [
        [-2.52, 1.71, exit === -1 ? -0.9 : 0.1],
        [-2.52, 3.87, -2.47],
      ],
      walnut,
      7,
    );
    table(2.55, -1.73, 2.01);
    for (let i = 0; i < 4; i++) {
      const x = 1.97 + i * 0.36;
      turn(
        x,
        1.52,
        -1.69,
        [
          [0, 0.161],
          [0.077, 0.161, walnut],
          [0.093, 0.12, brass],
          [0.48, 0.12, i % 2 ? teal : ruby],
          [0.52, 0.161, brass],
          [0.58, 0.161, walnut],
        ],
        [],
        10,
      );
    }
    for (let i = 0; i < 4; i++)
      stroke(
        steps(24, (t) => [
          -3.38 + 0.32 * Math.sin(t * tau),
          2.57 + i * 0.07 + 0.46 * Math.cos(t * tau),
          -0.12,
        ]),
        brass,
        2.2,
      );
  } else {
    panel(0, 0.65, -3.7, 6.96, 4.62, twilight);
    for (let i = 0; i < 110; i++) {
      const x = roll() * 6 - 3,
        y = roll() * 3 + 1.47;
      stroke(
        [
          [x, y, -3.68],
          [x + 0.02, y + 0.016, -3.68],
        ],
        paper,
        2.43,
      );
    }
    const rim = circle(0, 3.42, -3.61, 0.59);
    for (let i = 0; i < 24; i++)
      triangle([0, 3.42, -3.61], rim[i], rim[i + 1], cream, 4);
    for (const d of sides) {
      shelf(d * 4.39, 1.56);
      for (let j = 0; j < 6; j++) {
        const x = d * (1.83 + j * 0.239),
          z = -2.95 + j * 0.031;
        const fold = (t) => [
          x + d * 0.48 * Math.sin(t * Math.PI),
          4.42 - 3.57 * t,
          z + 0.4 * t,
        ];
        for (let i = 0; i < 14; i++) {
          const p = fold(i / 14),
            q = fold((i + 1) / 14);
          quad(
            p,
            q,
            [q[0] + d * 0.3, q[1], q[2]],
            [p[0] + d * 0.3, p[1], p[2]],
            j % 2 ? ruby : "#6c1934",
          );
        }
        stroke(steps(20, fold), j % 2 ? "#e55657" : walnut, 2.37);
        const arc = (t, v) => [
          d * 3.44 * t,
          4.99 - v * 0.117 - 0.57 * Math.sin(t * Math.PI),
          -2.6 + v * 0.025,
        ];
        for (let k = 0; k < 18; k++) {
          const l = k / 18,
            r = (k + 1) / 18;
          quad(
            arc(l, j),
            arc(r, j),
            arc(r, j + 1),
            arc(l, j + 1),
            j === 5 ? brass : j % 2 ? ruby : "#7b1d35",
          );
        }
        stroke(
          steps(24, (t) => arc(t, j + 1)),
          j === 5 ? cream : ink,
          1.7,
        );
      }
    }
    block(0, 0.65, -2.54, 6.71, 0.19, 1.94, walnut, oak);
    for (let i = -5; i <= 5; i++)
      panel(i * 0.6, 0.86, -1.51, 0.169, 0.125, cream, 4);
  }
}

export function roomsWorld(g, { id, seed, night, painting = "", exitSide, garden }) {
  const art = workshop(
    g,
    id,
    seed,
    night || Boolean(painting?.includes("-night.")),
  );
  if (id.startsWith("ruby-high-")) academy(art, id, exitSide, garden);
  else if (id.startsWith("ratiradio-") || id === "boardyai-parlour")
    station(art, id, painting?.includes("listening-room-booth-open"), exitSide);
  else if (["theatre", "train", "loft", "pavilion"].includes(id))
    lakeside(art, id, exitSide);
}
