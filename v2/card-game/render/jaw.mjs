import { panelEnds } from "./portrait-ink.mjs";

const right = [0.85208807, 0.03199454, -0.52241964];
const up = [-0.09994666, 0.98970905, -0.10240441];
const forward = [0.51376706, 0.13947167, 0.84651702];
const seamStart = 2491, seamEnd = 2519, gumStart = 2572;
const gape = 0.92, chin = 0.34, lift = 0.1, purse = 0.13;

const smooth = (a, b, value) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (u) => Math.max(0, 1 - u * u) ** 2;

function face(points, i, out) {
  const a = points[3 * i] * 100 + 7.90465064;
  const b = points[3 * i + 1] * 100 - 163.98259427;
  const c = points[3 * i + 2] * 100 - 0.22925112;
  out[0] = right[0] * a + right[1] * b + right[2] * c;
  out[1] = up[0] * a + up[1] * b + up[2] * c;
  out[2] = forward[0] * a + forward[1] * b + forward[2] * c;
  return out;
}

export function jawHinge(position, open) {
  if (!(open > 0.002)) return null;
  const at = [0, 0, 0];
  const seam = Array.from({ length: seamEnd - seamStart }, (_, k) => face(position, seamStart + k, at).slice(0, 2))
    .sort((a, b) => a[0] - b[0]);
  const [first, last] = [seam[0], seam.at(-1)];
  const middle = (first[0] + last[0]) / 2, half = Math.max(0.3, (last[0] - first[0]) / 2);
  const line = (x) => {
    let k = 1;
    while (k < seam.length - 1 && seam[k][0] < x) k++;
    const [a, b] = [seam[k - 1], seam[k]];
    const t = Math.max(0, Math.min(1, (x - a[0]) / Math.max(1e-4, b[0] - a[0])));
    return a[1] + t * (b[1] - a[1]);
  };
  function shift(x, y, z, layer, out) {
    const u = Math.min(1, Math.abs(x - middle) / half);
    const arch = Math.sqrt(1 - u ** 2.4), above = y - line(x);
    const front = smooth(2, 6, z);
    const near = bell(above / 2.6) * bell((x - middle) / 4.2);
    const jaw = chin * bell((x - middle) / 8.5);
    let drop = 0, sink = 0;
    if (layer === "lower") drop = gape * arch;
    else if (layer === "upper") drop = -lift * arch;
    else if (layer === "teeth") drop = arch * (0.3 * arch - lift);
    else {
      const below = smooth(0.1, -0.35, above), far = smooth(-0.6, -3, above);
      drop = below * (gape * arch * (1 - far) + jaw * far) - lift * arch * (1 - below) * bell(above / 1.6);
      if (layer === "skin") sink = 0.7 * arch * bell(above / 0.62);
    }
    out[0] = -open * purse * (x - middle) * near * front;
    out[1] = -open * drop * front;
    out[2] = -open * (sink + 0.3 * Math.max(0, drop) * (layer === "teeth" ? -0.2 : 1)) * front;
    return out;
  }
  const by = [0, 0, 0];
  function move(points, i, layer) {
    face(points, i, at);
    if (at[2] < 2 || at[1] > -2) return;
    shift(at[0], at[1], at[2], layer, by);
    for (let k = 0; k < 3; k++) points[3 * i + k] += 0.01 * (right[k] * by[0] + up[k] * by[1] + forward[k] * by[2]);
  }
  return {
    face() {
      const source = position.slice(0, 3 * panelEnds.lips);
      for (let i = 0; i < panelEnds.lips; i++)
        move(source, i, i < 1922 ? "skin" : i < panelEnds.skin ? "nose"
          : i < seamStart ? "lower" : i < seamEnd ? "upper" : i < gumStart ? "teeth" : i < 2669 ? "upper" : "lower");
      position.set(source);
    },
    beard(points) {
      for (let i = 0; i < points.length / 3; i++) move(points, i, "beard");
    },
  };
}
