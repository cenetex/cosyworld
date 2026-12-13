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
        rim(b, r, z),
        rim(b, s, w),
        rim(a, s, w),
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
          triangle(root, shoulder, crest, edge === 1 ? bronze : gold);
          triangle(crest, shoulder, tip, edge === 1 ? gold : shine);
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

export function lookingGlass() {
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
  filigree(kit);
  return { triangles, paths };
}
