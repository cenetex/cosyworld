export const panelEnds = { skin: 2438, lips: 2784, eyes: 3987, lids: 4491 };

const lips = [
  ["mouth", 2438, 2519],
  ["teeth", 2519, 2600],
  ["upperLip", 2600, 2669],
  ["lowerLip", 2669, 2735],
  ["lipLight", 2735, 2784],
];

const eye = [
  ["white", 2784, 2917],
  ["iris", 2917, 3029],
  ["pupil", 3029, 3106],
  ["spark", 3106, 3163],
  ["lash", 3163, 3212],
  ["waterline", 3212, 3231],
  ["crease", 3231, 3269],
  ["lash", 3269, 3303],
  ["brow", 3303, 3384],
];

const leftIndex = (index) => index + (index >= 3106 ? 603 : 600);

export const fields = [
  ...lips,
  ...eye,
  ...eye.map(([name, lo, hi]) => [name, leftIndex(lo), leftIndex(hi)]),
];

const names = [...new Set(fields.map(([name]) => name))];
export const inks = Object.fromEntries(names.map((name, i) => [name, i + 1]));

export const scalpInk = names.length + 1, plateInk = scalpInk + 1, glassInk = plateInk + 1;

export function plateHead(appearance) {
  const metal = appearance?.metal ?? (appearance?.cut === "chassis" ? "robot" : []);
  const parts = typeof metal === "string" ? [metal] : Array.isArray(metal) ? metal : Object.keys(metal);
  return parts.includes("head") || parts.includes("robot");
}

export function portraitInk(positions, hair, plate) {
  const bytes = new Uint8Array(positions.length);
  function height(index) {
    const i = 3 * index;
    const y = -0.099947 * (positions[i] * 100 + 7.90465)
      + 0.989709 * (positions[i + 1] * 100 - 163.98259)
      - 0.102404 * (positions[i + 2] * 100 - 0.22925);
    return Math.round(Math.min(255, Math.max(0, -25.5 * y)));
  }
  const nose = height(665), lip = height(2759);
  for (let i = 0; i < panelEnds.lids; i++) {
    if (i === panelEnds.skin) i = panelEnds.eyes;
    bytes[3 * i] = nose;
    bytes[3 * i + 1] = lip;
    if (plate) bytes[3 * i + 2] = plateInk;
    else if ((hair === "tonsure" || hair === "bald") && i < panelEnds.skin) bytes[3 * i + 2] = scalpInk;
  }
  for (const [name, start, end] of fields) {
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;
    const points = [];
    for (let i = 3 * start; i < 3 * end; i += 3) {
      const a = positions[i],
        b = positions[i + 1],
        c = positions[i + 2];
      const x = a * 0.852088 + b * 0.031995 - c * 0.52242;
      const y = -a * 0.099947 + b * 0.989709 - c * 0.102404;
      points.push(x, y);
      left = Math.min(x, left);
      right = Math.max(x, right);
      bottom = Math.min(y, bottom);
      top = Math.max(y, top);
    }
    for (let i = start; i < end; i++) {
      const j = (i - start) * 2;
      bytes[3 * i] = Math.round(
        (255 * (points[j] - left)) / Math.max(1e-7, right - left),
      );
      bytes[3 * i + 1] = Math.round(
        (255 * (points[j + 1] - bottom)) / Math.max(1e-7, top - bottom),
      );
      bytes[3 * i + 2] = plate && name === "white" ? glassInk : inks[name];
    }
  }
  return bytes;
}
