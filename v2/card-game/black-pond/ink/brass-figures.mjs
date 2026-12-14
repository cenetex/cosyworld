const dark = "#231e2b",
  oak = "#483a38",
  iron = "#38313a",
  brass = "#b27c46",
  gilt = "#f2bd65",
  lamp = "#ffde86";
const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn((Math.PI * i) / n));

export function booth({ box, oval, tube, ring, line }, asleep) {
  box([0, 0.93, 0], [0.81, 1.32, 0.62], dark);
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const k = ["#493c39", "#3d3335", "#51433c", "#403738"][Math.abs(i)];
      box([i * 0.109, 0.94, s * 0.314], [0.104, 1.3, 0.024], k);
      box([s * 0.406, 0.94, i * 0.084], [0.03, 1.3, 0.08], k);
      for (let j = 0; j < 3; j++) {
        const x = i * 0.109 - 0.034 + j * 0.025;
        line(
          arc(8, (t) => [x + 0.005 * Math.sin(t * 4 + i), 0.36 + t * 0.35, 0.328]),
          j === 1 ? "#8e7052" : dark,
          1.1,
        );
        line(
          arc(8, (t) => [s * 0.423, 0.4 + t * 0.34, x * 0.76 + 0.004 * Math.sin(t * 5)]),
          j === 2 ? "#795d4b" : dark,
          1,
        );
      }
    }
    for (const z of [-0.34, 0.34]) {
      box([s * 0.4, 0.92, z], [0.074, 1.4, 0.073], oak);
      for (const y of [0.34, 0.55, 1.4, 1.56]) {
        box([s * 0.4, y, z], [0.09, 0.055, 0.085], iron);
        oval([s * 0.4, y, z + 0.043], [0.013, 0.013, 0.009], brass, [], 8);
      }
    }
    for (const z of [-0.255, 0.255]) {
      const x = s * 0.469,
        rot = [0, Math.PI / 2, 0];
      for (const [r, w, k] of [
        [0.177, 0.028, iron],
        [0.15, 0.017, "#76513a"],
        [0.06, 0.016, brass],
      ])
        ring([x, 0.205, z], [r, r], w, k, rot);
      tube(
        [
          [x, 0.205, z],
          [0, 0.205, z],
        ],
        0.041,
        iron,
      );
      tube(
        [
          [x, 0.205, z],
          [x + 0.043 * s, 0.205, z],
        ],
        0.033,
        brass,
      );
      for (let i = 0; i < 6; i++) {
        const t = (i * Math.PI) / 6,
          a = 0.15 * Math.cos(t),
          b = 0.15 * Math.sin(t);
        tube(
          [
            [x, 0.205 + a, z + b],
            [x, 0.205 - a, z - b],
          ],
          0.012,
          "#875b3b",
          6,
        );
      }
    }
  }
  for (const [y, w, d, h, k] of [
    [0.26, 0.88, 0.77, 0.09, iron],
    [0.32, 0.92, 0.78, 0.045, "#715542"],
    [1.59, 0.93, 0.77, 0.09, iron],
    [1.64, 1, 0.83, 0.04, brass],
    [1.68, 1.05, 0.88, 0.06, oak],
    [1.72, 1.12, 0.92, 0.04, dark],
  ])
    box([0, y, 0], [w, h, d], k);
  box([0, 1.139, 0.34], [0.46, 0.404, 0.026], dark);
  oval([0, 1.33, 0.346], [0.23, 0.192, 0.016], dark);
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const points = [];
      for (let j = 0; j <= 60; j++) {
        const y = 0.952 + j * 0.009,
          x = s * (i * 0.115 + 0.68 * (y - 1.2));
        if ((x / 0.216) ** 2 + (Math.max(0, y - 1.31) / 0.18) ** 2 < 1) points.push([x, y, 0.369]);
      }
      if (points.length > 1) tube(points, 0.007, asleep ? "#71523a" : brass, 5);
    }
    tube(
      [
        [s * 0.225, 0.937, 0.377],
        [s * 0.225, 1.31, 0.377],
      ],
      0.021,
      brass,
    );
    if (!asleep) oval([s * 0.071, 1.245, 0.365], [0.021, 0.009, 0.003], lamp);
  }
  tube(
    arc(28, (t) => [0.224 * Math.cos(t), 1.31 + 0.195 * Math.sin(t), 0.377]),
    0.022,
    brass,
  );
  tube(
    arc(28, (t) => [0.225 * Math.cos(t), 1.31 + 0.195 * Math.sin(t), 0.398]),
    0.004,
    gilt,
  );
  for (const [y, w, h, k] of [
    [0.94, 0.512, 0.045, brass],
    [0.83, 0.435, 0.095, brass],
    [0.83, 0.393, 0.055, dark],
    [0.798, 0.49, 0.017, gilt],
  ])
    box([0, y, 0.397 - y * 0.005 + (k === dark ? 0.02 : 0)], [w, h, 0.047], k);
  if (asleep) box([0, 0.83, 0.425], [0.398, 0.05, 0.028], oak);
  return [0, 0.84, 0.443];
}

