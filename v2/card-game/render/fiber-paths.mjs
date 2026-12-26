export function panels({ indices, fibers, positions }, least = 9) {
  const count = positions.length / 3;
  const spans = new Int32Array(count),
    width = new Uint16Array(count);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c);
    spans[lo]++;
    spans[hi]--;
    if (!width[lo]) width[lo] = hi - lo;
  }
  const result = [];
  for (let i = 0, start = 0, active = 0; i < count; i++) {
    active += spans[i];
    if (active) continue;
    const size = i - start + 1;
    const stride = width[start];
    const rings = stride > 2 && size % stride === 0 ? size / stride : 0;
    if (size >= least)
      result.push({
        start,
        size,
        stride,
        rings,
        material: fibers[start * 4 + 3],
      });
    start = i + 1;
  }
  return result;
}

function isBeard({ start, material, rings, stride }, actor, positions) {
  if (material !== 0 || !actor.details?.some((d) => d.endsWith("beard")))
    return false;
  const y = positions[3 * start + 1];
  if (y < 1.48 || y > 1.67) return false;
  return rings === 12 && stride === 6;
}

// Beard panels, so the renderer can shade them as hair rather than skin.
export function beardSpans(mesh, actor) {
  if (!actor?.details?.some((d) => d.endsWith("beard"))) return [];
  return panels(mesh).filter((p) => isBeard(p, actor, mesh.positions));
}

const outward = [0, 1, 5];

function lockLines(mesh, panel, beard, add) {
  const { start, stride, rings } = panel;
  const lanes = [];
  for (const i of beard ? outward : Array(stride).keys()) {
    const points = Array.from(
      { length: rings },
      (_, k) => start + i + k * stride,
    );
    let shine = 0,
      shade = 0;
    for (const j of points) {
      const x = mesh.normals[3 * j],
        y = mesh.normals[3 * j + 1],
        z = mesh.normals[3 * j + 2];
      shine += 0.12 * x + 0.65 * y + 0.77 * z;
      shade += 0.91 * x - 0.36 * y + 0.14 * z;
    }
    lanes.push({ points, shine, shade });
  }
  // Matte hair: each lock gets only its dark contour stroke, so the line layer
  // adds no highlight strands; the hair shader paints the bronze dashes.
  lanes.sort((a, b) => b.shade - a.shade);
  const dark = smoothRun(mesh.positions, lanes.shift().points);
  const sample = 3 * dark[Math.floor(dark.length / 2)];
  const fair = mesh.colors[sample + 1] > 0.24;
  add("hair", dark, beard ? 2.7 : 2.4, fair ? "#533945" : "#190e24", 0.83);
}

function links({ indices, positions, fibers }) {
  const graph = new Array(positions.length / 3);
  const join = (a, b) => {
    const near = (graph[a] ??= []);
    if (!near.includes(b)) near.push(b);
  };
  function connect(a, b) {
    join(a, b);
    join(b, a);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    if (!fibers[a * 4 + 3]) continue;
    connect(a, b);
    connect(b, c);
    connect(c, a);
  }
  return graph;
}

function unit(pos, a, b) {
  const x = pos[b * 3] - pos[a * 3],
    y = pos[b * 3 + 1] - pos[a * 3 + 1],
    z = pos[b * 3 + 2] - pos[a * 3 + 2];
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}
function lean(pos, a, b, x, y, z) {
  const u = pos[b * 3] - pos[a * 3],
    v = pos[b * 3 + 1] - pos[a * 3 + 1],
    w = pos[b * 3 + 2] - pos[a * 3 + 2];
  const length = Math.hypot(u, v, w) || 1;
  return (u / length) * x + (v / length) * y + (w / length) * z;
}

function smoothRun(positions, points) {
  let best = [],
    start = 0;
  for (let i = 2; i < points.length; i++) {
    const [x, y, z] = unit(positions, points[i - 1], points[i]);
    if (lean(positions, points[i - 2], points[i - 1], x, y, z) > 0.14) continue;
    if (i - start > best.length) best = points.slice(start, i);
    start = i - 1;
  }
  return points.length - start > best.length ? points.slice(start) : best;
}

