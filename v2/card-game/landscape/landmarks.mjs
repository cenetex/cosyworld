import { spiral } from "./spiral.mjs";
import { theban } from "../shore-materials.mjs";
import { birch } from "./groves.mjs";
import { trailDistance } from "./valley.mjs";

const oak = "#684331",
  iron = "#393940",
  granite = "#85827b",
  shale = "#606670",
  moss = "#4c772a",
  spray = "#eefcff";

function lantern({ box, beam, cylinder }, [x, y, z], night) {
  box(oak, [x - 0.37, y - 0.84, z], [0.13, 2.77, 0.13]);
  beam(oak, [x - 0.48, y + 0.42, z], [x + 0.14, y + 0.42, z], 0.12);
  box(iron, [x, y + 0.26, z], [0.045, 0.36, 0.045]);
  cylinder(
    night ? "#ffbc4f" : "#ffce75",
    [x, y - 0.16, z],
    0.32,
    0.115,
    0.13,
    undefined,
    night ? 2.47 : 1.16,
    6,
  );
  cylinder(iron, [x, y + 0.15, z], 0.11, 0.2, 0.046);
  box(iron, [x, y - 0.17, z], [0.27, 0.056, 0.27]);
  for (const [u, w] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    beam(iron, [x + 0.13 * (u + w), y - 0.31, z + 0.13 * (w - u)], [x + 0.08 * (u + w), y + 0.03, z + 0.08 * (w - u)], 0.018);
    beam(iron, [x + 0.06 * u, y + 0.5 + 0.06 * w, z], [x - 0.06 * w, y + 0.5 + 0.06 * u, z], 0.016);
  }
}

function arch({ box, quad, rock }, field) {
  for (const side of [-1, 1]) {
    const x = -13 + side * 2.26;
    for (let j = 0; j < 5; j++)
      box(
        j === 4 ? shale : granite,
        [x, 0.43 + j * 0.42, -0.94],
        [j === 4 ? 0.9 : 0.71, 0.41, 0.93],
        undefined,
        1 + 0.14 * Math.cos(j),
      );
    for (let j = 0; j < 13; j++)
      rock(
        moss,
        [x + 0.25 * Math.sin(2 * j), 2.72 - j * 0.12, -0.46],
        [0.39, 0.34, 0.32],
        undefined,
        0.8 + 0.3 * Math.sin(j),
      );
  }
  const point = (i, r, d) => [
    -13 + r * Math.cos(i),
    2.31 + r * 0.8 * Math.sin(i),
    d,
  ];
  for (let k = 0; k < 13; k++) {
    const a = (k * Math.PI) / 13,
      b = a + Math.PI / 13 - 0.005,
      r = k === 6 ? 2.82 : 2.61;
    const face = (d) => [
      point(a, 1.9, d),
      point(b, 1.9, d),
      point(b, r, d),
      point(a, r, d),
    ];
    const front = face(-0.48),
      back = face(-1.4);
    quad(
      k === 6 ? "#c2b88e" : granite,
      front,
      undefined,
      1 + 0.12 * Math.sin(k * 3),
    );
    quad(shale, back);
    for (let j = 0; j < 4; j++)
      quad(shale, [front[j], front[(j + 1) % 4], back[(j + 1) % 4], back[j]]);
  }
  for (let j = 0; j < 7; j++) {
    const x = -20.7 + j * 0.65,
      z = -8.3;
    rock(
      j % 2 ? shale : granite,
      [x, field.surface(x, z).y + 0.78, z],
      [2.05, 4.9 + Math.sin(j), 2],
    );
  }
  for (let j = 0; j < 13; j++) {
    const x = -19.5 + 0.107 * j,
      h = 3 + 0.16 * Math.cos(j);
    quad(
      j % 3 ? "#93dfe5" : "#ddfbff",
      [
        [x, h, -7.93],
        [x + 0.13, h, -7.93],
        [x + 0.13, 0, -6.93],
        [x, 0, -6.93],
      ],
      undefined,
      [0.76, 0.82, 1.1, 1.23],
    );
    rock("#b2ecee", [x, 0.04, -6.91], [0.42, 0.37, 0.5]);
  }
  for (let j = 0; j < 6; j++) {
    const x = -19.6 + 0.3 * j,
      h = 0.42 + 0.14 * Math.sin(j * 2.3),
      s = 0.24 + 0.05 * Math.cos(j);
    for (const t of [-1, 1])
      quad(
        j % 2 ? spray : "#d3f4f7",
        [
          [x - s, 0.02, -6.75 - t * s],
          [x + s, 0.02, -6.75 + t * s],
          [x + 0.7 * s, h, -6.75 + 0.7 * t * s],
          [x - 0.7 * s, h, -6.75 - 0.7 * t * s],
        ],
        undefined,
        [1.18, 1.18, 1.32, 1.32],
      );
    rock(j % 2 ? moss : shale, [x + 0.08, 3.12 + 0.07 * Math.sin(j), -7.86], [0.36, 0.27, 0.42], undefined, 0.85 + 0.2 * Math.cos(j * 1.7));
  }
}

