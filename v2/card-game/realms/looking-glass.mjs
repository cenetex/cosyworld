const tau = Math.PI * 2;
const line = "#241b31",
  bronze = "#87503f",
  gold = "#ebae58",
  shine = "#ffe4a3";
const point = (x, y, z) => [4.04 + x, 1.97 + y, 0.18 + z];
const rim = (angle, r, d) =>
  point(0.873 * r * Math.sin(angle), 1.82 * r * Math.cos(angle), d);

function frame({ triangle, quad, stroke }) {
  const n = 80;
  const section = [
    [1, -0.43, line],
    [1.105, -0.43, "#503343"],
    [1.105, 0.008, bronze],
    [1.089, 0.046, gold],
    [1.073, 0.05, "#88543d"],
    [1.065, 0.03, "#274044"],
    [1.034, 0.03, bronze],
    [1.024, 0.061, shine],
    [1.012, 0.063, gold],
    [1, 0.038, bronze],
    [1, -0.06, "#331e2a"],
  ];
  const center = point(0, 0, -0.43);
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      b = ((i + 1) * tau) / n;
    triangle(center, rim(a, 1, -0.43), rim(b, 1, -0.43), line);
    for (let j = 0; j < section.length - 1; j++) {
      const [r, z, color] = section[j],
        [s, w] = section[j + 1];
      const glint = Math.cos(a * 2 + 0.71) + 0.07 * Math.sin(17 * a);
      const metal = j === 3 || j === 7 || j === 8;
      quad(
        rim(a, r, z),
        rim(a, s, w),
        rim(b, s, w),
        rim(b, r, z),
        metal && glint < -0.38 ? bronze : color,
      );
    }
    const length = i % 5 === 0 ? 0.03 : 0.016;
    stroke(
      [rim(a, 1.034, 0.034), rim(a, 1.034 + length, 0.034)],
      i % 5 === 0 ? shine : gold,
      1.9,
    );
  }
  for (const [r, z, color, width] of [
    [1.104, 0.015, line, 2],
    [1.077, 0.052, shine, 1.4],
    [1.033, 0.04, line, 1.5],
    [1.007, 0.059, shine, 1.7],
  ]) {
    for (let side = 0; side < 2; side++)
      stroke(
        Array.from({ length: 41 }, (_, i) =>
          rim(((40 * side + i) * tau) / n, r, z),
        ),
        color,
        width,
      );
  }
}

function filigree({ triangle, stroke }) {
  function star(x, y, r, z) {
    const tips = Array.from({ length: 8 }, (_, i) => {
      const a = (i * tau) / 8,
        k = i % 2 ? 0.24 : 1;
      return point(x + Math.sin(a) * r * k * 0.67, y + Math.cos(a) * r * k, z);
    });
    for (let i = 0; i < 8; i++)
      triangle(
        tips[(i + 1) % 8],
        tips[i],
        point(x, y, z + r * 0.33),
        [gold, bronze, shine, bronze][i % 4],
      );
  }
  for (const s of [-1, 1]) {
    star(0, s * 1.892, 0.155, 0.086);
    star(0.918 * s, 0, 0.122, 0.075);
    for (const t of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const a = 0.115 + i * 0.064;
        const root = point(
          s * 0.923 * Math.sin(a),
          t * 1.915 * Math.cos(a),
          0.067,
        );
        const tip = point(
          s * (0.923 * Math.sin(a) + 0.093),
          t * (1.915 * Math.cos(a) + 0.088 - i * 0.01),
          0.087,
        );
        const crest = point(
          root[0] - 4.04 + s * 0.045,
          root[1] - 1.97 + t * 0.035,
          0.126,
        );
        for (const edge of [-1, 1]) {
          const shoulder = point(
            crest[0] - 4.04 + s * 0.021 * edge,
            crest[1] - 1.97 - t * 0.036 * edge,
            0.086,
          );
          const [a, b] = edge * s * t > 0 ? [root, tip] : [tip, root];
          triangle(a, shoulder, crest, edge === 1 ? bronze : gold);
          triangle(crest, shoulder, b, edge === 1 ? gold : shine);
        }
        stroke([root, crest, tip], line, 0.9);
      }
      stroke(
        Array.from({ length: 29 }, (_, i) => {
          const a = i * 0.26;
          const r = 0.135 * (1 - i / 31);
          return point(
            s * (0.122 + r * Math.cos(a + 0.8)),
            t * (1.946 + r * Math.sin(a + 0.8)),
            0.093,
          );
        }),
        shine,
        2.15,
      );
      for (let i = 1; i <= 6; i++) {
        const a = i * 0.141;
        star(
          0.916 * s * Math.cos(a),
          1.91 * t * Math.sin(a),
          i % 2 ? 0.032 : 0.049,
          0.063,
        );
      }
    }
  }
}

