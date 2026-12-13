function panels({ indices, fibers, positions }) {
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
    if (size >= 9)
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
  if (y < 1.48 || y > 1.643) return false;
  if (actor.details.includes("curlybeard"))
    return (rings === 12 && stride === 6) || (rings === 6 && stride === 8);
  if (rings === 4 && stride === 6) return true;
  return actor.greek
    ? rings === 8 && stride === 5
    : rings === 6 && (stride === 6 || stride === 8);
}

function lockLines(mesh, panel, beard, add) {
  const { start, stride, rings } = panel;
  const lanes = [];
  for (let i = 0; i < stride; i++) {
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
  lanes.sort((a, b) => b.shine - a.shine);
  const light = lanes.shift().points;
  lanes.sort((a, b) => b.shade - a.shade);
  const dark = lanes.shift().points;
  add("hair", dark, beard ? 2.6 : 2.25, "#29192c", 0.83);
  add("hair", light, beard ? 3.8 : 4.4, beard ? "#ffedb7" : "#ffc48d", 0.62);
}

export function fiberPaths(mesh, actor) {
  const paths = [];
  let remaining = 2500;
  function add(kind, points, width, color, opacity) {
    if (points.length < 3 || points.length > remaining) return;
    remaining -= points.length;
    paths.push({
      id: kind + "-" + points[0],
      kind,
      points,
      width,
      color,
      opacity,
    });
  }
  for (const p of panels(mesh)) {
    const beard = isBeard(p, actor, mesh.positions);
    if ((p.material > 0 || beard) && p.rings >= 4 && p.stride <= 8)
      lockLines(mesh, p, beard, add);
  }
  return paths;
}