function boat({ quad, box, beam }) {
  const sections = [
    [-1.39, 0.08, 0.44],
    [-0.9, 0.43, 0.34],
    [0.5, 0.47, 0.29],
    [1.21, 0.29, 0.35],
  ];
  const at = ([u, w, h], side, top) => [
    11.4 + u,
    top ? h : -0.04,
    -2.75 + w * side * (top ? 1 : 0.63),
  ];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    for (const sign of [-1, 1]) {
      quad(oak, [
        at(a, sign, 0),
        at(b, sign, 0),
        at(b, sign, 1),
        at(a, sign, 1),
      ]);
      beam("#b77e4b", at(a, sign, 1), at(b, sign, 1), 0.069);
    }
    quad(
      "#bd905e",
      [at(a, -1, 0), at(b, -1, 0), at(b, 1, 0), at(a, 1, 0)].map(([x, , z]) => [
        x,
        0.08,
        z,
      ]),
    );
  }
  for (const a of [sections[0], sections.at(-1)])
    quad(oak, [at(a, -1, 0), at(a, 1, 0), at(a, 1, 1), at(a, -1, 1)]);
  for (const x of [10.94, 11.77])
    box("#a67148", [x, 0.26, -2.75], [0.22, 0.09, 0.89]);
  box(oak, [13.13, 0.36, -2.62], [0.15, 1.02, 0.15]);
  beam("#d5be87", [12.6, 0.37, -2.66], [13.13, 0.77, -2.62], 0.035);
}

function flowerBed({ quad }, field, cx, cz, radius, palette) {
  for (let i = 0; i < 48; i++) {
    const [u, v] = spiral(i / 48);
    const x = cx + radius * u, z = cz + radius * v;
    const y = field.surface(x, z).y;
    const size = .1 + .05 * Math.cos(i * 5);
    const h = y + .15 + size;
    quad(i % 3 ? "#678638" : "#8bb33e", [
      [x, y - .08, z], [x - .13, h - .09, z], [x, h, z], [x + .15, h - .13, z],
    ]);
    for (const d of [-1, 1]) {
      quad(palette[i % palette.length], [
        [x, h - .05, z + .01], [x + d * size, h, z],
        [x + d * size * .68, h + size, z], [x, h + .04, z + .06],
      ]);
    }
  }
}

function teaTable({ box, cylinder }, x, z) {
  const y = .38;
  for (const u of [-.57, .57])
    box(oak, [x + u, y + .32, z], [.1, .68, .52]);
  box("#ab693d", [x, y + .67, z], [1.6, .12, .73]);
  box("#f06c42", [x + .16, y + .74, z], [.54, .022, .75]);
  box("#bc4338", [x + .16, y + .61, z + .37], [.54, .27, .024]);
  cylinder("#35738a", [x + .15, y + .75, z], .26, .19, .13, undefined, 1, 8);
  cylinder("#f7c052", [x + .15, y + 1.01, z], .055, .15, .07);
  for (const u of [-.48, -.22, .54]) {
    cylinder("#fff1ce", [x + u, y + .74, z + .11], .12, .065, .096);
    cylinder("#8d3726", [x + u, y + .86, z + .11], .01, .076, .076);
  }
}

