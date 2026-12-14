const iron = "#283448", brass = "#d59151", teal = "#316268", wood = "#623634";
const brick = "#a65943", stone = "#ddad79", ink = "#281f31";

function foundations({ box, beam }, link, night) {
  const { form, campus, ends } = link;
  const wall = campus ? "#813f3d" : "#284556";
  for (const side of [-1, 1]) {
    const [x, y, z] = side < 0 ? ends[0] : ends.at(-1);
    if (form === "mirror" && side < 0) continue;
    const block = (c, u, v, d, w, h, depth) => box(c, [x + u * side, y + v, z + d], [w, h, depth]);
    block(wall, 5.2, -5, .14, 10.38, 9.95, 7.15);
    block(campus ? stone : iron, 5.2, -.13, .14, 10.43, .24, 7.18);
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
    for (let i = -6; i <= 6; i++) {
      const p = at(-1.74, 1.44 - i * .22, i * .6 - 1.6);
      box(wood, [p[0], p[1] - 4.3, p[2]], [1.63, 7.95, .64]);
      box("#b86540", [p[0], p[1] - .29, p[2]], [1.86, .17, .6]);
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

function school({ beam, box, quad, cylinder, rock }, link, night) {
  const { center: x, y, z, form, ends } = link;
  const point = (u, h, d) => [x + u, y + h, z + d];
  const [l, , back] = ends[0];
  function arch(u, v, d, radius) {
    const arc = (i, r) => [u + r * Math.cos(i * Math.PI / 18), v + r * Math.sin(i * Math.PI / 18), d];
    for (let i = 0; i < 18; i++) {
      const outer = radius + (i === 8 || i === 9 ? .27 : .21);
      quad(i % 2 ? "#f0c290" : stone, [arc(i, radius), arc(i + 1, radius), arc(i + 1, outer), arc(i, outer)]);
      beam(brick, arc(i, radius - .05), arc(i + 1, radius - .05), .12);
    }
    for (const s of [-1, 1]) {
      box(brick, [u + s * radius, v - 3, d - .1], [.25, 6, .38]);
      for (const h of [0, -.21, -1.51]) box(stone, [u + s * radius, v + h, d], [.38, .119, .54]);
    }
  }
  if (form === "garden") {
    box("#48684c", point(0, -3.17, -.3), [8.4, 6, 9.36]);
    cylinder("#846247", point(0, -.17, -1.65), .3, 1.91, 2.18, undefined, 1, 42);
    cylinder("#3e8a8a", point(0, .132, -1.65), .018, 1.96, 1.96, undefined, 1, 42);
    for (let i = 0; i < 19; i++) {
      const u = 1.76 * Math.cos(i * 2.47), d = -1.65 + 1.53 * Math.sin(i * 3.37);
      cylinder(i % 2 ? "#5c954e" : "#94af51", point(u, .16 + .001 * i, d), .012, .21, .2);
      if (i % 3) rock("#fcafaa", point(u, .21, d), [.093, .081, .106]);
    }
    for (const s of [-1, 1]) {
      const u = 2.23 * s;
      beam(wood, point(u, 0, -3), point(u, 3.04, -3.2), .32);
      for (let j = 0; j < 11; j++) {
        const dx = 1.72 * Math.sin(j * 1.72), h = 3.4 + .71 * Math.cos(j * 1.39);
        beam(wood, point(u, 1.48, -3.1), point(u + dx, h, -3.2 + .5 * Math.sin(j)), .098);
        rock(["#658445", "#407550", "#a1a343"][j % 3], point(u + dx, h, -3.2 + .5 * Math.sin(j)), [.92, .6, .89], undefined, 1, j);
      }
    }
    for (let i = -13; i <= 13; i++) {
      const t = i / 13, u = 3.22 * t, d = 2.43 + .61 * Math.cos(t * Math.PI);
      rock(i % 2 ? "#487451" : "#9ca74c", point(u, .036, d), [.43, .26, .35]);
      for (let k = 0; k < 3; k++)
        rock(["#ee987a", "#e5bd51", "#edb7d1"][k], point(u + k * .092, .21 + k * .07, d - .13 * k), [.091, .084, .083]);
    }
    return;
  }
  if (form === "arch") {
    box(brick, point(0, -3, 0), [4.2, 5.96, 6.3]);
    arch(x, y + 2.28, z - 1.54, 1.21);
    box(wood, point(0, 3.78, -1.5), [3.4, .27, 1.43]);
    for (const s of [-1, 1]) {
      beam(iron, point(s * 1.2, 3.7, -1.53), point(s * 1.2, 2.15, -1.53), .04);
      cylinder("#ffcd67", point(s * 1.2, 1.81, -1.5), .39, .16, .19, undefined, night ? 2.1 : 1.4);
    }
    return;
  }
  if (form === "viaduct") {
    for (let i = 0; i + 1 < ends.length; i++) {
      const a = ends[i], b = ends[i + 1];
      const under = (p, h) => [p[0], p[1] - h, p[2] + .53];
      beam(iron, under(a, 1.26), under(b, 1.26), .13);
      beam("#9b3942", under(a, i % 2 ? .34 : 1.26), under(b, i % 2 ? 1.26 : .34), .129);
      if (i % 5 === 0) {
        beam(teal, under(a, 1.2), under(a, 10), .28);
        box(brass, under(a, 1.36), [.52, .24, .52]);
      }
    }
  } else if (form === "arcade") {
    for (const i of [1, 7, 11, 17, 23]) {
      const [u, v, d] = ends[i];
      box(brick, [u, v - 4.76, d], [.68, 8.83, 1.83]);
      box(stone, [u, v - .5, d], [.92, .3, 2.13]);
    }
    for (let i = 0; i < 3; i++) arch(l + 7.28 + i * 2.42, y - 1, back + 8.78, 1.19);
  } else {
    const span = form === "ramp" ? 1.59 : 1.26;
    const high = form === "ramp" ? 3.25 : 3.86;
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
  foundations(kit, link, night);
  if (link.campus || link.form === "ramp") school(kit, link, night);
  else if (link.form === "spiral") transmitter(kit, link);
  else if (link.form === "alley" || link.form === "bend") market(kit, link, night);
  else if (link.form === "ladder" || link.form === "garret") sail(kit, link);
  else if (link.form === "mirror") {
    const [x, y, z] = link.ends[0];
    for (let i = 0; i < 16; i++)
      kit.box(i % 2 ? "#465965" : "#404e61", [x - .2 - i * .38, y - .052, z], [.386, .1, 2.19]);
  }
}
