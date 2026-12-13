import { trace } from "./brush.mjs";

// Trace across the local brightness gradient. Stop if the brush encounters
// an edge or a sharp turn. Both halves start at the same fixed seed.
export function follow(light, w, h, x, y, count, step, width) {
  const center = light[Math.floor(y) * w + Math.floor(x)];
  const points = [[x, y, width]];
  for (const sign of [-1, 1]) {
    let u = x,
      v = y,
      dx = 0,
      dy = 0;
    for (let j = 1; j <= count; j++) {
      if (u < 2 || u >= w - 2 || v < 2 || v >= h - 2) break;
      const k = Math.floor(v) * w + Math.floor(u);
      let a = light[k - w] - light[k + w],
        b = light[k + 1] - light[k - 1];
      const len = Math.hypot(a, b);
      if (len < 2) break;
      const turn = (dx * a + dy * b) / len;
      if (j > 1 && Math.abs(turn) < 0.45) break;
      const scale = (j === 1 ? sign : Math.sign(turn)) / len;
      dx = a * scale;
      dy = b * scale;
      u += dx * step;
      v += dy * step;
      if (
        u < 0 ||
        v < 0 ||
        u >= w ||
        v >= h ||
        Math.abs(light[Math.floor(v) * w + Math.floor(u)] - center) > 22
      )
        break;
      const point = [u, v, width * (1 - j / (count + 1))];
      if (sign < 0) points.unshift(point);
      else points.push(point);
    }
  }
  return points;
}

export function surface(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}

export function seed(n) {
  const v = Math.sin(n * 127.1 + 13.7) * 43758.5453;
  return v - Math.floor(v);
}

function strokes(ctx, pixels, light, w, h, pencil) {
  const out = surface(w * 2, h * 2);
  if (pencil) {
    out.fillStyle = "#f2e6cc";
    out.fillRect(0, 0, w * 2, h * 2);
    out.globalAlpha = 0.13;
    out.drawImage(ctx.canvas, 0, 0);
  } else out.drawImage(ctx.canvas, 0, 0);
  out.scale(2, 2);
  for (let i = 0; i < 58000; i++) {
    const x = 2 + Math.floor(seed(i) * (w - 4)),
      y = 2 + Math.floor(seed(i + 161923) * (h - 4)),
      k = y * w + x;
    const slope =
      Math.abs(light[k - 1] - light[k + 1]) +
      Math.abs(light[k + w] - light[k - w]);
    if (slope < (pencil ? 10 : 4)) continue;
    const width = pencil ? 0.5 + seed(2 * i) * 0.8 : 1.7 + seed(2 * i) * 4;
    const path = follow(light, w, h, x, y, pencil ? 6 : 4, 1.5, width);
    if (path.length < 3) continue;
    out.globalAlpha = pencil ? Math.min(0.64, slope / 190) : 0.46;
    trace(
      out,
      path,
      pencil
        ? "#43364a"
        : "rgb(" +
            pixels[k * 4] +
            " " +
            pixels[k * 4 + 1] +
            " " +
            pixels[k * 4 + 2] +
            ")",
    );
  }
  return out.canvas;
}

// Compute the direction field once per background. Animated paint is separate.
export function paint(image, pond = false) {
  const w = 836,
    h = 470;
  const ctx = surface(w * 2, h * 2);
  ctx.drawImage(image, 0, 0, w * 2, h * 2);
  if (pond) {
    const glaze = ctx.createLinearGradient(0, 0, 0, 940);
    glaze.addColorStop(0, "#0f1e43");
    glaze.addColorStop(0.31, "#234272");
    glaze.addColorStop(0.57, "#0c244a");
    glaze.addColorStop(0.86, "#191426");
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glaze;
    ctx.fillRect(0, 0, 1672, 940);
    ctx.globalCompositeOperation = "color-dodge";
    ctx.globalAlpha = 0.32;
    ctx.drawImage(image, 0, 0, w * 2, h * 2);
  }
  const small = surface(w, h);
  small.drawImage(ctx.canvas, 0, 0, w, h);
  const pixels = small.getImageData(0, 0, w, h).data;
  const light = new Float32Array(w * h);
  for (let i = 0; i < light.length; i++)
    light[i] =
      0.24 * pixels[i * 4] +
      0.58 * pixels[i * 4 + 1] +
      0.18 * pixels[i * 4 + 2];
  const cache = new Map();
  return (pencil) => {
    if (!cache.has(pencil))
      cache.set(pencil, strokes(ctx, pixels, light, w, h, pencil));
    return cache.get(pencil);
  };
}

// Paper grain stays registered to the canvas, even in a paused shot.
export function paper() {
  const tile = surface(256, 256);
  const data = tile.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    data.data.fill(seed(i) * 255, i, i + 3);
    data.data[i + 3] = 30;
  }
  tile.putImageData(data, 0, 0);
  return tile.createPattern(tile.canvas, "repeat");
}
