const surfaces = { cloth: 1, linen: 2, skin: 32, leather: 64, brass: 96, bronze: 97, plate: 98 };
const reach = 0.127, cell = 0.04;
const rays = [[1, .35, 0], [-1, .35, 0], [0, .35, 1], [0, .35, -1], [.6, 1, .5], [-.6, 1, .5], [.6, 1, -.5], [-.6, 1, -.5]]
  .map(([x, y, z]) => { const n = Math.sqrt(x * x + y * y + z * z); return [x / n, y / n, z / n]; });

function surfaceOf([r, g, b], skin, cloth, limb) {
  if (cloth) return Math.min(r, g, b) > 0.58 * Math.max(r, g) && Math.min(r, g, b) > 110 && b < g + 12 ? surfaces.linen : surfaces.cloth;
  const scale = r / skin[0];
  if (scale > .8 && scale < 1.25 && Math.abs(g - scale * skin[1]) + Math.abs(b - scale * skin[2]) < (limb ? 0.12 : 0.06) * r) return surfaces.skin;
  if (r > 170 && g > 0.62 * r && g < 0.85 * r && b < 0.6 * r) return surfaces.brass;
  return r < 150 && r >= g && g > 0.5 * r && b < 1.05 * r ? surfaces.leather : 0;
}

function borders({ indices, positions: p }, kind, distance, limb) {
  const mask = (1 << 18) - 1;
  const keys = new Float64Array(mask + 1).fill(-1), seen = new Int32Array(mask + 1);
  const faces = new Float32Array(indices.length);
  const count = kind.length, open = [];
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    if (!kind[a] || kind[a] === surfaces.skin) continue;
    const ux = p[3*b] - p[3*a], uy = p[3*b+1] - p[3*a+1], uz = p[3*b+2] - p[3*a+2];
    const vx = p[3*c] - p[3*a], vy = p[3*c+1] - p[3*a+1], vz = p[3*c+2] - p[3*a+2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    faces.set([x / length, y / length, z / length], t);
    for (let e = 0; e < 3; e++) {
      const i = indices[t + e], j = indices[t + (e + 1) % 3];
      const key = Math.min(i, j) * count + Math.max(i, j);
      let slot = (Math.imul(i + j, 73856093) ^ Math.imul(Math.abs(i - j), 19349663)) & mask;
      while (keys[slot] !== -1 && keys[slot] !== key) slot = (slot + 1) & mask;
      if (keys[slot] === -1) {
        keys[slot] = key;
        seen[slot] = t + 1;
        open.push(slot);
        continue;
      }
      const other = seen[slot] - 1;
      if (other < 0) continue;
      const bend = faces[t] * faces[other] + faces[t + 1] * faces[other + 1] + faces[t + 2] * faces[other + 2];
      seen[slot] = bend < 0.15 && !limb[i] ? 1 << 30 : 0;
    }
  }
  for (const slot of open) if (seen[slot]) {
    distance[keys[slot] % count] = 0;
    distance[Math.floor(keys[slot] / count)] = 0;
  }
}

function shelter({ positions: p, normals: n }, kind, limb) {
  const [w, h, d] = [64, 56, 48];
  const filled = new Uint8Array(w * h * d);
  const at = (x, y, z) => {
    const i = Math.floor(x / cell) + w / 2, j = Math.floor(y / cell) + 2, k = Math.floor(z / cell) + d / 2;
    return i < 0 || j < 0 || k < 0 || i >= w || j >= h || k >= d ? 0 : i + w * (j + h * k);
  };
  for (let i = 0; i < p.length; i += 3) if (!limb[i / 3]) filled[at(p[i], p[i + 1], p[i + 2])] = 1;
  filled[0] = 0;
  return i => {
    if (!kind[i] || limb[i]) return 1;
    let sum = 0, hidden = 0;
    for (const [x, y, z] of rays) {
      const facing = x * n[3*i] + y * n[3*i+1] + z * n[3*i+2];
      if (facing < 0.25) continue;
      sum += facing;
      for (let step = 0.075; step < 0.21; step += 0.04)
        if (filled[at(p[3*i] + x * step + 0.02 * n[3*i], p[3*i+1] + y * step, p[3*i+2] + z * step + 0.02 * n[3*i+2])]) {
          hidden += facing * (1.25 - 3.4 * step);
          break;
        }
    }
    return sum ? Math.max(0, 1 - hidden / sum) : 1;
  };
}

