import { branchWood, foliage, theban } from "../shore-materials.mjs";
import { flights, terrace } from "./terraces.mjs";
import { samples } from "./relief.mjs";

const iron = "#253248", tile = "#254858", jade = "#438389", gold = "#d49454", red = "#bd5035";

export function hillside(kit, { x, y, z, night, index = 0 }) {
  mountainside(kit, { x, y, z, index });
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
    if (row < 2) {
      const roof = top + .57, mast = .63 + roll(key, -1) * 1.65;
      block(tile, u + .46, roof + mast * .5, depth + 1.28, .052, mast, .053);
      if (roll(key, -3) < .44) {
        for (const lift of [.48, .82]) block(tile, u + .46, roof + mast * lift, depth + 1.28, .79, .041, .045);
      } else pane("#f4703d", u + .46, roof + mast, depth + 1.19, .096, .094, glow);
      block(tile, u - 1, roof + .24, depth + 1.3, .46, .61, .5);
      block(iron, u - 1, roof + .58, depth + 1.3, .62, .096, .58);
    }
    for (let j = 0; j < 9 && top - j * floor > -6; j++) {
      const sill = top - j * floor;
      if (row === 0) block(tile, u, sill, depth, w + .16, .13, .68);
      for (let n = 0; n < across; n++) {
        const lit = roll(key + n, j);
        const a = u + (n - (across - 1) / 2) * spacing;
        const bright = lit < (night ? .42 : .21);
        const color = bright ? (lit < .2 ? amber : cream) : row ? "#455976" : "#223547";
        pane(color, a, sill - .56 * floor, depth - .015, spacing * .69, floor * .44,
          bright ? (.72 - row * .17) * glow : 1);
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

  function canopy(u, v, depth, spread) {
    if (spread < 1) block("#b86940", u, v + .11, depth, .5 * spread, .34 * spread, .36 * spread);
    for (let i = 0; i < 6; i++) {
      const t = i * 2.4, dx = Math.sin(t) * .33 * spread;
      const tip = [u + dx, v + .47 * spread + .16 * Math.sin(i), depth + .19 * Math.cos(t)];
      beam(tile, [u, v + .1, depth], tip, .038);
      const leaf = foliage(i % 2 ? "#568152" : "#326865");
      const ring = (j, r, height) => at(
        tip[0] + spread * r * Math.sin(t + j * Math.PI / 3),
        tip[1] + spread * height,
        tip[2] + spread * r * Math.cos(t + j * Math.PI / 3),
      );
      for (let j = 0; j < 6; j++) {
        const a = ring(j, .34, 0), b = ring(j + 1, .34, 0), top = ring(0, .04, .25);
        kit.quad(leaf, [top, top, b, a], undefined, .89 + .22 * Math.sin(t + j));
        kit.quad(leaf, [a, b, ring(j + 1, .21, -.19), ring(j, .21, -.19)], undefined, .71);
      }
    }
  }

  const roof = (u, v, d, w) => {
    const eave = (t, front) => at(u + w * t, v + .33 * t ** 6 + (front ? 0 : .65), d + (front ? -.66 : .4));
    for (let i = -5; i < 5; i++) {
      const a = i / 5, b = (i + 1) / 5;
      kit.quad(i % 2 ? tile : "#346174", [eave(a, false), eave(b, false), eave(b, true), eave(a, true)]);
      kit.beam(iron, eave(a, false), eave(a, true), .049);
      kit.beam(gold, eave(a, true), eave(b, true), .055);
    }
    block(iron, u, v + .63, d + .4, 2 * w, .11, .12);
    for (const s of [-1, 1]) {
      beam(iron, [u + s * (w - .47), v + .65, d + .4], [u + s * w, v + .81, d + .4], .104);
      beam(gold, [u + s * w, v + .81, d + .4], [u + s * (w + .09), v + .96, d + .4], .082);
    }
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
    for (const side of [-1, 1]) {
      block("#67323c", u + 1.71 * side, top - 4, depth - .38, .12, 8, .16);
      beam(iron, [u + side * 1.71, top - 1.01, depth - .38], [u + side * 2, top + .13, depth - .38], .109);
      block(gold, u + side * 1.71, top - .32, depth - .38, .17, .18, .19);
      canopy(u + side * 1.27, top - (side < 0 ? 1.95 : 4.11), depth - .41, .85);
    }
    roof(u, top, depth, 2.13);
    lantern(u - 1.34, top - .69, depth - .55, .186);
    lantern(u + 1.34, top - .69, depth - .55, .186);
  };
  shop(-5, 1.8 - index, 6.2, "#9b5344");
  shop(5.15, 3.45 - index * 1.76, 5.2, "#38666a");
  shop(index === 0 ? -1.31 : .54, -2.75 + .51 * index, 8.1, "#814640");

  const street = -4.12 + index * .6;
  for (const side of [-1, 1]) {
    const u = side * 3.61, v = street + 1.56 + side * .31;
    const fork = [u, v - .54, 4.52];
    beam(branchWood, [u - side * .23, street - .12, 4.52], fork, .146);
    for (const twig of [-1, 1]) {
      const crown = [u + twig * .42, v + twig * .34, 4.52];
      beam(branchWood, fork, crown, .089);
      canopy(...crown, 1.21);
    }
  }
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
    for (const s of [-1, 1]) {
      block(iron, u + s * 1.17, v - 1.45, d - .74, .084, 1.49, .11);
      block(gold, u + s * .24, v, d, .19, .18, .3);
      pane(amber, u + s * 1.01, v - 2, d - .75, .137, .103, glow);
    }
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
      block(iron, u + .61, rail + 1.83, 9, 1.12, .21, .67);
      block(iron, u - 1, rail + 1.81, 9, .874, .16, .68);
      for (let j = -3; j <= 3; j++) {
        const p = u + j * .64;
        pane(iron, p, rail + (j % 3 ? 1.14 : 1.03), 8.26, .603, j % 3 ? .76 : 1.1);
        pane(j % 3 ? amber : cream, p, rail + 1.14, 8.25, .51, .59, [glow, glow, .71 * glow, .62 * glow]);
        pane(iron, p, rail + 1.27, 8.238, .51, .036);
        if (j % 3 === 0) pane(tile, p, rail + 1, 8.233, .05, 1.13);
      }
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

const streets = [
  ["staff-kitchen", "dispatch-window"],
  ["listening-room", "dispatch-window"],
  ["listening-room", "broadcast-booth"],
];

function mountainside(kit, { x, y, z, index }) {
  const link = terrace(...streets[index].map(id => "ratiradio-" + id));
  const halfSpan = link.wing ? Math.abs(link.depth) / 2 : link.halfSpan;
  const ends = link.wing ? [[-halfSpan, 0, 0], [halfSpan, 0, 0]] : flights(link, 0, 0, 0).ends;
  const rock = samples(index, "ratiradio")("bedrock");
  const edge = (p, s) => [p[0] + s * 11, p[1], p[2]];
  const cuts = [edge(ends[0], -1), ...ends, edge(ends.at(-1), 1)];
  const columns = [cuts[0]];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i];
    const n = Math.ceil((b[0] - a[0]) / (i === 1 || i === cuts.length - 1 ? 1.85 : .54));
    for (let k = 1; k <= n; k++) columns.push(a.map((v, j) => v + (b[j] - v) * k / n));
  }

  const cap = "#6c7961", slate = "#525465", shale = "#706667", seam = "#393a4a";
  const profile = [
    [0, -.76, cap], [.09, .02, "#93916b"], [.18, .08, shale],
    [.33, .06, seam], [.41, .02, slate], [.82, .24, shale], [.89, .21, seam],
    [1.12, .29, "#6e8264"], [1.21, .89, cap], [1.32, .97, shale],
    [1.48, .88, seam], [1.54, .96, slate], [2.48, 1.24, "#63565a"],
    [2.66, 1.37, shale], [2.81, 1.39, seam], [3.12, 1.48, slate],
    [3.58, 1.71, cap], [3.68, 2.59, shale], [3.97, 2.62, seam],
    [4.11, 2.54, slate], [6.45, 2.8, seam], [7.3, 3.11, slate], [14, 3.8, seam],
  ];
  const slices = columns.map(([u, h, d], i) => {
    const flank = Math.min(1, Math.abs(u) / halfSpan);
    const lip = d + [.71, 1.35, .16][index] + .41 * rock(i);
    const ledge = h - [1.39, .88, 1.64][index] - .29 * rock(i, 2) - .59 * (1 - flank);
    const point = (v, depth) => [x + u, y + v, z + depth];
    const wall = profile.map(([drop, reach], k) => point(
      ledge - drop + .054 * (rock(i, k) - .5),
      lip + reach + .19 * rock(i, 20 + Math.floor(k / 4)),
    ));
    return [point(-8.5, -32), point(-7, -11.5), point(-5.3, -4.4),
      point(ledge - .35, d - 1.83), ...wall, point(-19, lip + 4), point(-19, -32)];
  });
  const plants = ["#48835d", "#808d4c", "#27635a", "#9fa657"];
  function fern([u, h, d], scale, seed) {
    const bud = [u, h - .07, d];
    for (let i = 0; i < 8; i++) {
      const t = i * 2.4 + seed, a = Math.sin(t), b = Math.cos(t);
      const length = (.18 + rock(seed, i) * .26) * scale;
      const joint = s => [u + a * length * .53 + s * b, h + length * (.48 + .35 * b), d + b * length * .43 - s * a];
      const tip = [u + a * length, h + length * (.25 + .5 * b), d + b * length];
      kit.quad(foliage(plants[i % 4]), [bud, joint(-.05), tip, joint(.05)],
        undefined, [.55, .89, 1.19, 1]);
    }
  }
  function ivy([u, h, d], seed) {
    const leaf = (i, side) => [u + .075 * Math.sin(i * .82 + seed) + side, h - i * .077, d + .04 * i];
    for (let i = 0; i < 6 + 7 * rock(seed, 81); i++) {
      const w = ((i % 2 ? 1 : -1) * .17) * (1 - .04 * i);
      kit.quad(foliage(plants[(seed + i) % 3]),
        [leaf(i, 0), leaf(i + .32, w * .65), leaf(i + 1.8, w), leaf(i + 1.2, -.015)],
        undefined, [1, 1.2, .58, .63]);
    }
  }

  const strata = [slate, shale, cap, "#476452", ...profile.map(row => row[2]), seam, seam];
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i - 1], b = slices[i];
    for (let k = 0; k < a.length; k++) {
      const j = (k + 1) % a.length;
      const light = .77 + .28 * rock(i, 7) + .11 * rock(i, k + 10);
      kit.quad({ ...theban.masonry, color: strata[k] }, [a[k], b[k], b[j], a[j]],
        undefined, [light, light, .84 * light, .84 * light]);
    }
    const [u] = columns[i];
    if (Math.abs(u) <= halfSpan + .3) {
      if (rock(i, 6) < .57) fern(b[5], 1, i);
      if (rock(i, 73) > .34) fern(b[12], 1.35, i + 17);
      if (rock(i, 53) > .41) ivy(b[6], i);
      if (rock(i, 96) > .52) ivy(b[13], i + 41);
    }
    if (i === 1 || i === slices.length - 1) {
      const side = i === 1 ? a : b;
      for (let k = 1; k < side.length - 1; k++)
        kit.quad(seam, [side.at(-1), side.at(-1), side[k - 1], side[k]]);
    }
  }

  for (const [u, h, d] of [ends[0], ends.at(-1)]) {
    const offset = Math.sign(u);
    for (let j = 0; j < 4; j++) {
      const center = x + u + offset * (.21 - .09 * j);
      kit.box(j % 2 ? shale : slate, [center, y + h - 2.53 - .28 * j, z + d + .14],
        [.82 + .12 * j, .281, 7.39]);
    }
  }
  if (link.form === "spiral") {
    kit.cylinder(gold, [x, y - 2.07, z - .74], .057, 1.36, 1.33, undefined, 1, 18);
    for (const [v, r, color] of [[-3.11, 1.69, slate], [-2.76, 1.54, seam], [-2.41, 1.45, tile]]) {
      kit.cylinder(color, [x, y + v, z - .74], .36, r, r - .12, undefined, 1, 18);
    }
  }
}
