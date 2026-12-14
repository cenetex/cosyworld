const iron = "#283448", brass = "#d59151", teal = "#316268", wood = "#623634";
const brick = "#a65943", stone = "#ddad79", ink = "#281f31";

function lowerStreet({ box, beam }, link) {
  const { ends, form, center, y, z, below, width } = link;
  if (form === "alley") {
    box(wood, [center, y - 2.7, z - 2.81], [7.7, 5.36, 5.2]);
    for (let i = -3; i <= 3; i++) {
      const x = center + i;
      box(iron, [x, y - 2.1, z - .12], [.84, 2.8, .22]);
      box(i % 3 ? "#db8549" : "#548593", [x, y - 1.52, z + .03], [.71, 1.33, .11]);
      box(wood, [x, y - 1.51, z + .11], [.86, .07, .07]);
      box(brass, [x, y - .63, z + .08], [.9, .075, .23]);
    }
    for (const s of [-1, 1]) {
      box(iron, [center + s * 2.05, y - 4.38, z + .77], [.36, 8.26, .52]);
      beam(wood, [center + s * 2.05, y - 2.32, z + 1], [center + s * .24, y - .39, z + 1.97], .23);
      box(brass, [center + s * 2.05, y - 2.42, z + .77], [.4, .15, .56]);
    }
  }
  if (!below && form !== "ramp") return;
  const x = below ? center - width / 2 + below[0] : center;
  const h = below ? ends[0][1] + below[1] : y - 3.56;
  const d = below ? ends[0][2] + below[2] + 3.69 : z - 4.26;
  const wall = link.campus ? "#904939" : "#31555a";
  box(wall, [x, h - 5.15, d - 5.49], [10.3, 10.27, 11]);
  for (let j = 0; j < 3; j++) {
    const level = h - j * 2.64;
    box(link.campus ? stone : teal, [x, level - .13, d], [10.46, .22, .5]);
    box(iron, [x, level - .33, d], [10.42, .166, .43]);
    for (let i = -3; i <= 3; i++) {
      const u = x + i * 1.43;
      box(iron, [u, level - 1.45, d], [1.19, 1.64, .24]);
      for (const s of [-1, 1])
        box(i % 3 ? "#538693" : "#d8894c", [u + s * .25, level - 1.45, d + .15], [.46, 1.36, .1]);
      box(iron, [u, level - 1.22, d + .21], [1.14, .08, .1]);
      box(stone, [u, level - 2.28, d + .1], [1.28, .1, .37]);
    }
  }
  for (let j = -13; j <= 13; j++) {
    box(iron, [x + j * .39, h + .36, d - .07], [.049, .8, .052]);
  }
  for (const a of [.72, .8]) box(iron, [x, h + a, d - .07], [10.21, .049, .08]);
}

function foundations({ box, beam }, link, night) {
  const { form, campus, ends } = link;
  const timber = ["mirror", "garret", "ladder"].includes(form);
  const wall = timber ? wood : campus ? "#813f3d" : "#284556";
  for (const side of [-1, 1]) {
    const [x, y, z] = side < 0 ? ends[0] : ends.at(-1);
    if (form === "mirror" && side < 0) continue;
    const block = (c, u, v, d, w, h, depth) => box(c, [x + u * side, y + v, z + d], [w, h, depth]);
    block(wall, 5.2, -5, .14, 10.38, 9.95, 7.15);
    block(campus ? stone : iron, 5.2, -.13, .14, 10.43, .24, 7.18);
    if (timber) {
      for (let i = 0; i < 22; i++) block(i % 2 ? "#975336" : "#854530", 0, -.4 - i * .32, .14, .16, .307, 7.14);
      for (const d of [-3, -1.52, .05, 1.72, 3.44]) {
        block(wood, -.07, -3.65, d, .23, 7.28, .21);
        block(brass, -.08, -1.71, d, .255, .089, .24);
      }
      continue;
    }
    for (const h of [-.38, -3.21, -6.04]) {
      block(campus ? brick : teal, -.04, h, .12, .29, .25, 7.28);
      block(brass, -.18, h + .05, .12, .036, .05, 7.28);
      for (const d of [-2.07, .11, 2.29]) {
        block(ink, -.015, h - 1.28, d, .07, 1.73, 1.64);
        for (const j of [-1, 1]) block(j * side > 0 ? "#526678" : night ? "#ffac54" : "#cc8d64",
          -.056, h - 1.23, d + j * .37, .046, 1.47, .68);
        block(campus ? stone : iron, -.08, h - 2.16, d, .33, .14, 1.77);
        block(iron, -.082, h - 1, d, .075, .06, 1.62);
      }
    }
    for (const d of [-3.28, -1.02, 1.24, 3.54])
      beam(campus ? brick : teal, [x, y - .19, z + d], [x, y - 9, z + d], .17);
  }
}

