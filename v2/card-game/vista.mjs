import { hash } from "./math.mjs";
import { effects } from "./shore-materials.mjs";

const person = 1.78, farthest = 420, most = 16000;
const seeded = (text, salt = 0) => hash([...text].reduce((sum, letter) => Math.imul(sum, 31) + letter.charCodeAt(0) | 0, 7), salt);
const spacing = away => .5 + .08 * away;

export async function surveyScene({ rooms = [], batches = [] }, at, breathe = () => {}) {
  let data = new Float32Array(4 * 4096), used = 0;
  const keep = (x, y, z, size) => {
    if (used === data.length) {
      const larger = new Float32Array(2 * used);
      larger.set(data);
      data = larger;
    }
    data[used++] = x; data[used++] = y; data[used++] = z; data[used++] = size;
  };
  function scatter(ax, ay, az, bx, by, bz, cx, cy, cz, seed, painted) {
    const x = (ax + bx + cx) / 3, y = (ay + by + cy) / 3, z = (az + bz + cz) / 3;
    const away = Math.hypot(x - at.x, z - at.z);
    const ab = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2;
    const bc = (cx - bx) ** 2 + (cy - by) ** 2 + (cz - bz) ** 2;
    const ca = (ax - cx) ** 2 + (ay - cy) ** 2 + (az - cz) ** 2;
    const long = Math.sqrt(Math.max(ab, bc, ca));
    if (away - long > farthest && !painted) return;
    const step = spacing(Math.max(0, away - .6 * long));
    if (long > 1.3 * step) {
      if (ab >= bc && ab >= ca) {
        const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
        scatter(ax, ay, az, mx, my, mz, cx, cy, cz, seed + 1, painted);
        scatter(mx, my, mz, bx, by, bz, cx, cy, cz, seed + 2, painted);
      } else if (bc >= ca) {
        const mx = (bx + cx) / 2, my = (by + cy) / 2, mz = (bz + cz) / 2;
        scatter(ax, ay, az, bx, by, bz, mx, my, mz, seed + 1, painted);
        scatter(ax, ay, az, mx, my, mz, cx, cy, cz, seed + 2, painted);
      } else {
        const mx = (ax + cx) / 2, my = (ay + cy) / 2, mz = (az + cz) / 2;
        scatter(ax, ay, az, bx, by, bz, mx, my, mz, seed + 1, painted);
        scatter(mx, my, mz, bx, by, bz, cx, cy, cz, seed + 2, painted);
      }
      return;
    }
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.hypot(nx, ny, nz) / (.5 * step * step) > seed * .618034 % 1) keep(x, y, z, painted ? -step : step);
  }
  async function gather(m, stride, phase) {
    for (let i = 0; i < m.length; i += 3 * stride) {
      if (i % (24000 * stride) === 0) await breathe();
      const painted = stride === 9 && m[i + 8] % 64 === effects.sky;
      const shown = stride === 9 ? Math.floor(m[i + 8] / 64) : phase ?? 0;
      if (shown === 1 || shown === 3) continue;
      const j = i + stride, k = j + stride;
      scatter(m[i], m[i + 1], m[i + 2], m[j], m[j + 1], m[j + 2], m[k], m[k + 1], m[k + 2], i / stride, painted);
    }
  }
  for (const { part, phase } of rooms) await gather(part.vertices, 7, phase);
  for (const { vertices } of batches) await gather(vertices, 9);
  const skip = Math.ceil(used / 4 / most);
  if (skip < 2) return data.subarray(0, used);
  const thin = new Float32Array(4 * Math.ceil(used / 4 / skip)), grown = Math.sqrt(skip);
  for (let i = 0, k = 0; i < used; i += 4 * skip, k += 4) {
    thin.set(data.subarray(i, i + 3), k);
    thin[k + 3] = data[i + 3] * grown;
  }
  return thin;
}

const styles = {
  up: { base: -.25, eye: .42, horizon: .72, near: .06, mid: .46, far: .08, sky: .26, cut: .8 },
  through: { base: .4, eye: 1.35, horizon: .6, near: .26, mid: .3, far: .16, sky: .2, cut: .15 },
  across: { base: 0, eye: .95, horizon: .66, near: .04, mid: .24, far: .24, sky: .42, cut: 1.2 },
  over: { base: .15, eye: 4.6, horizon: .2, near: .06, mid: .5, far: .3, sky: .12, cut: 1 },
};
const names = Object.keys(styles);
const sizes = [.15, .18, .21, .28];
const looks = [0, .3, -.3, .6, -.6, .9, -.9];

