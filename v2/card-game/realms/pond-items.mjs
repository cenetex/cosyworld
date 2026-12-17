const tau = Math.PI * 2;
const ink = "#21162b",
  rim = "#efaa54",
  flash = "#fff2c4";
const brass = "#ae602e",
  shade = "#623333",
  burnish = "#df8c37";
const sample = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
const radial = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];

function builder() {
  const triangles = [],
    paths = [];
  function mark(points, color = ink, width = 1.25) {
    paths.push({ points, color, width });
  }
  function panel(a, b, c, d, color) {
    triangles.push([a, b, c, color], [a, c, d, color]);
  }
  function arc(r, y, color, width, a = 0, b = tau) {
    mark(
      sample(Math.ceil(Math.abs(b - a) * 5), (t) =>
        radial(r, y, a + t * (b - a)),
      ),
      color,
      width,
    );
  }
  function turn(profile, n = 24, depth = 0) {
    let row;
    for (const [y, radius, paint] of profile) {
      const next = sample(n - 1, (_, i) => {
        const p = radial(radius, y, (tau * i) / n);
        p[2] += depth;
        return p;
      });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (row)
          panel(
            row[i],
            row[j],
            next[j],
            next[i],
            typeof paint === "function" ? paint((tau * (i + 0.5)) / n) : paint,
          );
        else triangles.push([next[j], next[i], [0, y, depth], paint]);
      }
      row = next;
    }
    const [y, , color] = profile.at(-1);
    for (let i = 0; i < n; i++)
      triangles.push([row[i], row[(i + 1) % n], [0, y, depth], color]);
  }
  function tube(spine, r, color) {
    let prior;
    const edges = [[], [], []];
    spine.forEach((p, i) => {
      const a = spine[i - 1] || p,
        b = spine[i + 1] || p;
      const [x, y, z] = b.map((n, j) => n - a[j]);
      const h = Math.hypot(x, y),
        len = Math.hypot(h, z);
      const row = sample(7, (_, j) => {
        const angle = (j * tau) / 8,
          s = (Math.sin(angle) * r) / len,
          c = Math.cos(angle) * r;
        return [
          p[0] - (c * y + s * z * x) / h,
          p[1] + (c * x - s * z * y) / h,
          p[2] + s * h,
        ];
      });
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        if (prior) panel(prior[j], prior[k], row[k], row[j], color);
        else triangles.push([row[k], row[j], p, color]);
        if (i === spine.length - 1) triangles.push([row[j], row[k], p, color]);
      }
      prior = row;
      edges.forEach((line, k) => line.push(row[k * 2]));
    });
    edges.forEach((line, k) =>
      mark(line, k === 1 ? rim : ink, k === 1 ? 1.25 : 1),
    );
  }
  return { triangles, paths, panel, mark, arc, turn, tube };
}