// The cottage walk crosses the drain, so everything underfoot lies flat.
function gardenDrain({ quad, rock, cylinder }, field, running) {
  const course = (t) => [-21.6 + 8.4 * t, 26.35 + 0.34 * Math.sin(t * 7.1)];
  const on = (x, z, up) => [x, field.surface(x, z).y + up, z];
  const strip = (a, b, color, up, left, right, light) => {
    const [ax, az] = course(a), [bx, bz] = course(b);
    quad(color, [
      on(ax, az - left, up), on(bx, bz - right, up),
      on(bx, bz + right, up), on(ax, az + left, up),
    ], undefined, light);
  };
  const jam = 0.67;
  const half = (t) => !running && t > 0.2 && t < jam
    ? 0.36 + 0.66 * Math.sin((Math.PI / 2) * ((t - 0.2) / (jam - 0.2)))
    : 0.36;
  for (let i = 0; i < 28; i++) {
    const a = i / 28, b = (i + 1) / 28, wet = running || a < jam;
    // Standing water is murky; running water is bright.
    const water = running ? ["#4fb7cf", "#7ad3dc"] : ["#4d7a6c", "#618a74"];
    strip(a, b, wet ? water[Number(i % 3 === 0)] : "#4a3426", 0.004, half(a), half(b), wet ? 1.05 : 0.9);
    for (const side of [-1, 1]) {
      const [x, z] = course(a), [u, v] = course(b);
      quad("#4b3b2a", [
        on(x, z + side * half(a), 0.0045), on(u, v + side * half(b), 0.0045),
        on(u, v + side * (half(b) + 0.13), 0.0045), on(x, z + side * (half(a) + 0.13), 0.0045),
      ]);
    }
    if (wet && (running ? i % 2 : i % 5 === 1))
      strip(a, a + 0.022, "#e2fbff", 0.0055, 0.05, 0.05, 1.3);
    for (const side of [-1, 1]) {
      const [x, z] = course((a + b) / 2);
      const edge = z + side * 0.44;
      if (trailDistance(x, edge) > 1.4)
        rock(i % 2 ? granite : shale, on(x, edge, 0.05), [0.29, 0.2, 0.2], undefined, 0.9 + 0.16 * Math.sin(i * 2.3 + side), i);
    }
  }
  // Leaves and fallen twigs: packed across the channel, or raked onto the bank.
  const [jx, jz] = course(jam);
  const [hx, hz] = running ? [jx + 0.8, jz - 0.95] : [jx, jz];
  for (let i = 0; i < 46; i++) {
    const [u, v] = spiral(i / 46);
    rock(
      ["#a9672b", "#7a5a24", "#c48a32", "#5d4a22"][i % 4],
      on(hx + 0.55 * u, hz + 0.6 * v, 0.09 + 0.46 * (1 - Math.hypot(u, v)) + 0.02 * (i % 3)),
      [0.31, 0.13, 0.23],
      undefined,
      1.1,
      i * 2.4,
    );
  }
  for (const [u, v, w] of [[-0.5, 0.4, 0.3], [-0.3, -0.45, -0.2], [0.1, 0.5, -0.4]]) {
    const a = on(hx + u, hz + v, 0.22), b = on(hx - u * 0.4, hz - v + w, 0.4);
    quad(oak, [a, b, [b[0] + 0.08, b[1], b[2]], [a[0] + 0.08, a[1], a[2]]]);
  }
  // Stepping stones carry the cottage path over the drain.
  [[-17.95, 27.85], [-18.55, 27.35], [-19.05, 26.8], [-19.35, 26.2], [-19.85, 25.65], [-20.45, 25.2]].forEach(([x, z], i) =>
    cylinder(i % 2 ? "#bcb7a8" : "#a39e93", on(x, z, 0), 0.0065, 0.36, 0.33, undefined, 1, 7));
  if (!running)
    for (const [x, z] of [[-19.05, 26.8], [-19.35, 26.2]])
      quad("#8ad6de", [on(x - 0.45, z - 0.1, 0.0068), on(x + 0.4, z - 0.22, 0.0068), on(x + 0.45, z + 0.12, 0.0068), on(x - 0.3, z + 0.22, 0.0068)], undefined, 1.1);
}

// A wolf's prints up the trail: flat, dark by day and pale under the moon.
function pawprints({ quad }, field, night) {
  const color = night ? "#8d9fd8" : "#4a2f1f";
  const blot = (x, z, w, d) => {
    const at = (u, v) => [x + u * w, field.surface(x + u * w, z + v * d).y + 0.005, z + v * d];
    const rim = [[0, -1], [0.87, -0.5], [0.87, 0.5], [0, 1], [-0.87, 0.5], [-0.87, -0.5]].map(([u, v]) => at(u, v));
    for (const i of [0, 2, 4]) quad(color, [at(0, 0), rim[i], rim[i + 1], rim[(i + 2) % 6]], undefined, night ? 1.15 : 1);
  };
  const walk = [[-0.9, 27.6], [-0.35, 26.4], [0.45, 25.4], [1, 24.2], [1.05, 22.8], [0.75, 21.4], [0.55, 20], [1, 18.6]];
  for (let i = 1; i < walk.length; i++) {
    const [ax, az] = walk[i - 1], [bx, bz] = walk[i];
    for (let j = 0; j < 2; j++) {
      const x = ax + ((bx - ax) * j) / 2 + (j ? 0.2 : -0.2), z = az + ((bz - az) * j) / 2;
      blot(x, z + 0.04, 0.13, 0.11);
      for (const [u, v] of [[-0.15, -0.09], [-0.055, -0.17], [0.055, -0.17], [0.15, -0.09]])
        blot(x + u, z + v, 0.043, 0.052);
    }
  }
}

