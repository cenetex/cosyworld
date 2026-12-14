import { samples } from "./relief.mjs";

const iron = "#253248", tile = "#254858", jade = "#438389", gold = "#d49454", red = "#bd5035";

export function hillside(kit, { x, y, z, night, index = 0 }) {
  const roll = samples(index, "ratiradio")("foundry");
  const at = (u, v, d) => [x + u, y + v, z - d];
  const block = (color, u, v, d, width, h, depth) =>
    kit.box(color, at(u, v, d), [width, h, depth]);
  const beam = (color, a, b, width) => kit.beam(color, at(...a), at(...b), width);
  const pane = (color, u, v, d, w, h, light = 1) =>
    kit.quad(color, [
      at(u - w / 2, v + h / 2, d), at(u + w / 2, v + h / 2, d),
      at(u + w / 2, v - h / 2, d), at(u - w / 2, v - h / 2, d),
    ], undefined, light);
  const glow = night ? 2.15 : 1;
  const amber = "#ffad51", cream = "#ffd898";
  function tenement(u, top, depth, w, tone, row) {
    const height = top + 10, floor = row === 0 ? 1.46 : 1.21;
    block(tone, u, top - height / 2, depth + 1.5, w, height, 3);
    block(tone, u - w * .11, top + .27, depth + 1.6, w * .53, .59, 1.87);
    const across = Math.floor(w / .7), spacing = (w - .25) / across;
    const key = Math.round(u * 100);
    for (let j = 0; j < 9 && top - j * floor > -6; j++) {
      const sill = top - j * floor;
      if (row === 0) block(tile, u, sill, depth, w + .16, .13, .68);
      for (let n = 0; n < across; n++) {
        const lit = roll(key + n, j);
        const a = u + (n - (across - 1) / 2) * spacing;
        const bright = lit < (night ? .52 : .27);
        const color = bright ? (lit < .2 ? amber : cream) : "#223547";
        pane(color, a, sill - .56 * floor, depth - .015, spacing * .69, floor * .44,
          bright ? (1 - row * .19) * glow : 1);
        if (row === 0) pane(iron, a, sill - .56 * floor, depth - .027, .038, floor * .48);
      }
    }
  }

  for (let row = 2; row >= 0; row--) {
    const tones = [["#597775", "#6e6463", "#426777"], ["#516383", "#496a7c"], ["#647793", "#77869b"]][row];
    for (let i = -6; i <= 6; i++) {
      const n = i + row * 29, u = i * 3.71 + (row % 2) * 1.8;
      const v = 2.3 + row * 1.5 + .16 * Math.abs(u) + 1.57 * Math.sin(i + index + row) + 3.7 * roll(n);
      tenement(u, v, 13 + row * 6 + roll(n, 6) * 2.45, 3.73, tones[(i + 6) % tones.length], row);
    }
  }

  const tower = [3.5, -3.8, 2.3][index];
  const base = [-.9, -.4, .6][index];
  for (const side of [-1, 1]) {
    const mast = v => [tower + side * (1 - v * .125), base + v, 10.5];
    beam(iron, mast(-6), mast(7.8), .14);
    for (let n = -4; n < 7; n += 2)
      beam(tile, mast(n), [tower - side * (1 - (n + 2) * .125), base + n + 2, 10.5], .078);
  }
  for (const v of [1.8, 4.7, 6.1]) {
    const width = 2.9 - v * .26;
    block(iron, tower, base + v, 10.5, width, .19, 1.4);
    pane(gold, tower, base + v, 9.78, width - .3, .06, glow);
  }
  block(red, tower, base + 8.3, 10.5, .093, 1.5, .093);
  pane("#ff5446", tower, base + 9.08, 10.4, .18, .21, glow);
}
