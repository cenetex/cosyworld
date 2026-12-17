const ink = "#211c31",
  paper = "#fff1cf",
  gold = "#edb050",
  bone = "#ede0bf",
  moss = "#697337";
const sides = [-1, 1];
const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
const coats = {
  skull: ["#584641", "#8b6f55", "#372e39", "#ead3b5"],
  whiskerwind: ["#e78231", "#ffbc53", "#a9562d", "#fff2d0"],
  badger: ["#666471", "#817d80", "#282337", "#efe5d0"],
  "wilderness-briar-boar": ["#4c3836", "#79523c", "#322632", "#ac7962"],
  "wilderness-frost-stalker": ["#92beda", "#cce6e5", "#467199", "#f1ffff"],
};
function eye({ oval, line }, [x, y, z], r, s, sleep, iris = gold) {
  const tilt = [0, 0.45 * s, 0.17 * s];
  if (!sleep) {
    oval([x, y, z], [r * 1.1, r, 0.7 * r], ink, tilt, 12);
    oval([x + 0.16 * r * s, y, z + 0.28 * r], [0.76 * r, 0.78 * r, 0.6 * r], iris, tilt, 12);
    oval([x + 0.23 * r * s, y, z + 0.6 * r], [0.41 * r, 0.64 * r, 0.39 * r], ink, tilt, 10);
    oval([x + 0.04 * r * s, y + 0.36 * r, z + 0.95 * r], [r * 0.19, r * 0.19, r * 0.13], paper, [], 8);
  }
  line(
    steps(8, (t) => [
      x + s * (2 * t - 1) * r * 1.26,
      y + r * ((sleep ? -0.38 : 0.77) * Math.sin(Math.PI * t) + 0.35 * t),
      z + r * (0.76 - 0.48 * t),
    ]),
    ink,
    sleep ? 3.4 : 2,
  );
}

