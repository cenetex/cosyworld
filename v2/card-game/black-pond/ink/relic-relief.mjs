export const ink = "#281d34", gold = "#edac4d", gleam = "#fff0b1";
export const tau = Math.PI * 2;
export const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const polar = (x, y, z, r, a) => [x + Math.sin(a) * r, y + Math.cos(a) * r, z];

export function relief() {
  const triangles = [], paths = [];
  function mark(points, color = ink, width = 1.45) {
    paths.push({ points, color, width });
  }
  function circle(x, y, z, r, color, width, start = 0, end = tau) {
    mark(series(33, i => polar(x, y, z, r, start + (end - start) * i / 32)), color, width);
  }
  function sweep(rings, colors, closed = false) {
    const n = rings[0].length;
    for (let j = 0; j < rings.length; j++) {
      const row = rings[j], prev = rings[j - 1] ?? rings.at(-1);
      if (!j && !closed) continue;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n;
        const tint = typeof colors[j] === "function" ? colors[j](i / n) : colors[j];
        triangles.push([prev[i], prev[k], row[k], tint], [prev[i], row[k], row[i], tint]);
      }
    }
  }
  function turn(rows, n = 16, project = p => p) {
    const rings = rows.map(([y, r, , d = r, x = 0, z = 0]) => series(n, i => {
      const a = i * tau / n;
      return project([x + r * Math.sin(a), y, z + d * Math.cos(a)]);
    }));
    const colors = rows.map(row => row[2]);
    sweep(rings, colors);
    for (const j of [0, rows.length - 1]) {
      const row = rings[j], [y, , , , x = 0, z = 0] = rows[j];
      const center = project([x, y, z]);
      for (let i = 0; i < n; i++) {
        const a = row[i], b = row[(i + 1) % n];
        triangles.push([j ? a : b, j ? b : a, center, colors[j]]);
      }
      mark([...row, row[0]], j ? gleam : ink, 1);
    }
    return rings;
  }
  function hoop(x, y, z, r, size, color) {
    const rings = series(8, i => {
      const a = i * tau / 8;
      return series(24, j => polar(x, y, z + size * Math.sin(a), r + size * Math.cos(a), j * tau / 24));
    });
    sweep(rings, rings.map((_, i) => i === 2 ? gleam : color), true);
    circle(x, y, z + size, r, gleam, 2.5, -1.55, 0.27);
    circle(x, y, z, r - size, ink);
  }
  return { triangles, paths, turn, hoop, mark, circle };
}