function attic({ triangle, quad, stroke }) {
  function board(x, y, w, h, d, color, depth = 0.03) {
    const a = point(x - w / 2, y - h / 2, d),
      b = point(x + w / 2, y - h / 2, d),
      c = point(x + w / 2, y + h / 2, d),
      e = point(x - w / 2, y + h / 2, d);
    quad(a, b, c, e, color);
    const back = ([x, y, z]) => [x, y, z - depth];
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, e],
      [e, a],
    ])
      quad(i, back(i), back(j), j, i === c ? bronze : "#271d2b");
  }
  const aperture = (i) => rim((i * tau) / 80, 1, -0.415);
  for (let i = 0; i < 80; i++) {
    triangle(aperture(i + 1), aperture(i), point(0, 0, -0.415), "#362131");
    quad(
      aperture(i),
      aperture(i + 1),
      rim(((i + 1) * tau) / 80, 1, -0.06),
      rim((i * tau) / 80, 1, -0.06),
      "#583038",
    );
  }
  for (let i = -6; i <= 6; i++) {
    const h = 1.78 * Math.sqrt(1 - ((Math.abs(i) + 0.5) * 0.15) ** 2);
    board(
      i * 0.13,
      0,
      0.124,
      2 * h,
      -0.389,
      i % 2 ? "#542d32" : "#653839",
      0.018,
    );
    stroke(
      [point(i * 0.13 + 0.043, -h, -0.387), point(i * 0.13 + 0.05, h, -0.387)],
      bronze,
      1,
    );
  }
  const center = point(0, 0.465, -0.342);
  for (let i = 0; i < 32; i++) {
    const arch = (j, r, d) =>
      point(
        Math.cos((j * Math.PI) / 32) * r,
        0.465 + Math.sin((j * Math.PI) / 32) * r,
        d,
      );
    triangle(
      center,
      arch(i, 0.476, -0.342),
      arch(i + 1, 0.476, -0.342),
      i % 8 === 0 ? "#e09747" : "#ffdc79",
    );
    quad(
      arch(i, 0.476, -0.32),
      arch(i, 0.544, -0.32),
      arch(i + 1, 0.544, -0.32),
      arch(i + 1, 0.476, -0.32),
      bronze,
    );
    if (i % 4 === 0)
      stroke([point(0, 0.465, -0.323), arch(i, 0.486, -0.323)], line, 3);
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      board(
        (i - 1.5) * 0.238,
        0.26 - 0.378 * j,
        0.213,
        0.355,
        -0.339,
        j === 0 ? "#fff4bf" : "#ffdc79",
      );
    }
  board(0, -0.74, 1.21, 0.075, -0.224, gold, 0.16);
  board(0, 0.464, 1.062, 0.048, -0.32, line);
  board(0, -0.113, 0.047, 1.14, -0.306, line);
  board(0, 1.108, 1.285, 0.077, -0.27, "#301d28");
  for (const s of [-1, 1]) {
    board(s * 0.507, -0.103, 0.065, 1.15, -0.291, bronze);
    board(s * 0.632, 0.036, 0.072, 2.066, -0.25, "#412332");
    stroke(
      [point(s * 0.608, -0.98, -0.249), point(s * 0.608, 1.05, -0.249)],
      "#c16d3b",
      2,
    );
    const rafters = [
      point(0, 1.68, -0.23),
      point(0, 1.56, -0.23),
      point(0.76 * s, 0.49, -0.23),
      point(0.76 * s, 0.62, -0.23),
    ];
    quad(...(s < 0 ? rafters.reverse() : rafters), "#291c2b");
    stroke(
      [point(0, 1.562, -0.226), point(0.76 * s, 0.492, -0.226)],
      "#bd6735",
      2.5,
    );
  }
  for (let i = 0; i < 9; i++) {
    const floor = (x, j) =>
      point(x * (0.679 - 0.052 * j), -1.067 - j * 0.075, -0.289 + j * 0.026);
    quad(
      floor(-1, i),
      floor(-1, i + 1),
      floor(1, i + 1),
      floor(1, i),
      i % 2 ? "#98533f" : "#723737",
    );
    stroke([floor(-1, i), floor(1, i)], line, 1.3);
    for (const s of [-1, 1]) {
      const ray = [
        floor(s * 0.09, i),
        floor(s * 0.19, i + 1),
        floor(s * 0.46, i + 1),
        floor(s * 0.42, i),
      ];
      for (const p of ray) p[2] += 0.004;
      quad(...(s < 0 ? ray.reverse() : ray), i % 3 ? "#ffdc79" : "#ef974d");
    }
  }
  for (const [x, y, w, h] of [
    [-0.405, -0.904, 0.55, 0.392],
    [0.44, -0.959, 0.412, 0.297],
    [0.494, -0.69, 0.314, 0.223],
  ]) {
    board(x, y, w, h, -0.121, "#80402f", 0.159);
    board(x, y + h * 0.26, w + 0.025, 0.022, -0.101, line);
    for (const s of [-1, 1])
      board(x + s * w * 0.35, y, 0.029, h, -0.09, "#bd753c");
    board(x, y + h * 0.19, 0.06, 0.078, -0.085, gold);
    stroke(
      [
        point(x - 0.48 * w, y + h * 0.48, -0.077),
        point(x + 0.48 * w, y + h * 0.48, -0.077),
      ],
      shine,
      1.3,
    );
  }
  for (let side = 0; side < 2; side++)
    for (let i = 0; i < 5; i++) {
      const x = 0.046 * i + 0.22;
      stroke(
        [
          point(x - 0.25, 0.94, -0.016),
          point(x + 0.17, 0.085, -0.016),
          point(x + 0.25, -0.07, -0.016),
        ].map(([xt, y, z]) => [xt - side * 0.696, y - side * 0.665, z]),
        "#ffc779",
        i === 1 ? 1.7 : 0.73,
      );
    }
}

export const atticFrame = { origin: [-5.23, 0.41, -1.86], scale: 1.08 };

export function lookingGlass(withWindow = true) {
  const triangles = [],
    paths = [];
  const triangle = (a, b, c, color) => triangles.push([a, b, c, color]);
  const quad = (a, b, c, d, color) => {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  };
  const stroke = (points, color, width) => paths.push({ points, color, width });
  const kit = { triangle, quad, stroke };
  frame(kit);
  if (withWindow) attic(kit);
  filigree(kit);
  return { triangles, paths };
}
