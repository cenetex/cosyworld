const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const square = (n) => n * n;

function gradients(data, w, h) {
  const size = w * h;
  const value = new Int16Array(size), alpha = new Int16Array(size), tint = new Int16Array(size);
  const power = new Float32Array(size), normal = new Int32Array(size);
  for (let i = 0, k = 0; i < size; i++, k += 4) {
    const a = data[k + 3], r = data[k], g = data[k + 1], b = data[k + 2];
    alpha[i] = a;
    value[i] = ((r * 77 + g * 150 + b * 29) * a) >> 16;
    tint[i] = ((r - b) * a) >> 9;
  }
  for (let y = 1; y < h - 1; y++) {
    for (let i = y * w + 1, end = i + w - 2; i < end; i++) {
      const a = i - w, b = i + w;
      let dx = value[a + 1] - value[a - 1] + value[b + 1] - value[b - 1] + 2 * (value[i + 1] - value[i - 1]);
      let dy = value[b + 1] - value[a + 1] + value[b - 1] - value[a - 1] + 2 * (value[b] - value[a]);
      const ax = alpha[a + 1] - alpha[a - 1] + alpha[b + 1] - alpha[b - 1] + 2 * (alpha[i + 1] - alpha[i - 1]);
      const ay = alpha[b + 1] - alpha[a + 1] + alpha[b - 1] - alpha[a - 1] + 2 * (alpha[b] - alpha[a]);
      const tx = 3 * (tint[i + 1] - tint[i - 1]), ty = 3 * (tint[b] - tint[a]);
      if (square(tx) + square(ty) > square(dx) + square(dy)) {
        dx = tx;
        dy = ty;
      }
      if (square(ax) + square(ay) > square(dx) + square(dy)) {
        dx = ax;
        dy = ay;
      }
      const x = Math.sign(dx), v = Math.sign(dy) * w;
      normal[i] = Math.abs(dx) > 2 * Math.abs(dy) ? x : Math.abs(dy) > 2 * Math.abs(dx) ? v : x + v;
      power[i] = Math.sqrt(square(dx) + square(dy));
    }
  }
  return { power, normal };
}

function simplifyPath(points, error) {
  const end = points.length - 1;
  const pending = [0, end], keep = new Uint8Array(points.length);
  keep[0] = keep[end] = 1;
  while (pending.length) {
    const b = pending.pop(), a = pending.pop();
    const [x, y] = points[a], dx = points[b][0] - x, dy = points[b][1] - y;
    const span = square(dx) + square(dy) || 1;
    let best = square(error), cut = -1;
    for (let i = a + 1; i < b; i++) {
      const u = points[i][0] - x, v = points[i][1] - y;
      const t = clamp((u * dx + v * dy) / span, 0, 1);
      const distance = square(u - t * dx) + square(v - t * dy);
      if (distance > best) {
        cut = i;
        best = distance;
      }
    }
    if (cut !== -1) {
      keep[cut] = 1;
      pending.push(a, cut, cut, b);
    }
  }
  return points.filter((_, i) => keep[i]);
}

export function traceImage({ width, height, data }, { detail = 0.5, simplify } = {}) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 1 || height < 1 || data?.length !== width * height * 4)
    throw RangeError("Supply RGBA pixels with matching width and height.");
  const w = width, { power, normal } = gradients(data, w, height);
  const peak = new Uint8Array(power.length);
  const scale = Math.max(1, Math.min(w, height) / 540);
  const high = 350 - 292 * clamp(detail, 0, 1);
  const low = high * 0.42;
  for (let i = w; i < power.length - w; i++) {
    const n = Math.abs(normal[i]), v = power[i];
    if (v >= low && v > power[i - n] && v >= power[i + n]) peak[i] = 1;
  }
  const steps = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  function walk(i) {
    const line = [];
    let incoming = 0;
    while (i !== 0) {
      let next = 0, best = -Infinity;
      for (const step of steps) {
        const j = i + step;
        if (!peak[j]) continue;
        const score = Math.min(power[j], high * 2) / high + (incoming === step ? 2 : 0)
          + (step === 1 || step === -1 || Math.abs(step) === w ? 0.7 : 0);
        if (score > best) {
          best = score;
          next = j;
        }
      }
      if (!next) break;
      peak[next] = 0;
      line.push(next);
      incoming = next - i;
      i = next;
    }
    return line;
  }
  const paths = [];
  for (let i = w; i < peak.length - w; i++) {
    if (!peak[i] || power[i] < high) continue;
    peak[i] = 0;
    const ids = walk(i).reverse();
    ids.push(i, ...walk(i));
    if (ids.length < Math.max(4, scale * (7 - detail * 4))) continue;
    const points = ids.map((j) => {
      const n = Math.abs(normal[j]), l = power[j - n], r = power[j + n];
      const delta = (r - l) / (2 * (2 * power[j] - l - r));
      return [j % w + 0.5 + (n === w ? 0 : n === w - 1 ? -delta : delta),
        Math.floor(j / w) + 0.5 + (n === 1 ? 0 : delta),
        scale * (0.44 + Math.min(power[j] / 550, 1.25))];
    });
    paths.push(simplifyPath(points, simplify ?? 0.75 * scale));
  }
  return { width, height, paths };
}
