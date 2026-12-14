import { hillside } from "./hillside.mjs";

function campusView({ box, beam }, { center: x, y, z }) {
  const brick = "#9a4e42", cream = "#ecc48c", iron = "#344556";
  box(brick, [x, y - 6.63, z - 9], [18, 8.7, 7]);
  for (const h of [-2.38, -4.74, -7.1]) {
    box(cream, [x, y + h, z - 5.49], [18, 0.21, 0.37]);
    box(iron, [x, y + h - 0.16, z - 5.49], [18, 0.13, 0.41]);
    for (let i = -5; i <= 5; i++) {
      const u = x + 1.55 * i;
      box(iron, [u, y + h - 1.21, z - 5.49], [1.18, 1.51, 0.11]);
      for (const side of [-1, 1]) {
        box(i % 3 ? "#c58757" : "#517282", [u + side * 0.26, y + h - 1.16, z - 5.4],
          [0.48, 1.27, 0.08]);
      }
      box(cream, [u, y + h - 1.99, z - 5.39], [1.29, 0.14, 0.38]);
      box(iron, [u, y + h - 0.94, z - 5.34], [1.12, 0.066, 0.09]);
    }
  }
  for (const h of [-2.21, -1.55, -1.46]) beam(iron, [x - 8, y + h, z - 5.59], [x + 8, y + h, z - 5.59], 0.06);
  for (let i = -20; i <= 20; i++) box(iron, [x + 0.39 * i, y - 1.84, z - 5.59], [0.04, 0.86, 0.04]);
}

function abutment({ box }, [x, y, z], side, night) {
  const wall = "#263945", iron = "#243343", trim = "#467073";
  const face = (color, u, v, d, w, h, depth) =>
    box(color, [x + side * u, y + v, z + d], [w, h, depth]);
  face(wall, 5.2, -4.02, 0.15, 10.38, 8, 7.1);
  face(iron, 5.15, -0.14, 0.15, 10.34, 0.26, 7.22);
  for (let i = 0; i < 3; i++) {
    const h = -0.39 - i * 2.46;
    face(trim, 0, h, 0.15, 0.2, 0.2, 7.21);
    face("#af7442", -0.1, h + 0.04, 0.15, 0.04, 0.055, 7.22);
    for (const d of [-2.21, 0.13, 2.47]) {
      face(iron, 0, h - 1.05, d, 0.06, 1.35, 1.98);
      for (const j of [-1, 0, 1])
        face(i === 1 || j === 0 ? "#426376" : night ? "#ffab55" : "#d59561",
          -0.05, h - 1.05, d + j * 0.59, 0.055, 1.13, 0.53);
      face(trim, -0.08, h - 1.72, d, 0.3, 0.12, 2.09);
    }
  }
  for (const d of [-3.16, -1.04, 1.3, 3.56]) face(trim, 0, -4.06, d, 0.23, 7.8, 0.19);
}

export function stairway(kit, link, night) {
  const { box, beam, cylinder } = kit;
  const { center: x, y, z, decks, steps, ends } = link;
  abutment(kit, ends[0], -1, night);
  abutment(kit, ends.at(-1), 1, night);
  const campus = link.district === "campus";
  if (campus) campusView(kit, link);
  else hillside(kit, { x, y, z, night, index: link.index });
  const iron = "#324050", jade = campus ? "#82263e" : "#356467", bronze = "#db9050";
  const wood = campus ? ["#dda678", "#d3936c"] : ["#c0855c", "#af7655"];
  for (const [i, { p: [u, h, d], pitch }] of steps.entries()) {
    box(iron, [u, h - 0.225, d], [pitch + 0.003, 0.34, 2.48]);
    box(wood[i % 2], [u, h - 0.04, d], [pitch, 0.08, 2.56]);
    box(bronze, [u - pitch / 2 + 0.026, h + 0.003, d], [0.044, 0.008, 2.55]);
    box("#93543b", [u, h - 0.075, d + 1.28], [pitch - 0.008, 0.11, 0.045]);
  }
  for (const [a, b] of decks) {
    for (const side of [-1, 1]) {
      const at = ([u, h, d], v) => [u, h + v, d + side * 1.16];
      beam(jade, at(a, -0.39), at(b, -0.39), 0.22);
      if (side > 0) continue;
      beam(iron, at(a, 0.95), at(b, 0.95), 0.087);
      for (const h of [0.24, 0.48, 0.89]) beam(bronze, at(a, h), at(b, h), 0.026);
      const n = Math.ceil((b[0] - a[0]) / 0.48);
      for (let i = 0; i < n; i++) {
        const p = a.map((v, j) => v + (i * (b[j] - v)) / n);
        beam(iron, at(p, 0), at(p, 0.95), i ? 0.034 : 0.078);
      }
    }
  }
  for (const [i, [u, h, d]] of ends.entries()) {
    if (i === 0 || i === 5) continue;
    const side = i < 3 ? -1 : 1;
    const lamp = i === 1 || i === 4;
    const top = h + (lamp ? 2.22 : 1.05);
    cylinder(jade, [u, h - 0.09, d - 1.16], top - h + 0.1, 0.075, 0.056);
    cylinder(bronze, [u, top - 0.11, d - 1.16], 0.13, 0.09, 0.084);
    if (lamp) {
      cylinder("#ffbb54", [u, top, d - 1.16], .38, .164, .148, undefined, night ? 2.9 : 1.7);
      cylinder(iron, [u, top + .38, d - 1.16], .18, .234, .045);
    } else {
      box(jade, [u, h - 3.32, d + 0.8], [.19, 5.86, .25]);
      beam(iron, [u, h - 2.26, d + .8], [u + side * 2.03, h - .43 + side * .79, d + .8], .14);
      for (const v of [.64, 1.93, 4.53]) box(bronze, [u, h - v, d + .8], [.23, .096, .3]);
    }
  }
}