function beast(id, g, sleep) {
  const { tube, oval, line } = g,
    [fur, warm, shadow, cream] = coats[id];
  const boar = id.endsWith("boar"),
    cat = id === "whiskerwind",
    badger = id === "badger",
    ice = id.endsWith("stalker");
  const restingHip = boar ? 0.36 : cat ? 0.296 : 0.27;
  const hip = sleep ? restingHip : badger ? 0.29 : cat ? 0.365 : 0.575;
  const h = hip + (sleep ? 0.055 : cat ? 0.53 : badger ? 0.17 : boar ? 0.02 : 0.34);
  const front = cat ? 0.21 : badger ? 0.37 : 0.485;
  const length = cat ? 0.36 : badger ? 0.51 : 0.625;
  const breadth = boar ? 0.33 : cat ? 0.235 : 0.262;
  oval(
    [0, hip, -0.048],
    [breadth, boar ? 0.36 : cat ? 0.296 : 0.27, length],
    fur,
    [cat && !sleep ? -0.53 : 0, 0, 0],
    22,
  );
  oval([0, (h + hip) * 0.5, front * 0.58], [breadth * 1.04, boar ? 0.345 : 0.289, 0.306], warm, [], 20);
  const tail = steps(21, (t) => [
    Math.sin(t * 3.6) * (0.42 + 0.06 * Math.cos(t * 4)),
    boar
      ? hip + 0.08 + Math.sin(t * 8) * 0.085
      : Math.max(0.085, hip * (1 - t * 1.95)) + (cat ? 0.32 : 0.105) * t ** 4,
    -0.38 - length * 0.78 * Math.sin(2.2 * t) + t * t * (cat || sleep ? 0.9 : 0.34),
  ]);
  tube(
    tail,
    tail.map((_, i) => (boar ? 0.021 : 0.081) * (1.15 - 0.9 * (i / 21) ** 4)),
    fur,
  );
  if (!boar) tube(tail.slice(-6), [0.083, 0.085, 0.078, 0.063, 0.04, 0.004], cream);
  for (const s of sides) {
    for (const row of [-1, 1]) {
      const a = row === 1 ? front * 0.68 : -length * 0.62,
        x = s * (sleep ? 0.198 : 0.147);
      const z = a + (sleep ? 0.199 : s * row * 0.074);
      const knee = [x, hip * 0.54, a - row * 0.077];
      const foot = [x, 0.075, z];
      tube([[x * 0.87, hip, a], knee, foot], [0.119, 0.083, 0.054], row > 0 ? fur : shadow);
      oval([x, 0.066, z + 0.047], [0.082, 0.065, 0.137], boar ? shadow : cream);
      for (let j = -1; j <= 1; j++)
        oval([x + j * 0.043, 0.049, z + 0.148], [0.027, 0.036, 0.047], boar ? ink : cream, [], 8);
    }
    for (let i = 0; i < 9; i++) {
      const v = i / 8,
        c = Math.cos(v * 2);
      const p = [s * (0.18 + 0.075 * c), hip + 0.18 - 0.21 * v, front * 0.6 - 0.34 * v];
      tube(
        [p, [p[0] + s * 0.041, p[1] - 0.055, p[2] - 0.046], [p[0] + s * 0.06, p[1] - 0.13, p[2] - 0.124]],
        [0.058, 0.05, 0.002],
        i % 3 === 0 ? shadow : warm,
        7,
      );
    }
  }
  const mask = (x, y, z) => [x, h + y, front + z];
  oval(mask(0, 0, 0), [0.242, 0.226, 0.21], fur, [0.08, 0, 0], 22);
  for (const s of sides) {
    const ear = badger ? 0.233 : boar ? 0.26 : cat ? 0.319 : 0.36;
    tube(
      [mask(0.13 * s, 0.101, -0.049), mask(0.174 * s, 0.21, -0.048), mask(0.216 * s, ear, -0.076)],
      [0.104, 0.079, badger ? 0.048 : 0.003],
      shadow,
    );
    oval(mask(0.175 * s, 0.191, 0.013), [0.045, 0.074, 0.019], badger ? cream : "#ac735f", [
      0.12,
      0,
      -0.37 * s,
    ]);
    if (badger)
      tube(
        [
          mask(0.05 * s, 0.214, 0.023),
          mask(0.105 * s, 0.11, 0.135),
          mask(0.131 * s, -0.032, 0.158),
          mask(0.088 * s, -0.076, 0.242),
        ],
        [0.053, 0.065, 0.073, 0.032],
        shadow,
      );
    for (let j = 0; j < 5; j++) {
      const y = 0.088 - j * 0.041;
      tube(
        [
          mask(0.153 * s, y, 0.058),
          mask(0.21 * s, y - 0.044, 0.091),
          mask((0.301 - j * 0.008) * s, y - 0.095 - j * 0.013, 0.042),
        ],
        [0.068, 0.046, 0.003],
        j < 2 ? warm : cream,
        8,
      );
    }
    oval(mask(s * 0.102, 0.085, 0.164), [0.095, 0.03, 0.047], badger ? shadow : warm, [
      0,
      s * 0.45,
      -s * 0.295,
    ]);
    eye(
      g,
      mask(0.107 * s, 0.028, 0.183),
      cat ? 0.045 : 0.032,
      s,
      sleep,
      ice ? "#80f5ff" : cat ? "#88be9d" : gold,
    );
    if (!boar) oval(mask(0.058 * s, -0.063, cat ? 0.163 : 0.221), [0.091, 0.077, cat ? 0.068 : 0.104], cream);
  }
  if (boar) oval(mask(0, -0.055, 0.243), [0.141, 0.098, 0.14], warm, [-0.09, 0, 0], 18);
  const snout = cat ? 0.237 : boar ? 0.402 : 0.363;
  if (!cat)
    tube(
      [mask(0, 0.12, 0.14), mask(0, 0.002, 0.221), mask(0, -0.044, 0.316)],
      [0.066, 0.087, 0.058],
      badger ? cream : fur,
    );
  oval(
    mask(0, -0.039, snout - 0.027),
    boar ? [0.119, 0.083, 0.067] : [0.061, 0.036, 0.039],
    boar ? "#975849" : ink,
  );
  for (const s of sides) {
    if (boar) {
      oval(mask(0.043 * s, -0.036, snout + 0.036), [0.019, 0.036, 0.011], ink);
      tube(
        [
          mask(0.112 * s, -0.102, 0.257),
          mask(0.161 * s, -0.065, 0.335),
          mask(0.19 * s, 0.017, 0.357),
          mask(0.178 * s, 0.084, 0.353),
        ],
        [0.043, 0.03, 0.015, 0.001],
        bone,
      );
      tube(
        steps(20, (t) => [s * 0.272 * Math.cos(t * 3.9), hip + 0.314 + 0.057 * Math.sin(t * 3.9), -0.57 + t]),
        0.018,
        moss,
      );
    } else {
      line(
        [
          mask(0, -0.071, snout),
          mask(0.03 * s, -0.094, snout - 0.016),
          mask(0.083 * s, -0.082, snout - 0.046),
        ],
        ink,
        1.7,
      );
      for (let j = 0; j < 4; j++)
        line(
          [
            mask(s * 0.081, -0.072 + j * 0.011, snout - 0.039),
            mask(0.223 * s, -0.071 + j * 0.023, snout),
            mask(0.354 * s, -0.12 + j * 0.047, snout - 0.015),
          ],
          bone,
          1.2,
        );
    }
    if (cat)
      for (let j = 0; j < 3; j++) {
        line(
          steps(38, (t) => [
            s * (0.257 + 0.156 * Math.sin(8 * t + j) + 0.08 * t),
            0.064 + t * 0.766,
            -0.41 + 0.31 * Math.cos(9 * t + j),
          ]),
          "#ffda78",
          2.1,
        );
      }
  }
  if (boar || ice)
    for (let i = 0; i < 15; i++) {
      const x = 0.11 * Math.cos(i * 2.4),
        z = 0.255 - i * 0.055;
      tube(
        [
          [x, hip + 0.208, z],
          [x * 1.4, hip + 0.342, z - 0.055],
          [x * 1.7, hip + 0.424 + Math.sin(i * 2.4) * 0.06, z - 0.152],
        ],
        [0.077, 0.046, 0.001],
        i % 2 ? warm : shadow,
        6,
      );
    }
  return mask(0, -0.096, snout);
}

