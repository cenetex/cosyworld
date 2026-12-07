// Depth parallax for a painted backdrop: the still is redrawn with a depth map
// (white near, black far) so near ground slides over far ground as the pointer
// or the phone tilts, and drifts slowly when nothing moves. Presentation only.

export const REACH = 0.016;
export const IDLE_MS = 16000;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The still stays for reduced motion, a missing WebGL and weak phones.
export function parallaxMode({ webgl, reduced, weak }) {
  return webgl && !reduced && !weak ? "live" : "still";
}

export function weakDevice({ deviceMemory, hardwareConcurrency, saveData } = {}) {
  return Boolean(saveData) || deviceMemory < 4 || hardwareConcurrency < 4;
}

// The painting is drawn a little larger so a shift never shows its edge.
export const parallaxZoom = (reach = REACH) => 1 + reach * 1.2;

// The shift, in painting widths, a sample of full depth moves. Pointer and tilt
// are -1..1; the idle drift is a slow figure of eight that fades out as soon as
// the viewer aims at something.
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

// Moves a value toward its target over time, never past it.
export function easeToward(from, to, seconds, rate = 5) {
  const step = 1 - Math.exp(-rate * Math.max(0, seconds));
  return from.map((v, i) => v + (to[i] - v) * step);
}

// A phone held upright rests at about 45 degrees beta.
export function tiltAim({ beta, gamma }) {
  if (typeof beta !== "number" || typeof gamma !== "number") return [0, 0];
  return [clamp(gamma / 30, -1, 1), clamp((beta - 45) / 30, -1, 1)];
}

// A place's authored depth entry (stage-light.json) applies to its one painting.
export function depthMapFor(depth, source) {
  const painting = String(source || "").replace(/^\.\//, "");
  return depth?.map && depth.painting === painting ? depth.map : null;
}

// Rolling mean of recent frame times, in milliseconds.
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