export function landmarks(kit, { field }, { seen, lights, night, drained }) {
  const known = (key) => seen.includes("wilderness-" + key);
  for (const light of lights) lantern(kit, light, night);
  if (known("mossy-crossroads")) {
    for (const sign of [-1, 1]) {
      const y = 1.54 + sign * 0.16;
      const x = -2.16;
      const wood = { ...theban.oak, color: sign > 0 ? "#427b78" : "#a55432" };
      kit.box(wood, [x, y, 9.05], [0.89, 0.233, 0.09]);
      const at = (u, v) => [x + sign * u, y + v, 9.103];
      for (const k of [-0.25, 0.15, 0.28])
        for (const h of [-0.07, 0.07])
          kit.quad("#ffe29e", [at(k, h), at(k + 0.065, 0), at(k + 0.11, 0), at(k + 0.045, h)]);
      kit.quad("#f9ca71", [at(-0.067, 0), at(0, 0.084), at(0.067, 0), at(0, -0.084)]);
      const point = [x + 0.64 * sign, y, 9.05];
      kit.quad(wood, [
        [x + 0.44 * sign, y + 0.127, 9.05],
        point,
        point,
        [x + 0.44 * sign, y - 0.127, 9.05],
      ]);
    }
  }
  if (known("sunken-archway")) arch(kit, field);
  if (known("mirror-tarn")) boat(kit);
  if (seen.includes("forest-trail")) pawprints(kit, field, night);
  if (seen.includes("forest-garden")) {
    gardenDrain(kit, field, drained);
    teaTable(kit, -17.92, 23.32);
    flowerBed(kit, field, -14.9, 22.8, 1.56, ["#ff9658", "#ffe582", "#ff7963"]);
  }
  if (known("blossom-meadow")) {
    flowerBed(kit, field, 4.86, 4.49, 1.31, ["#ff6883", "#f69ec3", "#fff4d4"]);
    for (let i = 0; i < 8; i++) {
      const x = 4.58 + 0.48 * i,
        z = 3.72 + 0.19 * Math.sin(i * 0.6);
      for (let j = 0; j < 2; j++)
        kit.rock(
          j ? granite : shale,
          [x + j * 0.16, field.surface(x, z).y + j * 0.19, z],
          [0.48, 0.34, 0.48],
          undefined,
          1 + (i % 3) * 0.1,
          i,
        );
    }
  }
  if (known("whispering-glade")) {
    flowerBed(kit, field, -1.05, -.83, 1.32, ["#b9ccff", "#fff5b3", "#aa93ed"]);
    for (const x of [-4.3, -3.1, 3.12, 3.84]) {
      const z = -1.83 + Math.sin(x);
      const y = field.surface(x, z).y;
      birch(kit, x, y, z);
    }
    for (let i = 0; i < 9; i++) {
      const x = 1.96 + 0.58 * Math.cos(i * 0.698),
        z = -0.8 + 0.44 * Math.sin(i * 0.698);
      kit.rock(
        granite,
        [x, field.surface(x, z).y + 0.08, z],
        [0.37, 0.31, 0.35],
      );
    }
  }
  if (known("cairn-pass")) {
    for (let i = 0; i < 6; i++) {
      const w = 1.07 - i * 0.123;
      kit.rock(
        granite,
        [13.32, field.surface(13.32, -16.1).y + i * 0.227, -16.1],
        [w, 0.39, w],
        undefined,
        1,
        i,
      );
    }
  }
  if (known("highland-monolith")) {
    const x = -15.23,
      z = -27.2;
    const foot = field.surface(x, z).y;
    kit.rock(shale, [x, foot + 1.49, z], [1.73, 5.28, 1.41]);
    const carving = (i) => {
      const [u, v] = spiral(i / 48);
      return [x + .48 * u, foot + 2.12 + .48 * v, z + .77];
    };
    for (let i = 0; i < 48; i++)
      kit.beam("#ffcf75", carving(i), carving(i + 1), .033);
  }
}
