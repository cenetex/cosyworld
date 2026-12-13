import { grade, spans } from "./valley.mjs";

const timber = "#603e34",
  beam = "#815440",
  trim = "#e7bd7a",
  stone = "#847c73";

function crossing({ quad, box, beam: rail }, { x, z, length, north }) {
  const at = (i, j, h = 0) => {
    const depth = z + (north ? i : j);
    return [x + (north ? j : i), grade(depth) + h, depth];
  };
  const half = north ? 1.82 : 1.02;
  const n = length * 4;
  for (let i = 0; i < n; i++) {
    const u = i / 4 - length / 2,
      v = u + 0.25;
    const end = half + 0.03 * Math.sin(i * 8);
    const shade = 0.92 + 0.08 * Math.sin(5 * i);
    const plank = (a, b, y, color) =>
      quad(
        color,
        [at(a, -end, y), at(b, -end, y), at(b, end, y), at(a, end, y)],
        undefined,
        shade,
      );
    plank(u, v, 0.002, timber);
    plank(u + 0.01, v - 0.01, 0.004, "#c9935e");
    for (const side of [-end, end])
      quad(
        beam,
        [
          at(u, side, 0),
          at(v, side, 0),
          at(v, side, -0.15),
          at(u, side, -0.15),
        ],
        undefined,
        shade,
      );
  }
  for (const sign of [-1, 1]) {
    const j = sign * (half - 0.08);
    const top = north || sign < 0 ? 0.72 : 0.14;
    for (const i of [-0.42, -0.19, 0.19, 0.42]) {
      const u = i * length;
      box(timber, at(u, j, (top - 0.94) / 2), [0.15, top + 1.16, 0.15]);
      box(trim, at(u, j, top + 0.065), [0.17, 0.055, 0.17]);
    }
    for (const s of [-1, 1])
      rail(beam, at(s * length * 0.44, j, top), at(0, j, top), 0.09);
  }
}

function house(kit, { x, z, size: s, cottage }, night) {
  const at = (u, v, w) => [x + u * s, grade(z) + v * s, z + w * s];
  const box = (color, u, v, w, a, b, d) =>
    kit.box(
      color,
      at(u, v, w),
      [a * s, b * s, d * s],
      undefined,
      night && color === glow ? 2.95 : 1,
    );
  const eave = cottage ? "#264855" : "#6b3c3c",
    tile = cottage ? "#428190" : "#b35939";
  const walls = cottage ? "#709ead" : "#e4c896";
  const glow = night ? "#ff9b38" : "#ffc16c";
  box(stone, 0, 0.12, 0, 4.25, 0.4, 3.54);
  box(walls, 0, 1.37, 0, 4, 2.23, 3.36);
  for (const sign of [-1, 1]) {
    const a = sign * 1.69;
    kit.quad(walls, [
      at(-2, 2.47, a),
      at(0, 4.28, a),
      at(0, 4.28, a),
      at(2, 2.47, a),
    ]);
    for (const u of [-1.95, -0.55, 0.55, 1.95])
      box(timber, u, 1.36, a, 0.125, 2.26, 0.15);
    box(timber, 0, 2.42, a, 4.25, 0.18, 0.15);
    box(timber, sign * 2, 1.4, 0, 0.11, 0.12, 3.36);
    for (let i = 0; i < 9; i++) {
      const u = i * 0.26;
      const p = (d, w) => at(sign * d, 4.37 - 0.93 * d, w);
      kit.quad(
        i % 2 ? tile : eave,
        [p(u, -2.1), p(u, 2.1), p(u + 0.265, 2.1), p(u + 0.265, -2.1)],
        undefined,
        (sign < 0 ? 1.12 : 0.82) * (i % 2 ? 1 : 1.26),
      );
    }
    kit.beam(trim, at(0, 4.4, 2.09), at(sign * 2.4, 2.17, 2.09), s * 0.14);
    box(timber, sign * 2.34, 2.18, 0, 0.14, 0.16, 4.22);
    const u = 1.25 * sign;
    box(timber, u, 1.44, 1.71, 1, 1.2, 0.12);
    box(glow, u, 1.44, 1.79, 0.82, 1, 0.045);
    box(beam, u, 1.44, 1.83, 0.06, 1, 0.05);
    box(beam, u, 1.44, 1.83, 0.88, 0.065, 0.05);
    box(trim, u, 0.88, 1.83, 1.13, 0.11, 0.28);
  }
  box(timber, 0, 3.03, 1.75, 0.66, 0.71, 0.12);
  box(glow, 0, 3.03, 1.83, 0.45, 0.51, 0.09);
  box(beam, 0, 1.18, 1.72, 1, 2.08, 0.21);
  box(trim, 0.31, 1.08, 1.85, 0.09, 0.09, 0.11);
  box(stone, 0, 0.11, 2.02, 1.48, 0.22, 0.71);
  box(stone, 1.22, 3.74, -0.75, 0.56, 1.74, 0.58);
  box(timber, 1.22, 4.63, -0.75, 0.71, 0.16, 0.73);
}

export function hamlets(kit, { homes }, { night, seen }) {
  for (const span of spans) crossing(kit, span);
  for (const home of homes)
    if (!home.cottage || seen.includes("forest-cottage"))
      house(kit, home, night);
  if (!seen.includes("forest-garden")) return;
  for (const [x, z] of [
    [-19, 22],
    [-16, 22],
    [-13.4, 22],
  ]) {
    for (const h of [0.34, 0.65])
      kit.box(beam, [x, grade(z) + h, z], [3.05, 0.12, 0.085]);
    for (const side of [-1, 1])
      kit.box(
        timber,
        [x + side * 1.42, grade(z) + 0.41, z],
        [0.15, 1.06, 0.15],
      );
  }
}
