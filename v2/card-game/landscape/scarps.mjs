import { noise } from "./relief.mjs";
import { smoothStep } from "./surfaces.mjs";

const mix = (a, b, t) => a + (b - a) * t;

// Greek land outside Thebes: limestone benches broken by steep scarps, high
// ridges and cliffs. Farmland ("fields": the Argolid, Thebes' Boeotian
// plain) keeps its gentle rolling ground.
// `fall` is how far land drops away below a walk where a camera looks across
// it: the walk runs on a ledge above a gorge or the sea instead of a plain.
const relief = {
  ridge: { height: 24, fall: 13, bench: 2.6, start: 2.6, reach: 7 },
  wild: { height: 15, fall: 9, bench: 2.2, start: 2.8, reach: 8 },
  coast: { height: 17, fall: 8, bench: 2.4, start: 2.8, reach: 8 },
  town: { height: 11, fall: 5, bench: 1.7, start: 3.2, reach: 9 },
};

function ridged(roll, x, z) {
  let sum = 0, amp = 1, total = 0;
  for (let o = 0; o < 4; o++) {
    const n = 1 - Math.abs(2 * noise(roll, x + 31.7 * o, z - 17.9 * o) - 1);
    sum += amp * n * n;
    total += amp;
    amp *= 0.5;
    x *= 2.1;
    z *= 2.1;
  }
  return sum / total;
}

export const steepForm = form => Object.hasOwn(relief, form);

// Height above the nearest path for a cell `d` units from it. Benches with
// sharp risers read as layered limestone; the noise is warped so the scarps
// curve instead of following the cell grid.
const benches = (raw, bench) => {
  const level = Math.abs(raw) / bench, floor = Math.floor(level), rise = smoothStep((level - floor - 0.58) / 0.3);
  return Math.sign(raw) * mix(Math.abs(raw), (floor + rise) * bench, 0.78);
};

// Height of a cell `d` units from the nearest walk at path height `y`, kept
// under `cap` (the camera lines over it). Benches with sharp risers read as
// layered limestone; the noise is warped so scarps curve off the cell grid.
// Where a camera looks over the cell, the land falls away instead of rising.
export function scarpHeight(roll, form, u, v, d, y, cap) {
  const { height, fall, bench, start, reach } = relief[form];
  const wx = u + 9 * (noise(roll, u / 31 + 4.1, v / 31) - 0.5), wz = v + 9 * (noise(roll, u / 31, v / 31 + 8.3) - 0.5);
  const land = ridged(roll, wx / 26, wz / 26);
  const shape = (0.3 + 0.7 * land) * smoothStep((d - start) / reach);
  const up = y + benches(height * shape, bench);
  if (up <= cap) return up;
  const down = Math.min(cap, y + benches(-fall * (0.4 + 0.6 * land) * smoothStep((d - start - 0.6) / 6), bench));
  return mix(cap, down, smoothStep((up - cap) / 5));
}

// Pale limestone on steep faces, tinted ochre on some benches.
export function rockTone(color, slope, u, v) {
  const exposure = smoothStep((slope - 0.75) / 1.1);
  const band = 0.5 + 0.5 * Math.sin(v * 0.31 + u * 0.07);
  const stone = [mix(0.83, 0.79, band), mix(0.79, 0.66, band), mix(0.71, 0.5, band)];
  return color.map((n, i) => mix(n, stone[i], exposure * 0.85));
}