function bird(id, g, sleep) {
  const { oval, tube, line } = g;
  const harpy = id.endsWith("harpy");
  const feather = harpy
    ? ["#342233", "#563736", "#895543", "#c99667"]
    : ["#12152a", "#201d39", "#39354f", "#487086"];
  const h = sleep ? 0.361 : 0.61;
  for (const s of sides) {
    tube(
      [
        [0.116 * s, h, 0],
        [0.116 * s, 0.195, -0.03],
        [0.121 * s, 0.058, 0.069],
      ],
      [0.076, 0.034, 0.019],
      feather[1],
    );
    for (let i = -1; i <= 1; i++)
      tube(
        [
          [s * 0.121, 0.058, 0.069],
          [s * 0.121 + i * 0.067, 0.027, 0.182],
          [s * 0.121 + i * 0.095, 0.003, 0.225],
        ],
        [0.021, 0.013, 0.002],
        harpy ? bone : ink,
        6,
      );
    for (let i = 0; i < 4; i++)
      tube(
        [
          [0, h - 0.105, -0.105],
          [s * i * 0.066, h - 0.187, -0.46],
          [s * i * 0.074, h - 0.29, -0.712],
        ],
        [0.054, 0.071, 0.002],
        feather[i % 3],
      );
  }
  oval([0, h, 0.018], [0.244, 0.38, 0.266], feather[1], [0.49, 0, 0]);
  const head = h + (sleep ? 0.166 : 0.398);
  oval([0, head, 0.182], [0.191, 0.197, 0.203], feather[0]);
  tube(
    [
      [0, head, 0.318],
      [0, head - 0.012, 0.449],
      [0, head - 0.065, 0.59],
    ],
    [0.084, 0.068, 0.008],
    harpy ? "#9c8262" : "#292335",
  );
  line(
    [
      [0, head + 0.077, 0.346],
      [0, head + 0.054, 0.464],
      [0, head - 0.062, 0.59],
    ],
    feather[3],
    2.7,
  );
  for (const s of sides) {
    eye(g, [s * 0.114, head + 0.036, 0.338], 0.031, s, sleep, harpy ? "#f0ae3b" : "#7eacce");
    for (let i = 0; i < 9; i++) {
      const a = i * 0.24;
      tube(
        [
          [0.138 * s, head + 0.092, 0.064],
          [0.179 * s, head + 0.08 - a * 0.093, 0.024],
          [0.255 * s, head + 0.088 - a * 0.145, -0.081],
        ],
        [0.044, 0.05, 0.002],
        feather[i % 3],
      );
    }
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        const f = 1 - row * 0.255;
        const spread = harpy && !sleep;
        const p = [s * 0.16, h + 0.132, 0.1];
        const q = spread
          ? [s * (0.48 - 0.14 * t), h + 0.41 - 0.28 * t, 0.028]
          : [s * (0.267 + 0.043 * t), h + 0.041 - 0.137 * t, 0.163 - 0.343 * t];
        const tip = spread
          ? [s * (0.2 + (0.79 - 0.39 * t) * f), h + 0.27 + (0.32 - 0.809 * t) * f, -0.127 + t * 0.217]
          : [s * (0.205 + 0.137 * f), h + 0.05 - (sleep ? 0.214 : 0.28) * t - 0.187 * f, 0.044 - t * 0.521];
        const b = q.map((v, j) => v + [s * 0.009 * row, row * 0.029, row * 0.064][j]);
        tube([p, b, tip], [0.048, 0.073, 0.003], feather[(i % 2) + row], 7);
        line([[b[0] + s * 0.051, b[1], b[2] + 0.058], tip], feather[0], 1);
      }
    for (let i = 0; i < 7; i++) {
      const x = s * i * 0.029,
        y = h + 0.112 - i * 0.016;
      tube(
        [
          [x, y + 0.22, 0.219],
          [x, y + 0.104, 0.295],
          [x, y - 0.04, 0.266],
        ],
        [0.057, 0.046, 0.003],
        feather[2 - (i % 2)],
        7,
      );
    }
  }
  return [0, head - 0.048, 0.575];
}

