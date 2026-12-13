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
  function turn(profile, n = 24) {
    let row;
    for (const [y, radius, paint] of profile) {
      const next = sample(n - 1, (_, i) => radial(radius, y, (tau * i) / n));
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
        else triangles.push([next[j], next[i], [0, y, 0], paint]);
      }
      row = next;
    }
    const [y, , color] = profile.at(-1);
    for (let i = 0; i < n; i++)
      triangles.push([row[i], row[(i + 1) % n], [0, y, 0], color]);
  }
  return { triangles, paths, panel, mark, arc, turn };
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

export function itemModel(id) {
  if (id !== "oil") return null;
  const b = builder();
  const sockets = oil(b);
  return { triangles: b.triangles, paths: b.paths, ...sockets };
}