function market({ box, beam, cylinder, quad }, { center: x, y, z, form }, night) {
  const bend = form === "bend";
  const base = bend ? y - .12 : y;
  const at = (u, v, d) => [x + u, base + v, z + d];
  const lantern = (p, size) => {
    const [a, b, c] = p;
    cylinder("#f97336", p, size * 2.2, size, size, undefined, night ? 2.6 : 1.48);
    for (const i of [0, 2.1]) cylinder(iron, [a, b + size * i, c], size * .21, size, size);
    beam(brass, [a, b, c], [a, b - .23, c], .025);
  };
  for (const side of [-1, 1]) {
    const u = bend ? side * 3.3 : side * 2.74, d = bend ? -5.96 : -2.43;
    const h = bend ? 2.72 - side * 1.11 : 3.74 + side * .39;
    const block = (c, a, b, k, w, height, depth) => box(c, at(u + a, h + b, d + k), [w, height, depth]);
    block(side < 0 ? brick : teal, 0, -5.5, -1, 3.47, 11, 2);
    for (let row = 0; row < 4; row++) {
      const v = -row * 2.48;
      block(iron, 0, v - 1.25, .05, 2.98, 1.46, .17);
      for (let j = -2; j <= 2; j++) {
        block((j + row) % 3 ? "#fdad5c" : "#92523e", j * .55, v - 1.23, .15, .49, 1.24, .055);
        block(wood, j * .55, v - 1.07, .19, .56, .064, .07);
      }
      block(wood, 0, v - 2.11, .23, 3.49, .15, .65);
      for (const s of [-1, 1]) block(wood, s * 1.6, v - 1.18, .12, .12, 2.5, .33);
      block(iron, 0, v, .23, 3.78, .18, 1.37);
      for (let j = -7; j <= 7; j++)
        beam(j % 2 ? teal : iron, at(u + j * .25, h + v + .32, d - .41), at(u + j * .25, h + v - .12, d + .98), .217);
    }
    lantern(at(u - side * 1.36, h - .96, d + .79), .21);
    if (!bend) {
      for (let j = 0; j < 4; j++) {
        const a = u - 1.6 + j * .8;
        const P = (t, f) => at(a + .8 * t, 2.69 - .52 * f, d + .21 + 1.16 * f);
        quad(j % 2 ? "#cb523c" : "#f9c480", [P(0, 0), P(1, 0), P(1, 1), P(0, 1)]);
        box(j % 2 ? "#aa3335" : stone, at(a + .4, 2.08, d + 1.37), [.8, .18, .06]);
      }
      block(wood, 0, .41 - h, .49, 2.95, .86, .8);
      block(brass, 0, .89 - h, .49, 3.05, .12, .93);
      for (let j = -4; j <= 4; j++) cylinder(j % 2 ? stone : "#c16948", at(u + .29 * j, .94, d + .59), .16, .08, .15);
    }
  }
  if (bend) {
    const u = -2.56;
    for (const k of [0, .64]) {
      beam(teal, at(u + k, -7, -.6), at(u + k, 3.51, -.6), .12);
      lantern(at(u + k, 2.56 - k, -.36), .19);
      beam(wood, at(u + k, 3.52, -.6), at(u + k, 3.52, -.29), .09);
      beam(iron, at(u + k, 3.52, -.36), at(u + k, 2.67 - k, -.36), .025);
    }
  } else {
    for (const d of [-1.46, .05]) {
      const line = i => at(i * .42, 3.04 + i * i * .014, d);
      for (let i = -8; i < 8; i++) {
        beam(iron, line(i), line(i + 1), .023);
        if (i % 3 === 0) {
          const [a, b, c] = line(i);
          lantern([a, b - .42, c], .17);
        }
      }
    }
  }
}

