const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const square = (n) => n * n;

function workspace(width, height) {
  const size = width * height;
  return {
    width, height,
    value: new Int16Array(size), alpha: new Int16Array(size), tint: new Int16Array(size),
    slope: new Float32Array(size), power: new Float32Array(size), normal: new Int32Array(size),
    peak: new Uint8Array(size), ridge: new Uint8Array(size), shift: new Float32Array(size),
  };
}

function gradients(data, { width: w, height: h, value, alpha, tint, slope, power, normal }) {
  const size = w * h;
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
        dx = -ax;
        dy = -ay;
      }
      const horizontal = Math.abs(dx) > Math.abs(dy);
      normal[i] = horizontal ? Math.sign(dx) : Math.sign(dy) * w;
      slope[i] = horizontal ? dy / dx : dy ? dx / dy : 0;
      power[i] = Math.sqrt(square(dx) + square(dy));
    }
  }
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

export function createTracer() {
  let temp;
  return (image, options) => {
    const { width, height, data } = image;
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
        width < 1 || height < 1 || data?.length !== width * height * 4)
      throw RangeError("Supply RGBA pixels with matching width and height.");
    if (temp?.width !== width || temp.height !== height) temp = workspace(width, height);
    else {
      temp.peak.fill(0);
      temp.ridge.fill(0);
    }
    gradients(data, temp);
    return contours(temp, options);
  };
}

export function traceImage(image, options) {
  return createTracer()(image, options);
}

function contours(temp, { detail = 0.5, simplify } = {}) {
  const { width, height, power, normal, slope, peak, ridge, shift } = temp;
  const w = width;
  const scale = Math.max(1, Math.min(w, height) / 540);
  detail = Number.isFinite(detail) ? clamp(detail, 0, 1) : 0.5;
  const high = 350 - 292 * detail;
  const low = high * 0.42;
  for (let i = w + 1; i < power.length - w - 1; i++) {
    const v = power[i];
    if (v < low) continue;
    const n = Math.abs(normal[i]);
    const a = power[i - n], b = power[i + n];
    if (v <= a || v < b) continue;
    shift[i] = (b - a) / (2 * (2 * v - a - b));
    peak[i] = 1;
  }
  for (let i = w + 1; i < peak.length - w; i++) {
    if (!peak[i]) continue;
    const step = normal[i];
    for (let k = 1; k <= 4; k++) {
      const j = i - k * step;
      if (Math.abs(step) === 1 && Math.abs(j % w - i % w) !== k) break;
      if (!peak[j]) continue;
      const width = k + Math.sign(step) * (shift[i] - shift[j]);
      if (width > 3.27 * Math.sqrt(1 + square(slope[i]))) break;
      if (k > 1 && normal[j] === -step && power[j] > high * 0.7 && power[i] > high * 0.7) {
        peak[i] = peak[j] = 0;
        const mid = i - Math.floor(k / 2) * step;
        ridge[mid] = 1;
        normal[mid] = step;
        slope[mid] = 0;
        shift[mid] = 0.5 * (shift[i] + shift[j] - (k % 2) * Math.sign(step));
      }
      break;
    }
  }
  for (let i = w; i < peak.length - w; i++) if (ridge[i]) {
    peak[i] = 1;
    power[i] = 850;
  }
  const steps = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const gaps = [];
  for (let x = -2; x <= 2; x++)
    for (let y = -2; y <= 2; y++)
      if (Math.max(Math.abs(x), Math.abs(y)) === 2) gaps.push(x + y * w);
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
      if (!next && incoming) {
        for (const step of gaps) {
          const j = i + step;
          if (!peak[j]) continue;
          const x = j % w - i % w, y = Math.round((j - i) / w);
          const dx = i % w - (i - incoming) % w, dy = Math.round(incoming / w);
          const score = (x * dx + y * dy) / Math.hypot(x, y);
          if (Math.abs(x) > 2 || score < 0.44 || score <= best) continue;
          next = j;
          best = score;
        }
      }
      if (!next) break;
      peak[next] = 0;
      line.push(next);
      incoming = Math.sign(next % w - i % w) + Math.sign(Math.round((next - i) / w)) * w;
      i = next;
    }
    return line;
  }
  const paths = [];
  for (let i = w; i < peak.length - w; i++) {
    if (!peak[i] || power[i] < high) continue;
    peak[i] = 0;
    const ids = walk(i).reverse().concat(i, walk(i));
    if (ids.length < Math.max(4, scale * (7 - detail * 4))) continue;
    const points = ids.map((j) => {
      const horizontal = Math.abs(normal[j]) === 1;
      return [j % w + 0.5 + (horizontal ? 1 : slope[j]) * shift[j],
        Math.floor(j / w) + 0.5 + (horizontal ? slope[j] : 1) * shift[j],
        scale * (0.44 + Math.min(power[j] / 550, 1.25))];
    });
    const a = points[0], b = points.at(-1);
    if (ids.length > 7 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.6) points.push(a);
    const path = simplifyPath(points, simplify ?? 0.75 * scale);
    if (path.length > 3 || path[0] !== path.at(-1)) paths.push(path);
  }
  return { width, height, paths };
}