export function goldfish({ oval, ring, tube, line }, asleep) {
  const h = asleep ? 0.56 : 0.94;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.28;
    const at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const path = [at(0.23, h - 0.32), at(0.405, h - 0.345), at(0.51, (h - 0.32) * 0.45), at(0.47, 0.077)];
    tube(path, [0.045, 0.052, 0.027, 0.04], brass);
    for (const p of path) {
      oval(p, [0.065, 0.055, 0.065], dark);
      oval([p[0], p[1], p[2] + 0.026], [0.04, 0.04, 0.055], gilt);
    }
    oval(at(0.49, 0.041), [0.095, 0.04, 0.125], brass, [0, a, 0]);
  }
  oval([0, h - 0.31, 0], [0.411, 0.115, 0.38], "#694333");
  for (const [dy, r, k] of [
    [-0.25, 0.398, gilt],
    [-0.315, 0.423, brass],
    [-0.37, 0.37, gilt],
    [0.344, 0.305, brass],
    [0.379, 0.285, gilt],
  ])
    ring([0, h + dy, 0], [r, r], 0.021, k, [Math.PI / 2, 0, 0]);
  oval([0, h, 0], [0.457, 0.462, 0.373], "#359aa3", [], 32);
  ring([0, h, 0.085], [0.447, 0.455], 0.022, brass);
  for (const side of [-1, 1]) {
    tube(
      arc(16, (t) => [side * (0.32 + 0.116 * Math.sin(t)), h + 0.36 * Math.cos(t), 0.235 * Math.sin(t)]),
      0.013,
      gilt,
    );
    for (let j = 0; j < 5; j++) {
      const y = h + side * (0.1 + 0.023 * j);
      tube(
        [
          [0.09, h, 0.32],
          [0.24, y, 0.35],
          [0.342, y + side * 0.042, 0.39],
        ],
        [0.03, 0.055, 0.005],
        j % 2 ? "#f78523" : "#ffd059",
      );
    }
  }
  oval([-0.062, h, 0.322], [0.239, 0.163, 0.117], "#f78224", [0, 0, 0.13]);
  oval([-0.14, h - 0.072, 0.338], [0.14, 0.09, 0.098], "#ffbf58");
  oval([-0.22, h + 0.013, 0.405], [0.054, asleep ? 0.009 : 0.062, 0.033], dark);
  if (!asleep) oval([-0.235, h + 0.045, 0.437], [0.017, 0.017, 0.01], "#fffcda");
  for (let i = 0; i < 6; i++) {
    const a = i * 0.18;
    tube(
      [
        [0, h - 0.03, 0.43],
        [0.12 * Math.cos(a), h - 0.08 - 0.086 * Math.sin(a), 0.47],
      ],
      [0.032, 0.004],
      i % 2 ? gilt : "#d5501d",
    );
    const x = 0.367 * Math.cos(i * 0.42),
      y = h + 0.34 * Math.sin(i * 0.42);
    ring([x, y, 0.352], [0.021, 0.021], 0.004, "#d9ffff");
  }
  line(
    arc(12, (t) => [-0.29 + 0.18 * Math.cos(t), h + 0.15 + 0.145 * Math.sin(t), 0.31]),
    "#f2fffb",
    3.2,
  );
  tube(
    [
      [0.075, h + 0.39, 0],
      [0.16, h + 0.561, 0],
      [0.344, h + 0.607, 0],
      [0.502, h + 0.48, 0],
      [0.502, h + 0.236, 0],
    ],
    0.017,
    brass,
  );
  oval([0.502, h + 0.193, 0], [0.063, 0.084, 0.065], asleep ? oak : lamp);
  ring([0.502, h + 0.193, 0], [0.065, 0.09], 0.009, brass);
  return [-0.287, h - 0.036, 0.43];
}