function transmitter({ cylinder, box, beam }, { center: x, y, z }) {
  const p = (t, h, r) => [x + r * Math.cos(t), y + h, z - .74 + r * Math.sin(t)];
  cylinder(iron, p(0, -9, 0), 14, .99, .64, undefined, 1, 24);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    beam(i % 3 ? teal : brass, p(a, -6, .98), p(a, 4.23, .69), .07);
    for (const h of [-3.68, 2.45])
      beam(i % 4 ? "#ff9e45" : "#ffe59d", p(a, h, .87), p(a, h + .78, .87), .157, undefined, 1.4);
  }
  for (const h of [-5.11, -3.75, -2.94, -1.5, .2, 2.38, 3.22, 3.55]) {
    cylinder(teal, p(0, h, 0), .15, 1.12, 1.1, undefined, 1, 32);
    cylinder(brass, p(0, h + .13, 0), .046, 1.14, 1.14, undefined, 1, 32);
  }
  for (let i = 0; i <= 14; i++) {
    const angle = (0.93 - .86 * i / 14) * Math.PI;
    const h = i * 2.04 / 14 - 1.4;
    beam(iron, p(angle, h - .6, .86), p(angle, h, 2.94), .12);
  }
  for (const side of [-1, 1]) {
    const mast = x + side * 2.68;
    for (const d of [-.18, .18])
      beam(iron, [mast + d, y - 7, z - 2], [mast + d, y + 5.81, z - 2], .099);
    for (let j = -7; j < 6; j++) {
      beam(teal, [mast - .18, y + j, z - 2], [mast + .18, y + j + .6, z - 2], .069);
      beam(teal, [mast + .18, y + j + .6, z - 2], [mast - .18, y + j + 1, z - 2], .069);
    }
    box("#ff5642", [mast, y + 3.62, z - 1.88], [.45, .15, .27], undefined, 1.62);
  }
}

function quadGarden({ box, rock, cylinder }, [x, y, z], night) {
  const at = (u, h, d) => [x + u, y + h, z + d];
  box("#72854d", at(0, -.64, 0), [44, 1.13, 24]);
  for (const s of [-1, 1]) {
    box("#cca06c", at(0, -.08, s * 2.27), [10.4, .1, .8]);
    box("#c79363", at(s * 3.82, -.08, 0), [.8, .1, 4.1]);
    const bed = s * 4.16;
    box(wood, at(bed, .006, 0), [.65, .107, 4.12]);
    for (const side of [-1, 1]) box(stone, at(bed + side * .32, .067, 0), [.065, .195, 4.25]);
    for (const end of [-2.08, 2.08]) box(stone, at(bed, .067, end), [.65, .195, .084]);
  }
  const pool = (color, h, depth, r, r2 = r) => cylinder(color, at(0, h, 0), depth, r, r2, undefined, 1, 36);
  pool(wood, -.11, .37, 1.76, 1.86);
  pool(stone, .26, .09, 1.93);
  pool(night ? "#305772" : "#449c9c", .35, .013, 1.8);
  pool(stone, .35, .29, .42, .27);
  pool("#c58456", .64, .15, .28, .66);
  pool(brass, .79, .05, .69);
  for (let i = 0; i < 19; i++) {
    const u = Math.cos(i * 2.47), v = Math.sin(i * 2.47), r = 1 + (i % 3) * .24;
    cylinder(i % 2 ? "#82a950" : "#5f8745", at(r * u, .37, r * v), .014, .2, .22);
    if (i % 3) rock("#f59b8f", at(r * u, .41, r * v), [.097, .09, .104]);
  }
}