export function tasteOf(id) {
  const order = names.map((name, i) => [seeded(id, i + 1), name]).sort((a, b) => a[0] - b[0]).map(([, name]) => name);
  return name => order.indexOf(name);
}

export async function findVistas(splats, { id, point, before, rest, view }, breathe = () => {}) {
  const { w, h } = view, wide = w > h;
  const columns = wide ? 28 : 14, rows = wide ? 18 : 28, cw = w / columns, ch = h / rows;
  const depths = new Float32Array(columns * rows), levels = new Float32Array(columns * rows);
  const favoured = sizes[Math.floor(4 * seeded(id, 5))], leaning = seeded(id, 6) < .5 ? -1 : 1;
  const taste = tasteOf(id), restSize = view.project(point, rest).pixels;
  const ends = [0, 0];
  function shoot(name, size, yaw) {
    const style = styles[name], c = Math.cos(yaw), s = Math.sin(yaw);
    const probe = view.project({ x: point.x, y: point.y, z: point.z }, [point.x - 8 * s, point.y + style.eye, point.z + 8 * c, yaw, 1, 0]);
    const pixels = size * h / person, range = probe.pixels * probe.depth / pixels;
    const run = before ? (point.x - before.x) * c + (point.z - before.z) * s : 0;
    const way = Math.abs(run) > .02 ? Math.sign(run) : seeded(id) < .5 ? 1 : -1;
    const across = way * (wide ? .17 : .12) * w / pixels;
    const camera = [point.x - range * s + across * c, point.y + style.eye, point.z + range * c + across * s, yaw, 1, 0];
    const eyeLine = view.project({ x: point.x, y: camera[1], z: point.z }, camera).top;
    camera[5] = style.horizon - eyeLine / h;
    return { name, size, yaw, range, camera };
  }
  function look(shot) {
    const { camera: [ex, ey, ez, yaw], range, name, size } = shot, style = styles[name];
    const c = Math.cos(yaw), s = Math.sin(yaw), focal = size * h / person * range, skyline = style.horizon * h;
    depths.fill(Infinity);
    ends[0] = Infinity;
    ends[1] = -Infinity;
    for (let i = 0; i < splats.length; i += 4) {
      const dx = splats[i] - ex, dz = splats[i + 2] - ez, depth = dx * s - dz * c;
      if (Math.hypot(dx, dz) < .7 && Math.abs(splats[i + 1] - ey) < .8 && splats[i + 1] > point.y + .3) return false;
      const side = dx * c + dz * s;
      if (splats[i + 3] < 0) {
        const edge = depth < .35 ? Math.sign(side) * Infinity : w / 2 + side * focal / depth;
        ends[0] = Math.min(ends[0], edge);
        ends[1] = Math.max(ends[1], edge);
      }
      if (depth < .35) continue;
      const scale = focal / depth, left = w / 2 + side * scale, reach = .55 * Math.abs(splats[i + 3]) * scale;
      if (left + reach < 0 || left - reach > w) continue;
      const top = skyline - (splats[i + 1] - ey) * scale;
      if (top + reach < 0 || top - reach > h) continue;
      const a0 = Math.max(0, Math.round((left - reach) / cw)), a1 = Math.min(columns - 1, Math.max(Math.floor(left / cw), Math.round((left + reach) / cw) - 1));
      const b0 = Math.max(0, Math.round((top - reach) / ch)), b1 = Math.min(rows - 1, Math.max(Math.floor(top / ch), Math.round((top + reach) / ch) - 1));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const cell = b * columns + a;
        if (depth < depths[cell]) { depths[cell] = depth; levels[cell] = splats[i + 3] < 0 ? NaN : splats[i + 1]; }
      }
    }
    return true;
  }
  const torn = horizon => ends.some(edge => {
    if (!(edge > 0 && edge < w)) return false;
    const column = Math.floor(edge / cw);
    for (let b = 0; b < horizon; b++) for (let a = Math.max(0, column - 1); a <= Math.min(columns - 1, column + 1); a++) {
      const cell = b * columns + a;
      if (depths[cell] === Infinity || Number.isNaN(levels[cell])) return true;
    }
    return false;
  });
  function judge(shot) {
    const { name, size, range, yaw, camera } = shot, style = styles[name];
    if (!look(shot)) return Infinity;
    const foot = view.project(point, camera), figure = foot.left / cw, tall = person * foot.pixels;
    const f0 = Math.max(0, Math.floor((foot.top - tall) / ch)), f1 = Math.min(rows - 1, Math.floor((foot.top - .35 * tall) / ch));
    if (foot.top > .93 * h || foot.top - tall < .05 * h) return Infinity;
    const mine = Math.min(columns - 1, Math.max(0, Math.floor(figure)));
    let hidden = 0, crowd = 0, around = 0;
    for (let b = f0; b <= f1; b++) {
      if (depths[b * columns + mine] < Math.max(.8 * range, range - 1)) hidden++;
      for (const a of [mine - 1, mine, mine + 1]) if (a >= 0 && a < columns) {
        around++;
        if (depths[b * columns + a] < 1.6 * range) crowd++;
      }
    }
    if (hidden) return Infinity;
    const share = { near: 0, mid: 0, far: 0, sky: 0 }, horizon = Math.ceil(style.horizon * rows) + 1;
    let bulk = 0, empty = 0, sunk = 0, ground = 0, off = 0, cut = 0, middle = 0, painted = 0;
    const crest = [];
    for (let a = 0; a < columns; a++) {
      let top = rows;
      for (let b = 0; b < rows; b++) {
        const depth = depths[b * columns + a], level = levels[b * columns + a];
        if (depth === Infinity) {
          if (b >= horizon) empty++;
          else share.sky++;
          continue;
        }
        if (Number.isNaN(level)) {
          share.sky++;
          painted++;
          continue;
        }
        if (top === rows) top = b;
        const kind = depth < .55 * range ? "near" : depth > Math.max(24, 2.6 * range) ? "far" : "mid";
        share[kind]++;
        if (kind === "near" && level > point.y + .3) {
          bulk++;
          if (Math.abs(a - columns / 2) < columns / 5) middle++;
        }
        if (b >= horizon && depth < 1.5 * range && level < point.y - .35) sunk++;
        if (!b && kind === "mid") cut++;
        if (b >= .55 * rows && depth < 2 * range) {
          ground++;
          if (level < point.y - .18) off++;
        }
      }
      crest.push(top / rows);
    }
    if (painted > 1 && painted < share.sky || torn(horizon) || off > .1 * ground || bulk > .3 * columns * rows) return Infinity;
    const all = columns * rows, mean = crest.reduce((sum, n) => sum + n) / columns;
    const relief = Math.sqrt(crest.reduce((sum, n) => sum + (n - mean) ** 2, 0) / columns);
    const mix = ["near", "mid", "far", "sky"].reduce((sum, kind) => sum + Math.abs(share[kind] / all - style[kind]), 0);
    const turn = Math.abs(Math.atan2(Math.sin(yaw - rest[3]), Math.cos(yaw - rest[3])));
    const jump = turn < .52 && Math.max(restSize / foot.pixels, foot.pixels / restSize) < 1.4;
    return mix + style.base + style.cut * cut / columns - 1.6 * relief + .5 * crowd / around + 4 * empty / all + 1.2 * sunk / all +
      2.5 * middle / all + 6 * Math.max(0, bulk / all - .15) + jump + .3 * taste(name) + 1.5 * Math.abs(size - favoured) +
      .25 * (Math.sin(yaw - rest[3]) * leaning < 0) +
      2 * Math.max(0, share.sky / all - .42) + .4 * (1 - Math.cos(turn));
  }
  const found = [];
  for (const name of names) {
    for (const size of sizes) for (const yaw of looks) {
      await breathe();
      const shot = shoot(name, size, rest[3] + yaw);
      const cost = judge(shot);
      if (cost < Infinity) found.push({ ...shot, cost });
    }
  }
  found.sort((a, b) => a.cost - b.cost);
  const kept = [];
  for (const shot of found) {
    if (kept.length === 8) break;
    if (!kept.some(k => k.name === shot.name && Math.abs(Math.sin((k.yaw - shot.yaw) / 2)) < .3)) kept.push(shot);
  }
  return kept;
}
