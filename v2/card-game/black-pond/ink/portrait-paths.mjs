import { fiberPaths } from "./fiber-paths.mjs";
import { gripPaths } from "./lamp-paths.mjs";

export function characterPaths(mesh, recipe) {
  return [
    ...portraitPaths(mesh),
    ...gripPaths(mesh),
    ...(mesh.fibers ? fiberPaths(mesh, recipe) : []),
  ];
}

const eyes = [
  {
    side: "R",
    pupil: [
      3058, 3092, 3089, 3086, 3065, 3056, 3055, 3085, 3099, 3083, 3063, 3079,
      3098, 3052, 3076, 3074, 3061, 3073, 3072, 3068, 3060, 3096, 3067, 3051,
      3094, 3059, 3057, 3058,
    ],
    lash: [3163, 3169, 3177, 3181, 3191, 3195, 3201, 3204, 3203, 3211],
    outer: [3286, 3287, 3298, 3301],
    inner: [3274, 3270, 3281, 3283],
    water: [
      3214, 3215, 3212, 3213, 3218, 3220, 3221, 3224, 3223, 3225, 3226, 3229,
    ],
    brow: [
      3311, 3308, 3314, 3326, 3325, 3324, 3331, 3334, 3342, 3343, 3346, 3351,
    ],
    quill: [3311, 3355, 3356, 3371, 3372, 3381, 3383],
    iris: [
      2984, 3016, 2997, 2999, 2998, 3000, 3001, 3002, 3004, 3003, 3006, 3005,
    ],
    glint: [3087, 3086, 3088, 3089, 3090, 3092],
    crease: [3231, 3234, 3236, 3238, 3239, 3242, 3243, 3245, 3247],
  },
  {
    side: "L",
    pupil: [
      3660, 3661, 3670, 3652, 3651, 3692, 3693, 3695, 3696, 3686, 3697, 3698,
      3699, 3663, 3648, 3641, 3676, 3679, 3664, 3688, 3685, 3647, 3680, 3667,
      3702, 3669, 3660,
    ],
    lash: [3767, 3771, 3778, 3785, 3793, 3799, 3804, 3807, 3809, 3814],
    outer: [3889, 3895, 3902, 3905],
    inner: [3872, 3878, 3885, 3887],
    water: [
      3815, 3817, 3816, 3818, 3820, 3823, 3825, 3826, 3827, 3830, 3829, 3833,
    ],
    brow: [
      3908, 3907, 3920, 3929, 3928, 3933, 3936, 3942, 3943, 3951, 3948, 3953,
    ],
    quill: [3955, 3907, 3911, 3956, 3969, 3977, 3985],
    iris: [
      3583, 3584, 3620, 3600, 3585, 3572, 3602, 3601, 3587, 3586, 3604, 3603,
      3605,
    ],
    glint: [3648, 3700, 3641, 3677, 3676, 3678, 3679],
    crease: [3836, 3837, 3839, 3841, 3842, 3844, 3852, 3847, 3849],
  },
];

function portraitDepth(positions, i) {
  const k = i * 3;
  return (
    0.51376706 * positions[k] +
    0.13947167 * positions[k + 1] +
    0.84651702 * positions[k + 2]
  );
}

export function portraitPaths(mesh) {
  const { positions } = mesh;
  if (!positions || positions.length < 4491 * 3) return [];
  const out = [];
  function paint(id, points, width, color, opacity, pressure) {
    const line = {
      id: "face." + id,
      kind: "face",
      points: [...points],
      width,
      color,
      opacity,
    };
    if (pressure) line.pressure = pressure;
    out.push(line);
  }
  const cyclops =
    portraitDepth(positions, 3181) - portraitDepth(positions, 3785) > 0.03;
  for (const eye of eyes) {
    if (cyclops && eye.side === "L") continue;
    const id = eye.side + ".";
    paint(id + "pupil", eye.pupil, 2.1, "#201326", 0.78);
    paint(id + "iris", eye.iris, 1.45, "#261428", 0.92);
    paint(id + "glint", eye.glint, 1.35, "#ffe4ac", 0.77);
    paint(
      id + "brow",
      eye.brow,
      2.4,
      "#361f2e",
      0.79,
      [0.37, 0.75, 0.91, 1, 0.97, 0.8, 0.71, 0.59, 0.43, 0.34, 0.29, 0.06],
    );
    paint(id + "quill", eye.quill, 1.3, "#301824", 0.8);
    paint(
      id + "lash",
      eye.lash,
      3.7,
      "#1b0e1c",
      0.96,
      [0.08, 0.36, 0.68, 0.94, 1, 0.96, 0.82, 0.58, 0.34, 0.04],
    );
    paint(id + "outer", eye.outer, 1.45, "#180f21", 0.7, [0.65, 0.85, 0.48, 0.04]);
    paint(id + "inner", eye.inner, 1.2, "#291223", 0.62, [0.5, 0.8, 0.38, 0.04]);
    paint(
      id + "water",
      eye.water,
      1.35,
      "#622734",
      0.68,
      [0.08, 0.36, 0.43, 0.21, 0.16, 0.35, 0.61, 0.82, 1, 0.86, 0.55, 0.08],
    );
    paint(id + "crease", eye.crease, 1.15, "#673443", 0.58);
  }
  paint("nostril.R", [2054, 2053, 2052, 2049], 1.6, "#622c31", 0.89);
  paint("nostril.L", [2310, 2311, 2309], 1.6, "#622c31", 0.89);
  paint("nose.light", [665, 632, 617], 1.65, "#ffe2ac", 0.68);
  paint(
    "lip.seam",
    [
      2491, 2493, 2492, 2494, 2496, 2498, 2500, 2502, 2504, 2506, 2508, 2510,
      2512, 2514, 2515, 2517, 2518,
    ],
    2.45,
    "#401a2a",
    0.91,
    [
      0.18, 0.86, 1, 0.97, 0.91, 0.75, 0.66, 0.44, 0.34, 0.26, 0.37, 0.64, 0.77,
      0.96, 1, 0.72, 0.1,
    ],
  );
  paint("lip.corner.R", [2669, 2671, 2670, 2673, 2676], 1.5, "#562331", 0.76);
  paint("lip.corner.L", [2686, 2688, 2687, 2689], 1.5, "#562331", 0.76);
  paint(
    "lip.glint",
    [2735, 2748, 2750, 2760, 2759, 2767, 2781],
    1.55,
    "#ffdeae",
    0.89,
  );
  return out;
}