function follow(mesh, graph, panel, seed, covered) {
  const { fibers, positions } = mesh;
  const { start, size, material } = panel;
  function half(direction) {
    const points = [];
    let i = seed,
      last;
    for (let step = 0; step < 10; step++) {
      const j = i * 4;
      const guide =
        material > 0
          ? [fibers[j] / 127, fibers[j + 1] / 127, fibers[j + 2] / 127]
          : [0, -1, 0];
      let score = 0.46,
        next;
      for (const k of graph[i]) {
        if (
          k < start ||
          k >= start + size ||
          covered[k] ||
          k === seed ||
          points.includes(k)
        )
          continue;
        const alignment = lean(positions, i, k, guide[0], guide[1], guide[2]) * direction;
        if (alignment < 0.18) continue;
        const smoothness = last ? lean(positions, i, k, last[0], last[1], last[2]) : alignment;
        if (smoothness < 0.48) continue;
        const value = 0.4 * alignment + 0.6 * smoothness;
        if (value > score) {
          score = value;
          next = k;
        }
      }
      if (next === undefined) break;
      points.push(next);
      last = unit(positions, i, next);
      i = next;
    }
    return points;
  }
  const points = [...half(-1).reverse(), seed, ...half(1)];
  return new Set(points).size === points.length
    ? smoothRun(positions, points)
    : [];
}

function foldInk({ colors }, { start, size }, dark) {
  const least = new Float64Array(size);
  for (let k = 0, at = 3 * start; k < size; k++, at += 3)
    least[k] = Math.min(colors[at], colors[at + 1], colors[at + 2]);
  const order = Uint32Array.from(least, (_, k) => k).sort((a, b) => least[a] - least[b] || a - b);
  const pick = 3 * (start + order[Math.floor(size * 0.75)]);
  const cloth = colors.subarray(pick, pick + 3);
  if (Math.min(...cloth) < 0.3) return [1, dark, 0.8];
  const shade = [0.58, 0.49, 0.56].map((v, j) => Math.round(255 * v * Math.min(1, cloth[j]) ** (1 / 2.2)));
  return [0.8, "#" + shade.map((v) => v.toString(16).padStart(2, "0")).join(""), 0.75];
}

function reach(positions, points) {
  let sum = 0;
  const along = points.map((p, i) => i ? sum += Math.hypot(...[0, 1, 2].map((k) => positions[3 * p + k] - positions[3 * points[i - 1] + k])) : 0);
  return along.map((v) => v / (sum || 1));
}

function threadLines(mesh, graph, panel, covered, add) {
  const { start, size, material } = panel;
  const { positions, normals } = mesh;
  const hair = material > 0;
  const [weight, ink, depth] = hair ? [] : foldInk(mesh, panel, "#1c1120");
  const darkLock = hair && Math.sin(start * 1.79) < 0.08;
  const seeds = [];
  for (let i = start; i < start + size; i++) {
    if (!graph[i]) continue;
    const x = normals[i * 3],
      y = normals[i * 3 + 1],
      z = normals[i * 3 + 2];
    const shine = 0.18 * x + 0.62 * y + 0.76 * z;
    let curl = 0;
    if (!hair) {
      for (const j of graph[i]) curl -= lean(positions, i, j, x, y, z);
      curl /= graph[i].length;
    }
    const facing = darkLock ? 0.78 * x - 0.44 * y + 0.43 * z : shine;
    const priority = hair ? facing : Math.abs(curl) + 0.1 * z;
    seeds.push({
      i,
      priority,
      bright: hair ? !darkLock : curl > 0 && shine > 0.24,
    });
  }
  seeds.sort((a, b) => b.priority - a.priority);
  let lines = 0;
  for (const { i, bright } of seeds) {
    if (covered[i]) continue;
    const points = follow(mesh, graph, panel, i, covered);
    if (points.length < (hair ? 3 : 4)) continue;
    if (hair)
      add(
        "hair",
        points,
        bright ? 4.5 : 3.1,
        bright ? "#b58a62" : "#1a1016",
        bright ? 0.4 : 0.86,
      );
    else
      add(
        "cloth",
        points,
        bright ? 2.4 : 3.4 * weight,
        bright ? "#d9a878" : ink,
        bright ? 0.2 : depth,
      );
    for (const k of points) {
      covered[k] = 1;
      for (const j of graph[k]) covered[j] = 1;
    }
    if (++lines >= (hair ? 1 : Math.min(9, Math.ceil(size / 65)))) break;
  }
}