function school(kit, link, night) {
  const { box, beam, cylinder, quad } = kit;
  const { center, wing, form, ends, halfSpan, z } = link;
  quadGarden(kit, link.garden, night);
  if (link.overlook) {
    const [x, h, d] = link.garden;
    for (const side of [-1, 1]) {
      const at = (u, v, w) => [x + side * u, h + v, d + w];
      box(brick, at(10.4, 2.32, -6.7), [11, 4.84, .51]);
      box(teal, at(10.4, 4.72, -6.7), [11.3, .24, .94]);
      for (const v of [.14, 2.27, 4.49]) box(stone, at(10.4, v, -6.44), [11.11, .13, .32]);
      for (let i = 0; i < 7; i++) {
        const u = 5.8 + i * 1.48;
        for (const v of [1.27, 3.43]) {
          box(wood, at(u, v, -6.37), [1.15, 1.59, .16]);
          box(night ? "#ffaf63" : "#739caa", at(u, v, -6.26), [.97, 1.44, .1]);
          box(wood, at(u, v, -6.19), [.06, 1.44, .072]);
          box(wood, at(u, v + .23, -6.19), [1, .06, .072]);
          box(stone, at(u, v - .84, -6.26), [1.24, .12, .36]);
        }
        beam(teal, at(7.4, 0, -5.9 + i * 1.48), at(7.4, 3.48, -5.9 + i * 1.48), .15);
      }
      box(teal, at(6.31, 3.51, -.9), [2.89, .21, 11.02]);
      box(brass, at(4.86, 3.46, -.9), [.05, .07, 11.02]);
    }
  }
  if (form === "stair") {
    for (const { a, b } of link.decks) {
      for (const s of [-1, 1]) {
        const under = p => [p[0], p[1] - .29, p[2] + s * 1.09];
        beam(wood, under(a), under(b), .2);
      }
    }
    for (const [x, y, d] of [ends[9], ends[15], ends[19], ends[26]]) {
      const h = ends[0][1] - .21;
      box(wood, [x, (h + y) / 2 - .13, d + 1.06], [.22, y - h, .23]);
      box(brass, [x, y - .43, d + 1.06], [.3, .09, .3]);
    }
    box(stone, [center, ends[0][1] - .12, z], [halfSpan * 2, .22, 2.9]);
  }

  const conservatory = form === "east" || form === "garden";
  const trim = conservatory ? teal : "#8d283c";
  const span = wing ? 5.8 : halfSpan;
  const bays = wing ? 4 : link.overlook ? 5 : 1;
  const at = (u, h, d) => wing
    ? [center + wing * (7.1 + d), ends[0][1] + h, z + u]
    : [center + u, ends[0][1] + h, z + d];
  const course = (color, h, d, depth, height) => {
    const w = 2 * span + .13;
    box(color, at(0, h, d), wing ? [depth, height, w] : [w, height, depth]);
  };
  if (form === "stair") {
    course(iron, 3.36, -.83, 1.58, .16);
    course(trim, 3.47, -.83, 1.74, .14);
    course(brass, 3.34, .06, .04, .055);
  } else {
    course(iron, 3.36, .06, 3.4, .16);
    course(trim, 3.47, .06, 3.62, .14);
    course(brass, 3.34, 1.75, .04, .055);
  }
  const width = 2 * span / bays;
  for (let j = 0; j <= bays; j++) {
    const u = -span + j * width;
    if (!wing || j === 2) {
      const stonework = wing ? -1.48 : -1.56;
      cylinder(trim, at(u, -.1, stonework), 3.42, .152, .124);
      for (const h of [0, .19, 2.21, 2.43, 3.15])
        cylinder(h === 2.21 ? brass : stone, at(u, h, stonework), .126, .234, .21);
    }
    if (wing && (j === 1 || j === 3)) {
      beam(trim, at(u, 2.33, -1.49), at(u, 3.3, -1.49), .15);
      cylinder(brass, at(u, 2.26, -1.49), .13, .075, .14);
      beam(trim, at(0, 1.67, -1.49), at(u * .49, 3.22, -1.49), .11);
    }
    if (j === bays) break;
    if (wing && (j === 0 || j === bays - 1)) continue;
    const arc = (i, edge) => {
      const a = i * Math.PI / 12;
      return at(u + width * (.5 + .5 * Math.cos(a)), 2.34 + .72 * Math.sin(a) + edge, -1.49);
    };
    for (let i = 0; i < 12; i++) {
      quad(i % 2 ? "#efc797" : stone, [arc(i, 0), arc(i + 1, 0), arc(i + 1, .19), arc(i, .19)]);
      beam(trim, arc(i, 0), arc(i + 1, 0), .08);
    }
    const mid = u + width / 2;
    beam(trim, at(mid, 3.24, -1.54), at(mid, 3.24, form === "stair" ? .04 : 1.65), .12);
    beam(iron, at(mid, 3.27, -.75), at(mid, 2.87, -.75), .032);
    cylinder("#ffd78a", at(mid, 2.58, -.75), .3, .18, .09, undefined, night ? 2 : 1.2);
    cylinder(brass, at(mid, 2.55, -.75), .045, .19, .19);
  }
  if (wing) {
    course(brick, 2.2, -14.14, .31, 4.58);
    course(teal, 4.45, -14.14, .71, .23);
    for (let j = -3; j <= 3; j++) {
      const u = 1.43 * j;
      box(wood, at(u, 2.12, -13.89), [.16, 2.71, 1.22]);
      box(night ? "#f39858" : "#6899a3", at(u, 2.12, -13.78), [.1, 2.55, 1.07]);
      box(wood, at(u, 2.55, -13.69), [.1, .076, 1.19]);
      box(stone, at(u, .73, -13.80), [.53, .13, 1.34]);
    }
    for (const h of [.07, .24, .81]) {
      beam(stone, at(-2.5, h, -1.84), at(2.5, h, -1.84), .17);
    }
    for (let j = -5; j <= 5; j++) {
      const u = j * .44;
      box(night ? "#674a61" : "#7bb3b9", at(u, .46, -1.95), [.13, .88, .43]);
      beam(wood, at(u, .13, -1.8), at(u, .9, -1.8), .063);
    }
    for (const h of [.39, .85]) beam(wood, at(-2.45, h, -1.8), at(2.45, h, -1.8), .079);
  }
}