export function* garmentWear(mesh, parts, lanes, first) {
  const { indices, positions: p, normals: n, colors } = mesh;
  const count = p.length / 3, size = colors.length / count;
  const kind = new Uint8Array(count), limb = mesh.limb ?? new Uint8Array(count);
  const average = ({ start, size: length }) => {
    const mean = [0, 0, 0];
    for (let i = start; i < start + length; i++)
      for (let c = 0; c < 3; c++) mean[c] += colors[size * i + c] / length;
    return mean.map(v => 255 * Math.max(0, v) ** .455);
  };
  const neck = parts.find(part => part.start >= first && part.size === 389 && mesh.fibers?.[4 * part.start + 2] !== -127);
  const tone = neck ? average(neck) : /^[0-9a-f]{6}$/i.test(mesh.skin) ? [0, 2, 4].map(i => parseInt(mesh.skin.slice(i, i + 2), 16)) : [215, 139, 93];
  for (const part of parts) {
    const { start, size: length, material } = part;
    if (start < first || material > 0) continue;
    const metal = !material && { 127: surfaces.bronze, [-127]: surfaces.plate }[mesh.fibers?.[4 * start + 2]];
    if (metal) {
      kind.fill(metal, start, start + length);
      continue;
    }
    if (!material && p[3 * start + 1] > 1.55 && part !== neck) continue;
    kind.fill(surfaceOf(average(part), tone, material < 0, limb[start]), start, start + length);
  }
  const distance = new Float32Array(count).fill(reach);
  yield;
  borders(mesh, kind, distance, limb);
  yield;
  for (const { start, size: length } of parts) {
    let edge = 0;
    for (let i = start; i < start + length; i++) edge += distance[i] === 0;
    if (edge > 0.7 * length) distance.fill(reach, start, start + length);
  }
  const bend = new Float32Array(count), links = new Uint8Array(count);
  let end = 0;
  const pairs = new Uint16Array(2 * indices.length);
  for (let t = 0; t < indices.length; t++) {
    if (!kind[indices[t]]) continue;
    pairs[end++] = indices[t];
    pairs[end++] = indices[t % 3 === 2 ? t - 2 : t + 1];
  }
  for (let pass = 0; pass < 3; pass++) for (let t = 0; t < end; t += 2) {
    if (!t) yield;
    const i = pairs[t], j = pairs[t + 1];
    const x = p[3*j] - p[3*i], y = p[3*j+1] - p[3*i+1], z = p[3*j+2] - p[3*i+2];
    const length = Math.sqrt(x * x + y * y + z * z);
    if (distance[j] + length < distance[i]) distance[i] = distance[j] + length;
    if (distance[i] + length < distance[j]) distance[j] = distance[i] + length;
    if (pass || length < 1e-5 || links[i] > 250) continue;
    bend[i] += (n[3*i] * x + n[3*i+1] * y + n[3*i+2] * z) / (length * length);
    links[i]++;
  }
  const light = shelter(mesh, kind, limb);
  for (let i = first; i < count; i++) {
    if (i % 2048 === 0) yield;
    if (!kind[i]) continue;
    const curve = links[i] ? bend[i] / links[i] / 25 : 0;
    lanes.set([1000 * distance[i], 127 * Math.max(-1, Math.min(1, curve)) || 0, 127 * light(i), kind[i]], 4 * i);
  }
}
