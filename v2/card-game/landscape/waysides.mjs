import { bark, foliage, theban } from "../shore-materials.mjs";
import { spiral } from "./spiral.mjs";

function verge(points, t, distance) {
  const i = Math.round((points.length - 1) * t);
  const [x, y, z] = points[i], a = points[i - 1], b = points[i + 1];
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const len = Math.hypot(dx, dz);
  return (u, h, d = 0) => [
    x + (dx * u - dz * (d + distance)) / len, y + h,
    z + (dz * u + dx * (d + distance)) / len,
  ];
}

function leaves({ quad }, at, height, width, color) {
  for (let j = 0; j < 29; j++) {
    const [x, z] = spiral(j / 29);
    const a = width * x, b = height + width * z, d = .14 * Math.cos(2.4 * j);
    quad(foliage(color), [at(a, b, d), at(a + .15, b - .09, d + .09),
      at(a + .13 * Math.sin(j), b - .24, d + .19), at(a - .12, b - .15, d + .07)],
    undefined, [.57, 1.03, 1.38, .91]);
  }
}

function reeds({ quad, beam }, at, i) {
  for (let j = 0; j < 9; j++) {
    const a = .18 * Math.cos(j * 2.4), b = .24 * Math.sin(j * 2.4);
    const h = .42 + .21 * Math.sin(i + j);
    quad(j % 2 ? "#788540" : "#b1ae4c", [at(a, -.24, b), at(a + .05, -.24, b),
      at(1.9 * a, h, 2 * b), at(a * 1.4, h * .61, b * 1.4)], undefined, [.4, .61, 1.33, .88]);
  }
  beam(theban.reed, at(0, -.21), at(.08, .72), .023);
  beam("#995630", at(.08, .65), at(.105, .87), .058);
}

function arcade(kit, points) {
  let previous;
  for (const t of [.29, .405, .52]) {
    const at = verge(points, t, 2.22);
    kit.beam(theban.masonry, at(0, -.66), at(0, .41), .46);
    kit.beam(theban.oak, at(0, .34), at(0, 2.72), .2);
    kit.beam(theban.oak, at(0, 2.59, .35), at(0, 2.59, -1.23), .16);
    kit.beam(theban.oak, at(0, 1.91), at(0, 2.58, -.81), .1);
    if (previous) {
      kit.beam(theban.oak, previous(0, 2.48), at(0, 2.48), .24);
      kit.beam(theban.oak, previous(0, 2.68, -1.13), at(0, 2.68, -1.13), .12);
      kit.beam(theban.oak, previous(0, 1.88), at(-1.39, 2.5), .15);
      kit.beam(theban.oak, at(0, 1.88), at(-.62, 2.5), .15);
    }
    leaves(kit, at, 2.56, .58, "#728735");
    previous = at;
  }
}

function rigging(kit, at) {
  kit.beam(bark, at(0, -.72), at(0, 2.84), .29);
  kit.beam(theban.oak, at(-.77, 2.3), at(.77, 2.3), .13);
  for (const d of [-1, 1]) {
    kit.beam("#d3ab71", at(0, 2.81), at(.67 * d, 2.31), .047);
    kit.beam("#c6985a", at(.67 * d, 2.29), at(.05 * d, .48), .032);
  }
  for (let j = 0; j < 5; j++)
    kit.box("#cb9758", at(0, .53 + j * .069), [.35, .047, .36]);
}

function wall(kit, points, olive) {
  let previous;
  for (let i = 0; i < 8; i++) {
    const at = verge(points, olive ? .22 + i * .056 : .18 + i * .031, olive ? -2.13 : -2.36);
    if (previous) {
      for (let j = 0; j < 3; j++)
        kit.beam(olive ? theban.crag : theban.lime, previous(0, -.29 + j * .34),
          at(0, -.29 + j * .34), .35, undefined, .68 + .12 * j);
      kit.beam(olive ? theban.masonry : theban.clay, previous(0, .58), at(0, .58), .21);
    }
    if (olive && i % 3 === 0) leaves(kit, at, .8, .43, "#859658");
    previous = at;
  }
}

function hollowGate(kit, at) {
  for (const sign of [-1, 1]) {
    const edge = (d, h) => at(0, h, sign * d);
    for (let j = 0; j < 6; j++)
      kit.rock(theban.crag, edge(2.34 + .12 * Math.sin(j), .43 * j), [1.62, 1.5, 1.87], undefined, .8, j);
    kit.beam(theban.masonry, edge(1.74, -.48), edge(1.74, 2.69), .41);
    kit.beam(theban.masonry, edge(1.75, 2.52), edge(.69, 3.67), .45);
    kit.box(theban.frieze, edge(1.74, 2.44), [.59, .17, .62]);
    kit.box(theban.bronze, edge(1.74, 2.29), [.47, .075, .49]);
  }
  kit.beam(theban.crag, at(0, 3.72, -1.04), at(0, 3.72, 1.04), .62);
  kit.box(theban.masonry, at(0, 3.68), [.56, .82, .71]);
}

// The Long Walls: two walls of dressed courses either side of the road
// from the harbour quarter up to the agora, with a tower at intervals.
function longWalls(kit, points) {
  const n = points.length;
  for (const side of [-1, 1]) {
    let previous;
    for (let i = Math.round(n * .12); i <= Math.round(n * .88); i++) {
      const at = verge(points, i / (n - 1), side * 2.85);
      if (previous) {
        for (let j = 0; j < 3; j++)
          kit.beam(j % 2 ? theban.masonry : "#c79b72", previous(0, -.45 + j * .42), at(0, -.45 + j * .42), .46, undefined, .74 + .1 * j);
        kit.beam(theban.marble, previous(0, .83), at(0, .83), .52);
      }
      if (i % 9 === 4) {
        kit.box("#c99a72", at(0, .25), [1.05, 1.95, 1.05]);
        kit.box(theban.marble, at(0, 1.27), [1.17, .1, 1.17]);
      }
      previous = at;
    }
  }
}

export function wayside(kit, { key, points }) {
  if (key === "greek-athens/greek-road-potters-lane") longWalls(kit, points);
  if (key === "greek-battlefield/greek-polynices-hollow") hollowGate(kit, verge(points, .53, 0));
  if (key === "clearing/pavilion") arcade(kit, points);
  if (key === "clearing/loft") rigging(kit, verge(points, .19, -2.06));
  if (key === "clearing/glasshouse") wall(kit, points, false);
  if (key === "greek-argive-farm/greek-argive-jury") wall(kit, points, true);
  if (key === "clearing/theatre") {
    for (let i = 0; i < 3; i++) {
      const at = verge(points, .28 + i * .115, 2.26);
      kit.beam(bark, at(0, -.65), at(-.22, 3), .19);
      kit.beam(bark, at(-.2, 2.31), at(.45, 2.86, -1.27), .09);
      for (let j = 0; j < 4; j++)
        leaves(kit, at, 2.97 - j * .37, .89 - j * .14, j % 2 ? "#377654" : "#77913b");
    }
  }
  if (key === "clearing/pond") for (let i = 0; i < 14; i++)
    reeds(kit, verge(points, .27 + i * .035, i % 2 ? 1.92 : -1.98), i);
  if (key === "clearing/hill") for (let i = 0; i < 9; i++) {
    const at = verge(points, .23 + .04 * i, 2.39);
    kit.rock("#83a346", at(0, -.22), [1.58, .85, 1.37], undefined, 1, i * .4);
    leaves(kit, at, .26, .23, "#a8b84d");
  }
}