function samples(path, length, budget, weight, closed) {
  const visible = Math.min(length, budget);
  const taper = closed && visible === length ? 0 : Math.min(visible / 3, 6 * weight);
  const out = [];
  function point(x, y, force, at) {
    const fade = taper ? clamp(Math.min(at, visible - at) / taper, 0, 1) : 1;
    out.push([x, y, force * 0.5 * weight * Math.sqrt(fade)]);
  }
  let at = 0;
  point(...path[0], 0);
  for (let i = 1; i < path.length && at < visible; i++) {
    const [x, y, p] = path[i - 1], [u, v, q] = path[i];
    const len = Math.hypot(u - x, v - y);
    if (!len) continue;
    const add = (s) => {
      const t = (s - at) / len;
      point(x + t * (u - x), y + t * (v - y), p + t * (q - p), s);
    };
    const end = Math.min(at + len, visible);
    if (taper > at && taper < end) add(taper);
    if (visible - taper > at && visible - taper < end) add(visible - taper);
    add(end);
    at += len;
  }
  return out;
}

function brush(points, emit) {
  const end = points.length - 1;
  const closed = points[0][2] > 0;
  const edge = (i, sign) => {
    const [x, y, r] = points[i];
    if (!r) return [x, y];
    const a = points[i === 0 && closed ? end - 1 : i - 1];
    const b = points[i === end && closed ? 1 : i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const k = sign * r / (Math.hypot(dx, dy) || 1);
    return [x + dy * k, y - dx * k];
  };
  for (const side of [1, -1]) {
    let i = side === 1 ? 0 : end;
    let a = edge(i, side);
    emit(side === 1 ? "M" : "L", ...a);
    for (i += side; i >= 0 && i <= end; i += side) {
      const b = edge(i, side);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const r = Math.min(0.5, 2.5 / (Math.hypot(dx, dy) || 1));
      if (i !== (side === 1 ? 1 : end - 1))
        emit("Q", a[0], a[1], a[0] + r * dx, a[1] + r * dy);
      if (i === 0 || i === end) emit("L", ...b);
      else if (r < 0.5 || i === (side === 1 ? 1 : end - 1))
        emit("L", b[0] - r * dx, b[1] - r * dy);
      a = b;
    }
  }
  emit("Z");
}

function render(trace, { progress = 1, weight = 1 }, emit) {
  if (!(progress > 0 && weight > 0) || !Number.isFinite(weight)) return;
  let total = 0;
  const lengths = trace.paths.map((path) => {
    let length = 0;
    for (let i = 1; i < path.length; i++)
      length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    total += length;
    return length;
  });
  let budget = progress >= 1 ? Infinity : total * progress;
  for (let i = 0; i < lengths.length && budget > 0; i++) {
    const path = trace.paths[i];
    const first = path[0], last = path.at(-1);
    const closed = first[0] === last[0] && first[1] === last[1];
    brush(samples(path, lengths[i], budget, weight, closed), emit);
    budget -= lengths[i];
  }
}

const ink = "#20162c";

export function drawTrace(ctx, trace, options = {}) {
  ctx.save();
  ctx.fillStyle = options.color ?? ink;
  render(trace, options, (command, x, y, u, v) => {
    if (command === "M") {
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else if (command === "L") ctx.lineTo(x, y);
    else if (command === "Q") ctx.quadraticCurveTo(x, y, u, v);
    else {
      ctx.closePath();
      ctx.fill();
    }
  });
  ctx.restore();
}

export function traceSvg(trace, options = {}) {
  const { width, height } = trace;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw RangeError("Supply positive integer dimensions.");
  const color = options.color ?? ink;
  if (!/^[a-zA-Z0-9#(),. %/+-]+$/.test(color) || /url\s*\(/i.test(color))
    throw TypeError("Supply a solid ink color.");
  const round = (n) => Math.round(100 * n) / 100;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="${color}">`;
  render(trace, options, (command, x, y, u, v) => {
    if (command === "M") svg += '<path d="';
    if (command === "Z") svg += 'Z"/>';
    else {
      svg += command + round(x) + " " + round(y);
      if (command === "Q") svg += " " + round(u) + " " + round(v);
    }
  });
  return svg + "</svg>";
}