function serpent(g, sleep) {
  const { tube, oval, line } = g;
  const path = steps(82, (t) => {
    if (t < 0.65) {
      const a = t * 18.7;
      return [Math.sin(a) * (0.477 - 0.396 * t), 0.073 + 0.344 * t, Math.cos(a) * (0.45 - 0.346 * t)];
    }
    const v = (t - 0.65) / 0.35;
    return [
      0.24 * Math.sin(v * 5.4 - 0.27),
      0.297 + (sleep ? 0.263 : 1.006) * v,
      0.224 - 0.34 * Math.sin(Math.PI * v),
    ];
  });
  const r = path.map((_, i) => 0.042 + 0.093 * Math.sin(0.33 + (2.14 * i) / 82));
  tube(path, r, "#33736b", 18);
  tube(
    path.map(([x, y, z], i) => [x, y - 0.023, z + r[i] * 0.55]),
    r.map((rad) => rad * 0.55),
    "#9cb184",
    10,
  );
  for (let i = 4; i < 80; i += 2) {
    const [x, y, z] = path[i];
    for (const s of sides) {
      line(
        [
          [x, y - 0.035, z + r[i]],
          [x + s * r[i] * 0.78, y - 0.016, z + r[i] * 0.7],
          [x + s * r[i], y + 0.024, z],
        ],
        "#305654",
        1.44,
      );
      tube(
        [
          [x + s * 0.069, y, z],
          [x + s * 0.118, y + 0.107, z - 0.04],
        ],
        [0.038, 0.001],
        "#67a07c",
        5,
      );
    }
  }
  const [x, y, z] = path.at(-1);
  oval([x, y, z], [0.22, 0.153, 0.235], "#498e82");
  oval([x, y - 0.067, z + 0.157], [0.172, 0.085, 0.166], "#a4ae7e");
  oval([x, y - 0.01, z + 0.143], [0.176, 0.075, 0.18], "#608d71");
  for (const s of sides) {
    eye(g, [x + s * 0.109, y + 0.04, z + 0.181], 0.041, s, sleep);
    oval([x + s * 0.071, y + 0.031, z + 0.283], [0.017, 0.01, 0.026], ink);
    for (let i = 0; i < 5; i++)
      tube(
        [
          [x + s * 0.14, y + 0.037, z - 0.055],
          [x + s * 0.196, y + 0.11, z - 0.125],
          [x + s * (0.352 - 0.043 * i), y + 0.174 + 0.031 * i, z - 0.213],
        ],
        [0.064, 0.052, 0.001],
        i % 2 ? "#437976" : "#659f92",
      );
  }
  return [x, y - 0.068, z + 0.313];
}

