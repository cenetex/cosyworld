import { smoothStep } from "./landscape/surfaces.mjs";
import { effects } from "./shore-materials.mjs";

export function sceneryVisibility(phase, progress) {
  if (phase === 1) return 1 - smoothStep((progress - .55) / .4);
  if (phase === 2) return smoothStep((progress - .05) / .4);
  if (phase === 3) return smoothStep((Math.min(progress, 1 - progress) - .02) / .22);
  return 1;
}

export function walkSight({ rooms = [], batches = [] }, points, reach = 11) {
  const cells = new Map(), key = (a, b) => a * 65536 + b;
  const near = new Set(), sky = [];
  for (const { x, z } of points)
    for (let a = Math.floor(x - reach); a <= x + reach; a++)
      for (let b = Math.floor(z - reach); b <= z + reach; b++) near.add(key(a, b));
  const x0 = Math.min(...points.map(p => p.x)) - reach, x1 = Math.max(...points.map(p => p.x)) + reach;
  const z0 = Math.min(...points.map(p => p.z)) - reach, z1 = Math.max(...points.map(p => p.z)) + reach;
  function gather(data, stride, phase) {
    for (let i = 0; i < data.length; i += 3 * stride) {
      const j = i + stride, k = j + stride;
      if (stride === 9 && data[i + 8] % 64 === effects.sky) {
        sky.push({ data, i, j, k, phase: Math.floor(data[i + 8] / 64) });
        continue;
      }
      const left = Math.max(x0, Math.min(data[i], data[j], data[k])), right = Math.min(x1, Math.max(data[i], data[j], data[k]));
      const back = Math.max(z0, Math.min(data[i + 2], data[j + 2], data[k + 2]));
      const front = Math.min(z1, Math.max(data[i + 2], data[j + 2], data[k + 2]));
      if (left > right || back > front) continue;
      let face;
      for (let a = Math.floor(left); a <= right; a++) for (let b = Math.floor(back); b <= front; b++) {
        const cell = key(a, b);
        if (!near.has(cell)) continue;
        face ??= { data, i, j, k, phase: stride === 9 ? Math.floor(data[i + 8] / 64) : phase ?? 0 };
        const faces = cells.get(cell);
        if (faces) faces.push(face);
        else cells.set(cell, [face]);
      }
    }
  }
  for (const { part, phase } of rooms) gather(part.vertices, 7, phase);
  for (const { vertices } of batches) gather(vertices, 9);

  function crosses({ data: m, i, j, k, phase }, ox, oy, oz, dx, dy, dz, blend) {
    const ax = m[i], ay = m[i + 1], az = m[i + 2];
    const ex = m[j] - ax, ey = m[j + 1] - ay, ez = m[j + 2] - az;
    const fx = m[k] - ax, fy = m[k + 1] - ay, fz = m[k + 2] - az;
    const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx;
    const det = ex * px + ey * py + ez * pz;
    if (det < 1e-8 && det > -1e-8) return false;
    const sx = ox - ax, sy = oy - ay, sz = oz - az;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return false;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex;
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) return false;
    const t = (fx * qx + fy * qy + fz * qz) / det;
    return t > 0 && t < 1 && sceneryVisibility(phase, blend) >= .5;
  }
  function blocks([ox, oy, oz], [tx, ty, tz], blend) {
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const steps = Math.ceil(4 * Math.hypot(dx, dz));
    let last;
    for (let n = 0; n <= steps; n++) {
      const cell = key(Math.floor(ox + dx * n / steps), Math.floor(oz + dz * n / steps));
      if (cell === last) continue;
      last = cell;
      if (cells.get(cell)?.some(face => crosses(face, ox, oy, oz, dx, dy, dz, blend))) return true;
    }
    return false;
  }
  function floor(x, z, top, bottom) {
    let best;
    for (const { data: m, i, j, k } of cells.get(key(Math.floor(x), Math.floor(z))) ?? []) {
      const ax = m[i] - x, az = m[i + 2] - z, bx = m[j] - x, bz = m[j + 2] - z, cx = m[k] - x, cz = m[k + 2] - z;
      const u = bx * cz - bz * cx, v = cx * az - cz * ax, w = ax * bz - az * bx, sum = u + v + w;
      if (Math.abs(sum) < 1e-8 || (u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) continue;
      const y = (u * m[i + 1] + v * m[j + 1] + w * m[k + 1]) / sum;
      if (y <= top && y >= bottom && !(y <= best)) best = y;
    }
    return best;
  }
  function tears([x, y, z], rays, blend) {
    const painted = rays.filter(([dx, dy, dz]) => sky.some(face => crosses(face, x, y, z, dx, dy, dz, blend))).length;
    return painted > 0 && painted < rays.length;
  }
  return { blocks, tears, floor };
}