function oil({ turn, arc, mark }) {
  const bowl = (body, edge) => (a) =>
    Math.abs(Math.sin(a)) > 0.78 ? edge : body;
  turn([
    [0, 0.214, shade],
    [0.028, 0.275, brass],
    [0.067, 0.322, burnish],
    [0.14, 0.37, bowl("#c17122", "#ffbd3c")],
    [0.23, 0.395, bowl("#ae5316", "#ed8c19")],
    [0.315, 0.399, bowl("#8f421e", "#d98420")],
    [0.327, 0.399, "#ffb531"],
    [0.43, 0.393, bowl("#615266", "#a06239")],
    [0.53, 0.357, bowl("#776377", "#ce8344")],
    [0.608, 0.29, bowl("#94725e", "#dc8f49")],
    [0.661, 0.19, "#b47135"],
    [0.69, 0.143, brass],
    [0.716, 0.125, shade],
    [0.8, 0.125, "#af6e43"],
    [0.81, 0.153, burnish],
    [0.835, 0.164, brass],
    [0.853, 0.154, rim],
    [0.866, 0.12, brass],
  ]);
  turn(
    [
      [0.866, 0.116, shade],
      [0.97, 0.132, (a) => (a > 4.5 ? "#ce7941" : brass)],
      [0.991, 0.124, "#ed9c5e"],
      [1, 0.106, "#a55830"],
    ],
    16,
  );
  for (const [r, y] of [
    [0.275, 0.028],
    [0.399, 0.315],
    [0.143, 0.69],
    [0.153, 0.81],
    [0.12, 0.866],
    [0.124, 0.991],
  ])
    arc(r, y);
  for (const side of [0, Math.PI]) {
    const edge = (r, y, a, b, c = flash) =>
      arc(r, y, c, 1.7, side + a, side + b);
    edge(0.399, 0.327, -1.41, -0.15);
    edge(0.399, 0.327, 0.31, 1.48, rim);
    edge(0.164, 0.844, -1.4, 0.26);
    edge(0.29, 0.608, -1.42, -0.1);
    for (const [a, col, w] of [
      [-1.1, ink, 1.3],
      [-0.95, flash, 3],
      [-0.83, rim, 1.2],
      [1.01, "#ffcb60", 2.2],
    ]) {
      mark(
        [
          [0.322, 0.067],
          [0.37, 0.14],
          [0.395, 0.23],
          [0.399, 0.315],
        ].map(([r, y]) => radial(r, y, side + a)),
        col,
        w,
      );
      mark(
        [
          [0.399, 0.327],
          [0.393, 0.43],
          [0.357, 0.53],
          [0.29, 0.608],
          [0.19, 0.661],
        ].map(([r, y], i) => radial(r, y, side + a + i * 0.045)),
        col,
        w * 1.3,
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = side - 1.35 + i * 0.39;
      mark(
        [
          radial(0.121, 0.89, a),
          radial(0.127, 0.93 + 0.009 * (i % 3), a + 0.03),
          radial(0.133, 0.966, a - 0.026),
        ],
        shade,
        0.95,
      );
    }
    mark(
      [radial(0.125, 0.71, side - 0.7), radial(0.125, 0.79, side - 0.7)],
      flash,
      2.3,
    );
  }
  return { grip: [0, 0.865, 0] };
}

function lamp({ turn, arc, mark, tube }) {
  const glass = "#ffdc79",
    core = "#fff4bf";
  turn([
    [0, 0.205, ink],
    [0.018, 0.226, brass],
    [0.041, 0.225, burnish],
    [0.062, 0.207, shade],
    [0.119, 0.197, brass],
    [0.157, 0.144, burnish],
    [0.16, 0.116, shade],
    [0.181, 0.126, brass],
    [0.206, 0.126, shade],
    [0.242, 0.158, glass],
    [0.302, 0.178, glass],
    [0.398, 0.167, glass],
    [0.511, 0.128, glass],
    [0.556, 0.113, glass],
    [0.563, 0.135, shade],
    [0.592, 0.128, burnish],
    [0.603, 0.155, shade],
    [0.62, 0.15, rim],
    [0.64, 0.11, brass],
    [0.718, 0.11, shade],
    [0.743, 0.091, brass],
    [0.767, 0.091, ink],
    [0.776, 0.127, burnish],
    [0.795, 0.125, brass],
    [0.822, 0.05, burnish],
    [0.837, 0.024, shade],
  ]);
  for (const [r, y] of [
    [0.226, 0.018],
    [0.207, 0.062],
    [0.144, 0.157],
    [0.126, 0.206],
    [0.113, 0.556],
    [0.155, 0.603],
    [0.11, 0.64],
    [0.11, 0.718],
    [0.127, 0.776],
    [0.024, 0.837],
  ])
    arc(r, y);
  for (const [r, y] of [
    [0.226, 0.036],
    [0.126, 0.19],
    [0.155, 0.615],
    [0.11, 0.71],
    [0.127, 0.789],
  ])
    arc(r, y, rim, 1.45, 3.9, 5.99);
  const arch = sample(20, (t) => [
    0.201 * Math.sin(Math.PI * (t - 0.5)),
    0.768 + 0.221 * Math.sin(Math.PI * t),
    0,
  ]);
  tube([[-0.21, 0.65, 0], ...arch, [0.21, 0.65, 0]], 0.011, brass);
  tube(
    sample(14, (t) => [
      0.032 * Math.sin(t * tau),
      0.857 + 0.032 * Math.cos(t * tau),
      0,
    ]),
    0.008,
    brass,
  );
  for (const s of [-1, 1]) {
    tube(
      [
        [0.152, 0.129],
        [0.205, 0.166],
        [0.224, 0.204],
        [0.228, 0.246],
        [0.193, 0.586],
        [0.18, 0.632],
        [0.151, 0.657],
        [0.094, 0.667],
      ].map(([x, y]) => [x * s, y, 0]),
      0.031,
      brass,
    );
    const wire = sample(22, (t) =>
      radial(0.21, 0.229 + 0.211 * t, 2.95 * (t - 0.5)),
    );
    for (const p of wire) p[0] *= s;
    tube(wire, 0.0055, shade);
    tube(
      wire.map(([x, y, z]) => [x, y, -z]),
      0.0055,
      shade,
    );
    turn(
      [
        [0.275, 0.009, core],
        [0.327, 0.042, core],
        [0.365, 0.033, core],
        [0.411, 0.015, core],
        [0.458, 0.002, core],
      ],
      10,
      0.154 * s,
    );
    for (let i = -2; i <= 2; i++)
      mark(
        sample(6, (t) =>
          radial(
            0.095,
            0.755 + 0.007 * Math.sin(t * Math.PI),
            (s < 0 ? Math.PI : 0) + i * 0.488 + 0.15 * (t - 0.5),
          ),
        ),
        rim,
        1.6,
      );
    for (const a of [0.9, 1.09])
      mark(
        [
          [0.242, 0.158],
          [0.302, 0.178],
          [0.398, 0.167],
          [0.511, 0.128],
          [0.556, 0.113],
        ].map(([y, r]) => radial(r, y, s * a)),
        a > 0.95 ? flash : burnish,
        2.35,
      );
  }
  return { grip: [0, 0.991, 0], wick: [0, 0.35, 0] };
}

function cloth({ panel, mark, tube, triangles }) {
  const thread = "#d68b54";
  const surface = (u, v) => {
    const fold = Math.pow(
      Math.cos((u * 3.15 + 0.09 * Math.sin(6 * v)) * Math.PI),
      2,
    );
    const x = u - 0.5,
      z = (v - 0.5) * 0.675 + 0.022 * Math.sin(u * 9);
    const y = 0.37 + 0.14 * fold + 0.056 * Math.cos(v * 6 + u * 4);
    return [x, y, z];
  };
  const rows = sample(24, (u) => sample(12, (v) => surface(u, v)));
  for (const [i, row] of rows.entries()) {
    if (i > 0)
      for (let j = 1; j < row.length; j++) {
        const a = rows[i - 1],
          b = row;
        panel(
          a[j - 1],
          a[j],
          b[j],
          b[j - 1],
          i % 4 === 1 ? "#55404b" : "#3e3243",
        );
      }
    if (i % 2 === 0)
      mark(row, i % 4 === 0 ? thread : "#99755d", i % 4 === 0 ? 1.17 : 0.72);
  }
  for (let j = 0; j <= 12; j++)
    mark(
      rows.map((row) => row[j]),
      j % 3 === 0 ? thread : "#916457",
      j % 3 === 0 ? 1 : 0.71,
    );
  const top = [
    ...rows[0],
    ...rows.slice(1).map((row) => row.at(-1)),
    ...rows.at(-1).slice(0, -1).reverse(),
    ...rows
      .slice(1, -1)
      .reverse()
      .map((row) => row[0]),
  ];
  const layer = (h, d) => top.map(([x, y, z]) => [x * d, h * y, z * d]);
  let upper = top;
  for (const [h, d, col] of [
    [0.84, 0.99, "#302332"],
    [0.7, 0.941, "#201929"],
    [0.65, 0.99, "#574049"],
    [0.42, 1, "#362c3e"],
    [0.38, 0.9, "#211929"],
    [0.33, 0.99, "#543743"],
    [0.09, 1, "#34283a"],
    [0, 0.95, "#251d2e"],
  ]) {
    const lower = layer(h, d);
    for (let i = 0; i < upper.length; i++) {
      const j = (i + 1) % upper.length;
      panel(upper[i], lower[i], lower[j], upper[j], col);
      if (!h) triangles.push([lower[j], lower[i], [0, 0, 0], col]);
    }
    mark(
      [...upper, upper[0]],
      h === 0.84 || h === 0.42 || h === 0.09 ? thread : ink,
      1.35,
    );
    upper = lower;
  }
  for (let i = 1; i < 24; i++) {
    const [x, y, z] = rows[i].at(-1);
    tube(
      [
        [x, y, z],
        [x + 0.01, y - 0.035, z + 0.038],
        [x - 0.004, y - 0.067, z + 0.047],
        [
          x + 0.018 * Math.sin(4 * i),
          y - 0.094 - 0.033 * Math.cos(2 * i),
          z + 0.034,
        ],
      ],
      0.007,
      i % 3 ? "#a76e50" : "#563b39",
    );
  }
  return { grip: surface(0.32, 0.45) };
}

function bell({ turn, arc, mark }) {
  const honey = "#e99d37";
  const gilding = (a) => {
    const gleam = Math.sin(2 * a);
    if (gleam < -0.86) return "#ffd875";
    if (gleam < -0.58) return honey;
    return gleam > 0.79 ? "#95511d" : "#c97b28";
  };
  const skirt = [
    [0.106, 0.236, gilding],
    [0.162, 0.205, gilding],
    [0.233, 0.181, gilding],
    [0.362, 0.159, gilding],
    [0.394, 0.147, gilding],
  ];
  const handle = [
    [0.631, 0.05, gilding],
    [0.677, 0.045, gilding],
    [0.744, 0.052, gilding],
    [0.823, 0.071, gilding],
    [0.875, 0.085, gilding],
    [0.905, 0.084, gilding],
    [0.936, 0.069, honey],
    [0.95, 0.046, burnish],
  ];
  turn(
    [
      [0.374, 0.119, shade],
      [0.23, 0.157, "#794524"],
      [0.15, 0.183, shade],
      [0.06, 0.236, "#834622"],
      [0, 0.283, shade],
      [0, 0.3, brass],
      [0.012, 0.312, honey],
      [0.026, 0.312, burnish],
      [0.035, 0.298, gilding],
      [0.087, 0.254, gilding],
      [0.094, 0.258, brass],
      [0.103, 0.255, honey],
      ...skirt,
      [0.415, 0.125, burnish],
      [0.448, 0.073, honey],
      [0.47, 0.071, gilding],
      [0.482, 0.049, brass],
      [0.503, 0.063, gilding],
      [0.53, 0.066, burnish],
      [0.563, 0.048, gilding],
      [0.575, 0.067, brass],
      [0.591, 0.067, honey],
      [0.602, 0.056, burnish],
      ...handle,
      [0.959, 0.05, shade],
      [0.972, 0.055, burnish],
      [0.99, 0.043, honey],
      [1, 0.018, rim],
    ],
    32,
  );
  turn(
    [
      [0.012, 0.021, shade],
      [0.035, 0.048, brass],
      [0.076, 0.046, burnish],
      [0.101, 0.016, shade],
      [0.38, 0.016, brass],
    ],
    16,
  );
  for (const [r, y] of [
    [0.312, 0.012],
    [0.254, 0.087],
    [0.236, 0.106],
    [0.147, 0.394],
    [0.073, 0.448],
    [0.049, 0.482],
    [0.048, 0.563],
    [0.056, 0.602],
    [0.046, 0.95],
  ])
    arc(r, y);
  for (const side of [0, Math.PI]) {
    for (const [r, y] of [
      [0.312, 0.026],
      [0.255, 0.103],
      [0.147, 0.394],
      [0.071, 0.47],
      [0.067, 0.591],
      [0.055, 0.972],
    ])
      arc(r, y, flash, 1.55, side - 1.24, side - 0.25);
    for (const row of [skirt, handle]) {
      for (const [a, color, w] of [
        [-0.785, flash, 2.5],
        [-0.58, rim, 1.4],
        [0.97, "#ffe2a2", 1.5],
        [1.37, shade, 1.25],
      ])
        mark(
          row.map(([y, r]) => radial(r + 0.001, y, side + a)),
          color,
          w,
        );
    }
  }
  return { grip: [0, 0.741, 0] };
}

const models = { lamp, cloth, oil, bell };

export function itemModel(id) {
  if (!Object.hasOwn(models, id)) return null;
  const b = builder(),
    sockets = models[id](b);
  return { triangles: b.triangles, paths: b.paths, ...sockets };
}
