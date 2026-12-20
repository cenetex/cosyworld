import { approachVault, isVault } from "./portals.mjs";
import { spiral } from "./spiral.mjs";

const fans = {
  "greek-argos-tomb": {
    "greek-argos-palace": [0, 8.5, 2.1, 14],
  },
  "greek-scylla": {
    "greek-troy-beach": [-6, 1, -11, 10],
  },
  "greek-ajax-landing": {
    "greek-greek-camp": [-6, 2, -9, 11],
  },
  "greek-battlefield": {
    "greek-polynices-hollow": [1.5, -5, -1.5, -11.5],
  },
  clearing: {
    belfry: [-9, -2, -20, -1],
    pavilion: [-5, -7, -9, -11],
    theatre: [-6, 6, -10, 5],
    pond: [1, -7, 8, -16.98],
    loft: [13, -6, 35, -8],
    glasshouse: [12, 1, 20, 10],
    hill: [4, 8, 11, 9],
  },
  // Out of the shrine's back gate the walk runs straight on east between Mycenae and
  // the jury house, and past the front of the farm, to Corinth: no loop back south.
  "greek-argos-sanctuary": {
    "greek-corinth": [13, -12, 40, -7],
  },
  "greek-argive-jury": {
    "greek-mycenae-palace": [5, -2, 11, -2],
    "greek-argive-farm": [6, 1, 12, -4],
    "greek-argos-sanctuary": [-11, 1, -19, 16],
  },
};

export function foldTrail(points, left, right, kind) {
  const forward = fans[left]?.[right], controls = forward ?? fans[right]?.[left];
  if (!controls && (isVault(left) || isVault(right))) return approachVault(points, isVault(right));
  const a = points[0], b = points.at(-1);
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const size = Math.hypot(dx, dz);
  if (size < 12 || left === "greek-cithaeron-shrine" || left === "ruby-high-courtyard") return;
  const handed = Math.sign(dz || 1) * (left === "greek-corinth" ? -1 : 1);
  const reach = Math.min(8, size * .075);
  const vertical = Math.abs(dz) > Math.max(21, dx);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], t = i / (points.length - 1), u = 1 - t;
    const [x, z] = spiral(t);
    const envelope = 16 * t * t * u * u;
    if (controls) {
      const [start, end, v, w] = forward ? [a, b, t, u] : [b, a, u, t];
      const cubic = (axis, j) => start[axis] + v * (3 * w * (w * controls[j] + v * controls[j + 2]) +
        v * v * (end[axis] - start[axis]));
      p[0] = cubic(0, 0) + .28 * reach * envelope * (x - u);
      p[2] = cubic(2, 1) + .45 * reach * envelope * z;
    } else if (kind === "gangway" || vertical) {
      p[2] += Math.atan2(dz, dx) * t * u * (1 - 2 * t) * Math.min(5, size / 10);
      if (kind === "gangway") continue;
      p[0] += handed * reach * envelope * (x - u - .85);
    } else {
      const gate = Math.max(0, Math.min(1, 2 - size / 34));
      p[2] += handed * reach * ((4 * t * u * gate + envelope * (1 - gate)) *
        (1 - 2 * t) + envelope * (.68 * (x - u) + z));
    }
  }
}
