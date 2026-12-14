import { hillside } from "./hillside.mjs";

export function stairway(kit, link, night) {
  const { box, beam, cylinder } = kit;
  const { center: x, y, z, decks, steps, ends } = link;
  hillside(kit, { x, y, z, night, index: link.index });
  const iron = "#324050", jade = "#356467", bronze = "#db9050";
  for (const [i, { p: [u, h, d], pitch }] of steps.entries()) {
    box(iron, [u, h - 0.225, d], [pitch + 0.003, 0.34, 2.48]);
    box(i % 2 ? "#af7655" : "#c0855c", [u, h - 0.04, d], [pitch, 0.08, 2.56]);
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
