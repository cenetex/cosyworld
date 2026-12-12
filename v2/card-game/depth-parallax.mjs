
export const REACH = 0.016;
export const IDLE_MS = 16000;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function parallaxMode({ webgl, reduced, weak }) {
  return webgl && !reduced && !weak ? "live" : "still";
}

export function weakDevice({ deviceMemory, hardwareConcurrency, saveData } = {}) {
  return Boolean(saveData) || deviceMemory < 4 || hardwareConcurrency < 4;
}

export const parallaxZoom = (reach = REACH) => 1 + reach * 1.2;

export function parallaxOffset({ aim = [0, 0], time = 0, reach = REACH } = {}) {
  const [ax, ay] = aim.map((v) => clamp(v, -1, 1));
  const hold = clamp(Math.hypot(ax, ay) * 4, 0, 1);
  const turn = (2 * Math.PI * time) / IDLE_MS;
  const idle = [Math.sin(turn) * 0.45, Math.sin(turn * 2) * 0.2];
  return [
    clamp(ax + idle[0] * (1 - hold), -1, 1) * reach,
    clamp(ay + idle[1] * (1 - hold), -1, 1) * reach,
  ];
}

export function easeToward(from, to, seconds, rate = 5) {
  const step = 1 - Math.exp(-rate * Math.max(0, seconds));
  return from.map((v, i) => v + (to[i] - v) * step);
}

export function tiltAim({ beta, gamma }) {
  if (typeof beta !== "number" || typeof gamma !== "number") return [0, 0];
  return [clamp(gamma / 30, -1, 1), clamp((beta - 45) / 30, -1, 1)];
}

export function depthMapFor(depth, source) {
  const painting = String(source || "").replace(/^\.\//, "");
  return depth?.map && depth.painting === painting ? depth.map : depth?.profiles?.[painting] ?? null;
}


// A ground plane approaches the viewer below the horizon. Doorways reveal
// distant scenery through the wall. Feather their boundaries to avoid seams.
export function depthAt({ floor, openings }, x, y) {
  const near = clamp((y - floor) / (100 - floor), 0, 1);
  let distance = 0;
  for (const [left, top, right, bottom] of openings) {
    const inside = Math.min(x - left, right - x, y - top, bottom - y);
    const t = clamp((inside + 1.5) / 3, 0, 1);
    distance = Math.max(distance, t * t * (3 - 2 * t));
  }
  return 0.48 + 0.5 * near - 0.4 * distance;
}

export function frameMeter(size = 120) {
  const times = [];
  return {
    add(ms) {
      times.push(ms);
      if (times.length > size) times.shift();
    },
    mean: () => times.reduce((sum, ms) => sum + ms, 0) / (times.length || 1),
    worst: () => Math.max(0, ...times),
  };
}