function pleatLines(mesh, panel, add) {
  const { start, stride, rings } = panel;
  const wrap = stride === 25 && rings === 19;
  const lanes = wrap ? rings : stride;
  const count = wrap ? stride : rings;
  const across = wrap ? stride : 1;
  const [weight, ink, depth] = foldInk(mesh, panel, "#241520");
  const parts = [];
  for (let i = 1; i < lanes - 1; i++) {
    let bend = 0;
    const points = [];
    for (let j = 0; j < count; j++) {
      const a = start + i * across + j * (wrap ? 1 : stride);
      const x = mesh.normals[3 * a], y = mesh.normals[3 * a + 1], z = mesh.normals[3 * a + 2];
      bend -= lean(mesh.positions, a, a - across, x, y, z) + lean(mesh.positions, a, a + across, x, y, z);
      points.push(a);
    }
    parts.push({ i, points, bend });
  }
  parts.sort((a, b) => Math.abs(b.bend) - Math.abs(a.bend));
  const used = [];
  for (const { i, points, bend } of parts) {
    if (used.some((j) => Math.abs(i - j) < (wrap ? 2 : 3))) continue;
    const bright = bend > 0;
    const trim = wrap ? i % 4 : i % 2;
    const path = smoothRun(mesh.positions, points.slice(trim, count - (i % 3)));
    const whole = !wrap && !bright && path.length >= 0.6 * count;
    const cut = whole ? reach(mesh.positions, path).findIndex((t) => t > 0.38 + 0.1 * (i % 3)) : path.length;
    for (const [k, run] of [path.slice(0, cut), path.slice(cut)].entries())
      add(
        "cloth",
        run,
        bright ? 2.6 : (2.4 + ((i + k) % 3)) * weight,
        bright ? "#e8c896" : ink,
        bright ? 0.2 : depth,
        whole && reach(mesh.positions, run),
      );
    used.push(i);
    if (used.length >= Math.ceil(lanes / (wrap ? 3 : 5))) break;
  }
}

export function laneCoordinates(mesh, parts = panels(mesh)) {
  const lanes = new Int8Array(mesh.fibers.length);
  for (const { start, size, stride, rings, material } of parts) {
    if (!rings || material <= 0) continue;
    for (let i = 0; i < size; i++) {
      const angle = (2 * Math.PI * (i % stride)) / stride;
      const along = Math.floor(i / stride) / (rings - 1);
      lanes.set([127 * Math.cos(angle), 127 * Math.sin(angle), 254 * along - 127, (start * 37) % 127], 4 * (start + i));
    }
  }
  return lanes;
}

export function fiberPaths(mesh, actor) {
  const paths = [];
  const graph = links(mesh);
  const covered = new Uint8Array(graph.length);
  const parts = panels(mesh);
  let remaining = 1940;
  function add(kind, points, width, color, opacity, along) {
    if (points.length < 3 || points.length > remaining) return;
    remaining -= points.length;
    const id =
      (actor.model || actor.id) +
      "-" +
      kind +
      "-" +
      points[0] +
      "-" +
      points.at(-1);
    const peak = 0.34 + 0.08 * (points[0] % 5);
    const pressure = points.map((_, i) => {
      const t = along ? along[i] : i / (points.length - 1);
      const u = t < peak ? t / peak : (1 - t) / (1 - peak);
      return 0.08 + 0.92 * Math.sin(Math.PI * 0.5 * u) ** 1.5;
    });
    paths.push({ id, kind, points, width, color, opacity, pressure });
  }
  for (const p of parts) {
    const beard = isBeard(p, actor, mesh.positions);
    if ((p.material > 0 || beard) && p.rings >= 4 && p.stride <= 8)
      lockLines(mesh, p, beard, add);
  }
  for (const p of parts) {
    if (p.material > 30 && p.rings === 0)
      threadLines(mesh, graph, p, covered, add);
  }
  remaining += 560;
  const cloth = parts
    .filter((p) => p.material < 0)
    .sort(
      (a, b) =>
        mesh.positions[b.start * 3 + 1] - mesh.positions[a.start * 3 + 1],
    );
  for (const { start, rings, stride } of cloth) {
    const skirt = stride === 64 && [11, 13].includes(rings);
    const mantle = stride === 48 && rings === 17;
    if (!skirt && !mantle) continue;
    for (let i = 0; i < stride; i += 8) {
      const ridge = start + (skirt ? 5 : 2) * stride;
      const hem = Array.from({ length: 10 }, (_, j) => (i + j) % stride);
      add("cloth", hem.map(j => start + j), 3.6, "#271d31", .8);
      add("cloth", hem.map(j => ridge + j), 2.5, "#ffda8c", .68);
    }
  }
  for (const p of cloth) {
    if (p.rings >= 5 && p.stride >= 14) pleatLines(mesh, p, add);
    else threadLines(mesh, graph, p, covered, add);
  }
  return paths;
}