function ramp({ beam, cylinder }, { ends }, night) {
  const span = 1.59;
  const high = 3.25;
  const prev = [];
  for (const [i, [u, v, d]] of ends.entries()) {
    const roof = (side, h) => [u, v + h, d + span * side];
    if (i % 3 === 0 || i === ends.length - 1) {
      beam(teal, roof(-1, -5.22), roof(-1, high), .099);
      beam(teal, roof(-1, high), roof(0, high + .69), .11);
      beam(teal, roof(0, high + .69), roof(1, high), .11);
      beam(brass, roof(-1, high - .64), roof(-.51, high + .22), .059);
      if (i % 6 === 0) {
        beam(iron, roof(-.81, high), roof(-.81, high - .44), .027);
        cylinder("#ffcf6c", roof(-.81, high - .76), .36, .14, .22, undefined, night ? 1.91 : 1.24);
      }
    }
    for (const j of [-1, 0, 1]) {
      const p = roof(j, high + (j ? 0 : .69));
      if (i) beam(teal, prev[j + 1], p, .115);
      prev[j + 1] = p;
    }
  }
}

function sail({ beam, quad, box }, { ends, center: x, y, z, form }) {
  const at = (u, v, d) => [x + u, y + v, z + d];
  const loft = form === "ladder";
  for (let i = -4; i <= 4; i++) {
    const d = -2.48 + .06 * Math.cos(3 * i);
    if (!loft || Math.abs(i) > 1) box(i % 2 ? "#754537" : wood, at(i * .62, 0, d), [.61, 13, .19]);
  }
  for (const s of [-1, 1]) {
    const [u, v, d] = s < 0 ? ends[0] : ends.at(-1);
    beam(wood, [u, v - 6, d - 1.59], [u, v + 4.8, d - 1.59], .21);
    beam(brass, [u, v + 4.13, d - 1.59], [x, y + 4.7, z - 1.59], .1);
    if (!loft) continue;
    const edge = (t, k) => at(s * (2.17 - k * (1.74 - .87 * Math.sin(t * 3.1))), 4.8 - t * 6.4, -1.48 + .136 * Math.sin(21 * k + t * 3));
    for (let i = 0; i < 20; i++) {
      const a = i / 20, b = (i + 1) / 20;
      for (let k = 0; k < 14; k++)
        quad(["#cb825c", "#f2c793", "#ffdb9d", "#dca06d"][k % 4],
          [edge(a, k / 14), edge(a, (k + 1) / 14), edge(b, (k + 1) / 14), edge(b, k / 14)]);
      beam(ink, edge(a, 1), edge(b, 1), .025);
    }
  }
}

export function wings(kit, link, night) {
  if (link.campus) return school(kit, link, night);
  foundations(kit, link, night);
  lowerStreet(kit, link);
  if (link.form === "ramp") ramp(kit, link, night);
  else if (link.form === "spiral") transmitter(kit, link);
  else if (link.form === "alley" || link.form === "bend") market(kit, link, night);
  else if (link.form === "ladder" || link.form === "garret") sail(kit, link);
  else if (link.form === "mirror") {
    const [x, y, z] = link.ends[0];
    kit.box(iron, [link.center, y - .164, link.z], [6.41, .31, 1.99]);
    kit.quad("#ffffff", [[x - 6.15, y, z - 1.11], [x, y, z - 1.11],
      [x, y, z + 1.11], [x - 6.15, y, z + 1.11]], [[-1, -2], [-1, -1], [1, -1], [1, -2]], 1, 30);
  }
}