function grove(id, g, sleep) {
  const { tube, oval, ring, line } = g;
  const tree = id === "oak";
  const bark = tree ? "#65412a" : "#494342",
    ridge = tree ? "#ae753a" : "#88745c",
    shade = "#372729";
  const h = tree ? 1.01 : sleep ? 0.75 : 1.28;
  if (!tree) {
    oval([0, h - 0.329, -0.06], [0.414, 0.356, 0.31], bark);
    for (const s of sides) {
      const y = (h - 0.51) * 0.5;
      for (const [x, cy, z, r] of [
        [0.231, y + 0.105, 0, 0.199],
        [0.235, y - 0.05, 0, 0.177],
        [0.263, 0.113, 0.08, 0.16],
        [0.42, h - 0.229, -0.02, 0.213],
        [0.507, h - 0.46, 0.05, 0.162],
        [0.548, h - 0.638, 0.132, 0.154],
      ]) {
        oval([x * s, Math.max(r, cy), z], [r, r, r * 1.07], ridge, [], 8);
        ring([x * s, Math.max(r, cy), z + r * 0.85], [r * 0.45, r * 0.45], 0.015, moss);
      }
      for (let j = 0; j < 4; j++)
        tube(
          [
            [s * (0.465 + 0.048 * j), h - 0.61, 0.202],
            [s * (0.45 + 0.056 * j), Math.max(0.073, h - 0.73), 0.259],
            [s * (0.46 + 0.048 * j), Math.max(0.041, h - 0.824), 0.235],
          ],
          [0.035, 0.041, 0.025],
          shade,
        );
      for (let i = 0; i < 6; i++) {
        const x = s * (0.28 + 0.046 * i),
          y = h - 0.08 - 0.01 * i,
          z = 0.07 + 0.065 * Math.sin(i);
        oval([x, y, z], [0.094, 0.084, 0.14], i % 2 ? moss : "#849346", [], 9);
        tube(
          [
            [x, y, z],
            [x + 0.04 * s, y - 0.11, z + 0.104],
            [x - 0.02 * s, Math.max(0.16, y - 0.18 - 0.047 * i), z + 0.133],
          ],
          [0.028, 0.034, 0.004],
          moss,
          6,
        );
      }
      tube(
        [
          [0.121 * s, h + 0.093, 0],
          [0.226 * s, h + 0.167, 0],
          [0.266 * s, h + 0.324, -0.117],
        ],
        [0.076, 0.054, 0.003],
        gold,
      );
    }
    for (const s of sides)
      tube(
        steps(44, (t) => [
          s * 0.16 + 0.137 * Math.cos(11 * t) * t,
          h - 0.364 + 0.134 * Math.sin(11 * t) * t,
          0.248,
        ]),
        0.018,
        "#c19e67",
      );
  }
  const f = tree ? 1 : 0.696;
  const at = (x, y, z) => [f * x, h + f * y, f * z];
  oval(at(0, 0, 0), [0.372 * f, 0.48 * f, 0.284 * f], bark);
  for (const s of sides) {
    const locks = tree ? 13 : 6;
    for (let i = 0; i < locks; i++) {
      const t = i / (locks - 1);
      const p = steps(15, (u) =>
        at(
          s * (0.29 + 0.104 * Math.sin(t * 7 + u * 5) + 0.131 * t),
          0.013 + u * (tree ? 0.438 + 0.207 * t : 0.215 + 0.114 * t),
          0.103 * Math.cos(t * 13) + 0.116,
        ),
      );
      tube(
        p,
        p.map((_, j) => f * (0.049 - 0.0028 * j)),
        i % 3 ? bark : ridge,
        7,
      );
      for (let j = 0; j < 4; j++) {
        const [x, y, z] = p[15 - j * 2];
        oval(
          [x, y, z + 0.024],
          [0.036 * f, 0.089 * f, 0.026 * f],
          ["#69903a", "#929436", "#c18f35", "#485e32"][(j + i) % 4],
          [0, 0.46, -s * (0.52 + j * 0.34)],
          8,
        );
      }
      const strand = steps(20, (u) =>
        at(
          s * (0.274 - 0.227 * u + 0.098 * Math.sin(u * 5 + t * 4) + t * 0.154),
          0.092 - u * (tree ? 0.544 + 0.372 * t : 0.366 + 0.184 * t),
          0.149 + 0.105 * Math.cos(t * 17),
        ),
      );
      tube(
        strand,
        strand.map((_, j) => f * (0.043 - 0.002 * j)),
        i % 3 ? bark : ridge,
        6,
      );
      line(
        strand.map(([x, y, z]) => [x, y, z + 0.018]),
        tree ? "#e3ad60" : "#94b552",
        1.26,
      );
    }
    oval(at(0.149 * s, 0.011, 0.218), [f * 0.117, f * 0.091, f * 0.061], shade);
    eye(g, at(0.141 * s, 0.02, 0.261), 0.048 * f, s, sleep);
    tube(
      [
        at(0.015 * s, 0.068, 0.285),
        at(0.12 * s, 0.124, 0.303),
        at(0.24 * s, 0.121, 0.216),
        at(0.41 * s, 0.261, 0.059),
      ],
      [0.043 * f, 0.072 * f, 0.055 * f, 0.011],
      ridge,
    );
    for (let i = 0; i < 5; i++) {
      tube(
        [
          at(0, -0.182, 0.281),
          at(s * 0.116, -0.157 - i * 0.018, 0.31),
          at(s * 0.206, -0.202 - i * 0.034, 0.205),
          at(s * 0.302, -0.273 - i * 0.039, 0.117),
        ],
        [0.024 * f, 0.037 * f, 0.02 * f, 0.002],
        i % 2 ? bark : ridge,
      );
    }
  }
  tube(
    [at(0, 0.225, 0.207), at(0, -0.014, 0.29), at(0, -0.119, 0.353)],
    [0.033 * f, 0.064 * f, 0.092 * f],
    ridge,
  );
  return at(0, -0.271, 0.296);
}

export function woodlandFigure(id, g, sleep) {
  if (Object.hasOwn(coats, id)) return beast(id, g, sleep);
  if (id === "wilderness-brook-serpent") return serpent(g, sleep);
  if (id === "oak" || id === "wilderness-moss-guardian") return grove(id, g, sleep);
  return bird(id, g, sleep);
}
