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
          bright ? ((.72 - row * .17)) * glow : 1);
        if (row === 0) pane(iron, a, sill - .56 * floor, depth - .027, .038, floor * .48);
      }
    }
  }

  for (let row = 2; row >= 0; row--) {
    const tones = [["#597775", "#6e6463", "#426777"], ["#516383", "#496a7c"], ["#647793", "#77869b"]][row];
    for (let i = -6; i <= 6; i++) {
      const n = i + row * 29, u = i * 3.71 + (row % 2) * 1.8;
      const v = 1.8 + row * 1.4 + .18 * Math.abs(u) + 1.57 * Math.sin(i + index + row) + 3.4 * roll(n) - 1.6 * index;
      tenement(u, v, 13 + row * 6 + roll(n, 6) * 2.45, 3.73, tones[(i + 6) % tones.length], row);
    }
  }

  const tower = [-3.1, 3.1, 1.34][index];
  const base = [-1.3, -1.8, -2.3][index];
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

  const roof = (u, v, d, w) => {
    const eave = (t, front) => at(u + w * t, v + .33 * t ** 6 + (front ? 0 : .65), d + (front ? -.66 : .4));
    for (let i = -5; i < 5; i++) {
      const a = i / 5, b = (i + 1) / 5;
      kit.quad(i % 2 ? tile : "#346174", [eave(a, false), eave(b, false), eave(b, true), eave(a, true)]);
      kit.beam(iron, eave(a, false), eave(a, true), .049);
      kit.beam(gold, eave(a, true), eave(b, true), .055);
    }
    block(iron, u, v + .63, d + .4, 2 * w, .11, .12);
  };
  function lantern(u, v, d, size) {
    let level = 0;
    for (const [r, next, h, color] of [
      [.52, .52, .32, gold], [.52, 1, .52, red], [1, 1, 1.18, "#fc6630"],
      [1, .52, .45, red], [.52, .52, .28, gold],
    ]) {
      kit.cylinder(color, at(u, v + level, d), h * size, r * size, next * size, undefined, glow, 8);
      level += h * size;
    }
    block(red, u, v - size * .5, d, size * .26, size, size * .26);
    pane(amber, u - size * .32, v + 1.4 * size, d - size, size * .23, size, glow);
  }
  const shop = (u, top, depth, tone) => {
    block(tone, u, (top - 10) / 2, depth + 1.3, 3.5, top + 10, 2.6);
    for (let v = top; v > -7; v -= 2.16) {
      block(iron, u, v - 2.03, depth - .26, 3.87, .16, .96);
      block(gold, u, v - 2.03, depth - .75, 3.87, .041, .055);
      for (let k = -1; k <= 1; k++) {
        const p = u + 1.05 * k;
        block("#433443", p, v - .93, depth - .05, 1.05, 1.68, .12);
        const lit = roll(Math.round(u * 8) + k, Math.round(v * 8)) > .3;
        pane(lit ? amber : jade, p, v - .81, depth - .12, .93, 1.1, lit ? [glow, glow, .69 * glow, .69 * glow] : .9);
        pane(iron, p, v - .81, depth - .13, .043, 1.1);
        pane(iron, p, v - .47, depth - .14, .93, .042);
      }
      for (let i = -5; i <= 5; i++)
        block(iron, u + .336 * i, v - 1.64, depth - .64, .047, .66, .049);
      block(tone, u, v - 1.3, depth - .64, 3.52, .085, .09);
    }
    roof(u, top, depth, 2.13);
    lantern(u - 1.34, top - .69, depth - .55, .186);
    lantern(u + 1.34, top - .69, depth - .55, .186);
  };
  shop(-5, 1.8 - index, 6.2, "#9b5344");
  shop(5.15, 3.45 - index * 1.76, 5.2, "#38666a");
  shop(index === 0 ? -1.31 : .54, -2.75 + .51 * index, 8.1, "#814640");

  const street = -4.12 + index * .6;
  block(tile, 0, street - .47, 4.68, 21, .82, 2.6);
  for (let i = -3; i <= 3; i++) {
    block(tile, i * 3, street - 3.4, 4.54, .38, 5.41, .83);
    block(iron, i * 3, street + .34, 4.06, .08, .81, .09);
    pane(amber, i * 3, street + .74, 3.98, .22, .21, glow);
    block(gold, i * 3, street + .04, 5, 1.6, .02, .066);
  }
  block(iron, 0, street + .57, 4.06, 21, .068, .085);
  block("#ac6635", 0, street - .15, 3.36, 21, .08, .044);

  function cable(span, sag, radius) {
    for (let i = -16; i < 16; i++)
      beam(iron, span(i, sag), span(i + 1, sag), radius);
  }
  if (index === 1) {
    const route = (i, sag) => [i, 3.33 + .18 * i + sag * (i / 12) ** 2, 7.41 + .24 * i];
    cable(route, .46, .056);
    const u = -1.4, [, v, d] = route(u, .46);
    for (const s of [-1, 1])
      beam(iron, [u, v, d], [u + .58 * s, v - .64, d], .069);
    block(tile, u, v - .67, d, 2.64, .16, 1.66);
    block(red, u, v - 1.48, d, 2.43, 1.47, 1.42);
    block(iron, u, v - 2.23, d, 2.51, .096, 1.49);
    for (let i = -1; i <= 1; i++) {
      pane(iron, u + .77 * i, v - 1.25, d - .72, .76, .91);
      pane(cream, u + .77 * i, v - 1.25, d - .73, .65, .76, [1.2 * glow, glow, .6 * glow, .72 * glow]);
      pane(iron, u + .77 * i, v - 1.09, d - .74, .68, .046);
    }
    pane(gold, u, v - 1.84, d - .73, 2.42, .085, glow);
  } else {
    const rail = index ? -.45 : 1.68;
    block(iron, 0, rail, 9, 27, .42, 1.84);
    block(jade, 0, rail, 8.04, 27, .106, .093);
    for (let i = -3; i <= 3; i++) {
      const p = i * 4 - 1.86;
      block(tile, p, rail - 5, 9, .28, 10, .7);
      for (const side of [-1, 1])
        beam(tile, [p, rail - 1, 9], [p + side, rail - .19, 9], .17);
    }
    for (let i = -1; i <= 1; i++) {
      const u = i * 4.83 + (index ? -1.8 : .9);
      block(index ? "#29606d" : "#ab4c39", u, rail + .98, 9, 4.72, 1.34, 1.45);
      block(iron, u, rail + .36, 9, 4.32, .32, 1.6);
      block(jade, u, rail + 1.68, 9, 4.71, .12, 1.52);
      pane(gold, u, rail + .74, 8.246, 4.69, .051, glow);
      for (let j = -3; j <= 3; j++)
        pane(j % 3 ? amber : cream, u + j * .64, rail + 1.14, 8.256, .51, .62, glow);
    }
  }
  const line = (i, sag) => [i, 3.6 + sag * (i / 7) ** 2 - .19 * i, 4.2];
  for (const sag of [.68, 1.03]) cable(line, sag, .029);
  for (let i = -6; i <= 6; i += 2) {
    const [u, v, d] = line(i, .68);
    beam(iron, [u, v, d], [u, v - .22, d], .024);
    lantern(u, v - .519, d, .112);
  }
}
