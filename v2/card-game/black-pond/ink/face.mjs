import { ink, cubic } from "./brush.mjs";

const dark = "#231a26";
const sides = [-1, 1];

function blend(a, b, weight) {
  const left = parseInt(a, 16);
  const right = parseInt(b, 16);
  return [16, 8, 0]
    .map((shift) => {
      const x = (left >> shift) & 255;
      const y = (right >> shift) & 255;
      return Math.round(x + (y - x) * weight)
        .toString(16)
        .padStart(2, "0");
    })
    .join("");
}

export function palette(r, glow) {
  const skin = blend(r.skin, "ffdaac", 0.2);
  const moon = blend(r.skin, "7185b6", 0.49);
  const base = blend(moon, skin, glow);
  const hair = blend(r.hairColor, "37304a", 0.26 * (1 - glow));
  return {
    skin: "#" + base,
    wash: "#" + blend(base, "462037", 0.38),
    fold: "#" + blend(base, "45192b", 0.69),
    lip: "#" + blend(base, "b03941", 0.42),
    rim: "#" + blend("9dbcf3", "ffe1a2", glow),
    hair: "#" + hair,
    root: "#" + blend(hair, "191325", 0.5),
    sheen: "#" + blend(hair, "ffcb87", 0.21),
    gold: "#" + (r.trim || "edb15b"),
  };
}

function ellipse(ctx, x, y, rx, ry, fill, stroke, width, tilt = 0) {
  const d = new Path2D();
  d.ellipse(x, y, rx, ry, tilt, 0, 2 * Math.PI);
  ink(ctx, d, fill, stroke, width);
}

function skull(ctx, r, s, p) {
  const yaw = s.yaw;
  const cx = 46 * yaw;
  const chin =
    150 +
    ({ short: -7, pointed: 5, soft: -2, strong: 2 }[r.jawShape] || 0) +
    4 * s.talk;
  const round = r.headFamily === "round";
  const angle = r.headFamily === "square" || r.jawShape === "strong";
  const cheek = r.headFamily === "diamond" ? 6 : round ? 4 : 0;
  const half = (angle ? 40 : r.jawShape === "pointed" ? 8 : 17) * r.face[2];
  const outline = new Path2D();
  for (const d of sides) {
    const far = d * yaw;
    const jaw = d * (82 + (r.face[2] - 1) * 55 + 9 * far - 6 * far * far);
    const edge = d * (101 + 3 * far - 6 * far * far);
    const temple = d * (105 - 5 * far);
    outline.moveTo(0, -150);
    outline.bezierCurveTo(d * 83, -150, d * 111, -87, temple, -16);
    outline.bezierCurveTo(temple, 12, edge + d * cheek, 28, edge, 48);
    outline.bezierCurveTo(
      edge - d * 3,
      68,
      jaw + d * (round ? 14 : 6),
      angle ? 84 : 78,
      jaw,
      angle ? 96 : 89,
    );
    outline.bezierCurveTo(
      jaw - d * (11 - 4 * far),
      109,
      cx + d * half * (1 - 0.36 * far),
      chin,
      cx,
      chin,
    );
  }
  const wash = ctx.createLinearGradient(-108, -40, 100, 52);
  wash.addColorStop(0, p.wash);
  wash.addColorStop(0.5, p.skin);
  wash.addColorStop(1, "#" + blend(p.skin.slice(1), p.rim.slice(1), 0.13));
  ink(ctx, outline, wash, dark, 2);
  ctx.save();
  ctx.clip(outline);
  if (r.hair === "tonsure") {
    ink(
      ctx,
      "M-116 -30Q-89 -8 -83 29L-72 11Q-76 56 -52 88L-62 82L12 172L-113 177Z",
      "#481b3936",
    );
    cubic(
      ctx,
      p.rim,
      [13, -149, 0],
      [54, -144, 4],
      [77, -124, 4.2],
      [94, -86, 0],
    );
    cubic(
      ctx,
      p.rim,
      [38, -126, 0],
      [43, -127, 2.4],
      [52, -122, 1.5],
      [53, -118, 0],
    );
  } else
    ink(
      ctx,
      "M-130 -145H118L112 -34L84 -87L92 -68Q47 -105 -7 -88L12 -91L-69 -63L-85 23L-72 5Q-78 58 -52 88L-62 82L12 172L-113 177Z",
      "#481b3936",
    );
  cubic(ctx, p.rim, [99, -28, 0], [107, 6, 3], [101, 68, 5], [80, 102, 0]);
  if (r.age === "old") {
    ctx.save();
    ctx.translate(34 * yaw, -66);
    ctx.globalAlpha *= 0.6;
    cubic(ctx, p.fold, [-48, 0, 0], [-24, -10, 1.1], [15, 2, 1], [39, -4, 0]);
    cubic(ctx, p.fold, [-26, 4, 0], [-14, 2, 1.2], [14, 8, 1.3], [21, 3, 0]);
    ctx.restore();
  }
  ctx.restore();
  return outline;
}

function irisLight(ctx, fire, p, glow, d) {
  const arc = new Path2D("M-10 1Q-3 17 10 2C9 18 -7 20 -10 1Z");
  ink(ctx, arc, fire);
  if (ctx.pencil) return;
  ctx.save();
  ctx.clip(arc);
  const light = "#" + blend("b2d2ff", "ffefac", glow);
  cubic(ctx, light, [-10, 1, 0], [-7, 17, 2.4], [7, 17, 1.7], [10, 1, 0]);
  for (let i = 1; i <= 6; i++) {
    const a = (i * Math.PI * 2 - 0.7) / 14;
    const x = 10.1 * Math.cos(a),
      y = 14.5 * Math.sin(a);
    cubic(
      ctx,
      light,
      [0.48 * x, 0.48 * y, 0],
      [0.86 * x, 0.86 * y, 1.8],
      [x, y, 2],
      [x * 1.04, y * 1.04, 0],
    );
  }
  ctx.restore();
  ink(
    ctx,
    "M-10 -6Q-7 -13 0 -13Q9 -12 10 -4L3 -6L5 -3Q-2 -6 -10 -6",
    "#818bc94a",
  );
  ellipse(ctx, -d * 5, 9, 1.5, 1.2, p.rim);
}

function iris(ctx, r, s, p, d, opening, clouded) {
  const x = -d * s.yaw * 6 + 1.8;
  const y = (0.6 - s.look) * 8 + 2.6 * (1 - opening);
  const tint = blend(r.eyes, "e9f5ff", clouded ? 0.42 : 0.0);
  const amber = parseInt(tint.slice(0, 2), 16) > parseInt(tint.slice(2, 4), 16);
  const base = "#" + blend(tint, "180f20", clouded ? 0.14 : 0.72);
  const fire =
    "#" + blend(tint, amber ? "ffb139" : "94f9f1", 0.48 + 0.25 * s.glow);
  const color = ctx.createLinearGradient(0, y - 9, 0, y + 16);
  color.addColorStop(0, base);
  color.addColorStop(0.58, "#" + tint);
  color.addColorStop(1, fire);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(d * s.yaw * 0.09);
  ellipse(ctx, 0, 0, 11.7, 15.9, color, clouded ? "#6a7485" : dark, 1.8);
  if (!clouded) {
    irisLight(ctx, fire, p, s.glow, d);
    ellipse(ctx, 0, -1, 5.25, 10.6, base);
    const pupil = ctx.createLinearGradient(-2, -11, 1, -1);
    pupil.addColorStop(0, "#170a17");
    pupil.addColorStop(0.35, "#383057");
    pupil.addColorStop(0.62, "#383057");
    pupil.addColorStop(1, "#170a17");
    ellipse(ctx, -1, -2, 3.6, 8.5, pupil);
    cubic(ctx, p.rim, [-9, 2, 0], [-8, 12, 1.8], [-5, 14, 3], [1, 13, 0]);
    ellipse(ctx, 3, 10, 1.8, 2.3, p.rim);
    ellipse(ctx, 7, 7, 0.9, 1.3, "#fffbd7");
  } else {
    ellipse(ctx, 0, 0, 5.3, 9.7, "#eef5ff44");
    cubic(ctx, "#f9fdff", [-11, 1, 0], [-4, 4, 1.8], [3, 3, 2], [9, 0, 0]);
  }
  const gleam = ctx.createLinearGradient(0, -8, 0, -2);
  gleam.addColorStop(0, "#fff");
  gleam.addColorStop(1, p.rim);
  ellipse(ctx, -d * 5, -5, 2.5 + 0.8 * s.glow, 3.4, gleam);
  ellipse(ctx, d * 7, 1, 1.3, 1.5, "#fff7e6");
  ctx.restore();
}

function brow(ctx, r, s, p) {
  const thick = r.details.some((item) => item.endsWith("beard")) ? 1.47 : 1;
  const [angle, arch, tip] = {
    low: [-2, 4, 8],
    lifted: [5, -7, -6],
    arched: [-4, -11, 4],
    soft: [6, -1, -3],
  }[r.browShape] || [2, 0, 0];
  ctx.save();
  ctx.translate(0, -31 + s.blink * 2 - s.smile * 2 + (0.5 - s.look) * 5);
  const end = 2 + tip;
  if (r.details.includes("heavybrow")) {
    ink(
      ctx,
      "M-35 1Q-29 -10 -14 -13L-19 -17Q-9 -17 5 -12L-1 -17Q21 -14 28 4L30 -3Q34 8 25 15Q12 4 -2 4L2 8Q-21 -4 -35 1Z",
      p.hair,
      p.root,
      1.2,
    );
    cubic(ctx, p.sheen, [-33, -5, 0], [-12, -21, 5], [13, -12, 7], [27, 5, 0]);
    cubic(ctx, p.root, [-14, -9, 0], [5, -12, 2], [16, 1, 2], [24, 11, 0]);
    cubic(ctx, p.rim, [-34, 0, 0], [-12, -10, 2], [11, -3, 3], [18, 2, 0]);
    cubic(ctx, p.fold, [26, -17, 0], [30, -14, 2], [36, -4, 1], [32, 3, 0]);
    ctx.restore();
    return;
  }
  cubic(
    ctx,
    p.root,
    [-34, angle, 0],
    [-11, -13 + arch, 3 * thick],
    [2, -5 + arch, 10 * thick],
    [25, end, 5 * thick],
  );
  cubic(
    ctx,
    p.hair,
    [-34, angle, 0],
    [-9, -12 + arch, 3],
    [4, -8 + arch, 8],
    [25, end, 1],
  );
  cubic(
    ctx,
    p.root,
    [-25, angle - 6, 0],
    [-6, -14 + arch, 1.6],
    [24, end - 5, 3],
    [29, end + 4, 0],
  );
  cubic(
    ctx,
    p.root,
    [22, end - 8, 0],
    [30, end - 1, 1.7],
    [30, end + 1, 1.4],
    [30, end + 5, 0],
  );
  if (r.age === "old") {
    cubic(ctx, p.fold, [1, -18, 0], [12, -19, 1], [24, -13, 1], [32, -15, 0]);
    cubic(ctx, p.fold, [27, -14, 0], [30, -9, 1], [35, -9, 1.5], [31, 3, 0]);
  }
  ctx.restore();
}

function eye(ctx, r, s, p, placement) {
  const { d, x, width, cyclops } = placement;
  const age = r.age === "old" || r.age === "mature";
  const clouded = r.details.includes("clouded");
  ctx.save();
  ctx.translate(x, cyclops ? -9 : 0);
  ctx.scale(-d * width, cyclops ? 1.42 : 1);
  const tilt = r.face[4];
  const outer = -tilt * 26;
  const opening =
    (1 - s.blink) *
    (cyclops ? 1.09 : r.lid) *
    (0.91 + 0.16 * s.look - 0.08 * s.smile);
  const curve = 16 - 7 * s.smile + 2 * s.blink;
  const a = [
    -16,
    curve - (r.eyeShape === "winged" ? 48 : 42) * opening + outer * 0.72,
  ];
  const b = [9, curve - (r.eyeShape === "almond" ? 40 : 46) * opening + 3];
  const start = [-27, outer];
  const tip = [26, 6];
  const lid = new Path2D();
  lid.moveTo(...start);
  lid.bezierCurveTo(...a, ...b, ...tip);
  lid.bezierCurveTo(9, curve + 3, -16, curve + outer * 0.72, ...start);
  const cast = new Path2D();
  cast.moveTo(-33, outer - 1);
  cast.bezierCurveTo(-20, -26 + outer, 6, -31, 24, -19);
  cast.lineTo(30, -2);
  cast.bezierCurveTo(14, -15, -2, -14, -33, outer - 1);
  ink(ctx, cast, "#61233c3d");
  if (opening > 0.001) {
    const white = "#" + blend("bdc4d7", "ffecdc", s.glow);
    ink(ctx, lid, white, p.fold, 1.1);
    ctx.save();
    ctx.clip(lid);
    iris(ctx, r, s, p, d, opening, clouded);
    const shadow = new Path2D();
    shadow.moveTo(...start);
    shadow.bezierCurveTo(...a, ...b, ...tip);
    ink(ctx, shadow, null, "#3b18384a", 12);
    ctx.restore();
  }
  const lash = ctx.createLinearGradient(-27, 0, 26, 0);
  lash.addColorStop(0, "#341720");
  lash.addColorStop(0.55, "#110915");
  lash.addColorStop(1, "#30131e");
  const water = ctx.createLinearGradient(-26, 0, 26, 0);
  water.addColorStop(0, "#572023");
  water.addColorStop(0.56, "#" + blend("915469", "a85440", s.glow));
  water.addColorStop(1, "#572023");
  const wing = r.eyeShape === "winged" ? 9 : 0;
  const thick = age ? 0.78 : 1;
  cubic(
    ctx,
    lash,
    [...start, 4.7 * thick],
    [...a, 8 * thick],
    [...b, 4.2],
    [...tip, 0.3],
  );
  cubic(
    ctx,
    lash,
    [-36 - wing, outer - 6, 0],
    [-29, outer + 2, 2.9],
    [-24, outer - 4 * opening, 7],
    [-17, outer + 6 - 21 * opening, 0],
  );
  cubic(
    ctx,
    p.fold,
    [-33, outer - 9, 0],
    [-10, a[1] - 10, 1.3],
    [15, b[1] - 6, 1.8],
    [24, 0, 0],
  );
  cubic(
    ctx,
    water,
    [-26, outer + 5, 0],
    [-19, curve + 2, 1.2],
    [7, curve + 6, 1.7],
    [26, 7, 0],
  );
  if (!cyclops) {
    const lashes = r.details.some((v) => v.endsWith("beard")) ? 0 : age ? 1 : 3;
    for (let i = 0; i < lashes; i++) {
      const y = outer + i * (2.1 - 7 * opening);
      cubic(
        ctx,
        lash,
        [-26 + i * 4, y, 2.4],
        [-29 + i * 4, y + 1, 2.7],
        [-33 + i * 4, y - 4, 1],
        [-33 + i * 4, y - 9, 0],
      );
    }
    cubic(
      ctx,
      p.fold,
      [-19, curve - 6 + outer * 0.3, 1.4],
      [-19, curve - 4 + outer * 0.3, 1.6],
      [-21, curve - 3, 1],
      [-23, curve - 3, 0],
    );
    if (age || r.eyeShape === "hooded") {
      cubic(
        ctx,
        p.fold,
        [-26, outer + 14, 0],
        [-13, curve + 10, 1.3],
        [9, curve + 9, 1.4],
        [16, curve, 0],
      );
      cubic(
        ctx,
        p.fold,
        [-26, outer + 4, 0],
        [-29, outer + 6, 1],
        [-33, outer + 6, 2],
        [-37, outer + 11, 0],
      );
    }
    if (r.age === "old") {
      cubic(
        ctx,
        p.fold,
        [-27, outer + 9, 0],
        [-18, 28, 1.9],
        [1, 32, 1.6],
        [17, 22, 0],
      );
      cubic(ctx, p.fold, [-14, 25, 0], [-8, 36, 1.2], [0, 33, 1], [7, 31, 0]);
      cubic(
        ctx,
        p.fold,
        [-23, 19, 0],
        [-28, 17, 1.3],
        [-31, 17, 1],
        [-37, 24, 0],
      );
    }
  }
  brow(ctx, r, s, p);
  ctx.restore();
}

function placements(r, yaw) {
  if (r.details.includes("cyclops"))
    return [
      { d: -1, x: 45 * yaw, width: 1.74 - 0.41 * yaw * yaw, cyclops: true },
    ];
  return sides.map((d) => {
    const spacing = 43 + (r.eyeSpacing || 0) * 14;
    const far = d * yaw;
    return {
      d,
      x: d * (spacing - 4 * yaw * yaw) + 44 * yaw,
      width: 1 - 0.25 * far - 0.23 * far * far,
    };
  });
}

function nose(ctx, r, s, p) {
  const [depth, bridge, lift, width] = {
    long: [8, 1.18, 7, 0.92],
    low: [-7, 0.68, -2, 1.2],
    straight: [2, 1.13, 2, 1],
    upturned: [5, 0.84, -5, 0.94],
  }[r.noseShape] || [0, 1, 0, 1];
  const x = (66 + depth) * s.yaw;
  const y = 53 + lift;
  const age = r.age === "old" || r.age === "mature";
  const profile = Math.abs(s.yaw);
  ctx.save();
  ctx.translate(x, y);
  const broad = r.details.includes("broadnose");
  ctx.scale(width * (broad ? 1.19 : 1), 1);
  if (broad) {
    ink(
      ctx,
      "M-18 -4Q-19 -9 -5 -14Q6 -21 14 -5L20 -2Q17 5 9 4Q0 13 -8 6Q-20 6 -18 -4Z",
      p.lip + "59",
    );
    cubic(ctx, p.fold, [-18, -3, 0], [-17, -9, 2], [-10, -7, 1], [-8, -11, 0]);
    cubic(ctx, p.fold, [-8, 3, 0], [-6, 12, 2], [5, 10, 2], [6, 3, 0]);
    cubic(ctx, p.rim, [-6, -12, 0], [-2, -16, 3], [8, -14, 4], [9, -7, 0]);
  }
  const shadow = new Path2D();
  shadow.moveTo(-7 - 15 * s.yaw, -44 * bridge);
  shadow.quadraticCurveTo(-6 - 10 * s.yaw, -19, -13 - 6 * s.yaw, -3);
  shadow.lineTo(-4, 6);
  shadow.lineTo(4, 5);
  shadow.lineTo(10, -3);
  shadow.lineTo(-3, -7);
  shadow.lineTo(-5 - 10 * s.yaw, -13);
  ink(ctx, shadow, "#6420392b");
  ctx.save();
  ctx.scale(s.yaw < 0 ? -1 : 1, 1);
  ctx.globalAlpha *= profile;
  cubic(
    ctx,
    p.fold,
    [-18, -57 * bridge, 0],
    [-21, -26 * bridge, 1.6],
    [6, -10, 1.5],
    [4, -5, 2.1],
  );
  cubic(ctx, p.fold, [4, -5, 1.9], [4, -3, 1.4], [-1, 4, 1.3], [-5, 5, 0]);
  cubic(
    ctx,
    p.rim,
    [-11, -30 * bridge, 0],
    [-9, -16, 2.4],
    [1, -11, 3],
    [3, -7, 0],
  );
  ctx.restore();
  for (const d of sides) {
    ctx.save();
    ctx.scale(d, 1);
    const side = 1 - d * s.yaw * 0.85;
    ctx.globalAlpha *= Math.min(1, side);
    cubic(
      ctx,
      p.fold,
      [5 * side, 5, 0],
      [8 * side, 2, 3],
      [12 * side, 0, 2.6],
      [14 * side, 4, 0],
    );
    if (age || r.noseShape === "low") {
      cubic(
        ctx,
        p.fold,
        [15 * side, -5, 0],
        [19 * side, -1, 1.5],
        [19 * side, 4, 1.5],
        [14 * side, 6, 0],
      );
    }
    ctx.restore();
  }
  if (!ctx.pencil) ellipse(ctx, 1, -7, 2.4, 1.8, p.rim);
  ctx.restore();
}

function lips(ctx, r, s, p) {
  const size =
    r.face[3] *
    (r.details.includes("broadnose") && r.mouthShape === "wide" ? 1.11 : 1);
  const x = 52 * s.yaw;
  const full = r.mouthShape === "full";
  const bow = r.mouthShape === "bow";
  const up =
    (full ? 2.1 : bow ? 2.8 : r.mouthShape === "small" ? -1 : 0.4) +
    s.smile * 7.6;
  const part = 16 * s.talk;
  const scale = size * (1 + 0.1 * s.smile);
  ctx.save();
  ctx.translate(x, 89);
  ctx.scale(scale * (1 - 0.2 * s.yaw * s.yaw), 1);
  const left = -29 - 4 * s.yaw;
  const right = 29 - 4 * s.yaw;
  const top = -part * 0.36;
  const bottom = part * 0.84;
  const border = new Path2D();
  border.moveTo(left, -up);
  border.quadraticCurveTo(-11, top - (full ? 12 : 7), 0, top - (bow ? 2 : 5));
  border.quadraticCurveTo(9, top - (full ? 12 : 7), right, -up);
  border.bezierCurveTo(
    18,
    bottom + (full ? 15 : 8),
    -17,
    bottom + (full ? 15 : 8),
    left,
    -up,
  );
  const paint = ctx.createLinearGradient(0, top - 6, 0, bottom + 6);
  const upper = blend(p.lip.slice(1), "962d43", 0.28);
  const lower = blend(p.lip.slice(1), p.rim.slice(1), 0.18 + 0.12 * s.glow);
  const alpha = full || bow ? "cb" : "91";
  paint.addColorStop(0, "#" + upper + alpha);
  paint.addColorStop(0.46, "#" + upper + alpha);
  paint.addColorStop(0.6, p.lip + alpha);
  paint.addColorStop(1, "#" + lower + alpha);
  ink(ctx, border, paint);
  const mouth = new Path2D();
  mouth.moveTo(left, -up);
  mouth.bezierCurveTo(-16, top + 1, 11, top + 1, right, -up);
  mouth.bezierCurveTo(12, bottom + 1, -16, bottom + 1, left, -up);
  if (part > 0) {
    const shade = ctx.createRadialGradient(
      0,
      bottom,
      0,
      0,
      bottom,
      Math.max(1, part),
    );
    shade.addColorStop(0, "#802731");
    shade.addColorStop(1, "#2c131b");
    ink(ctx, mouth, shade, dark, 1.15);
    ctx.save();
    ctx.clip(mouth);
    const teeth = ctx.createLinearGradient(-21, 0, 21, 0);
    teeth.addColorStop(0, "#b77765");
    teeth.addColorStop(0.5, "#" + blend("d7c5c9", "ffe5cf", s.glow));
    teeth.addColorStop(1, "#b77765");
    ink(ctx, "M-24 -15Q-18 3 -13 0L14 0Q21 0 24 -16Z", teeth);
    ellipse(ctx, 1, 15, 18, 9.6, "#d87168");
    ctx.restore();
  }
  cubic(
    ctx,
    dark,
    [left, -up, 1],
    [-16, top + 1, 3.8],
    [11, top + 1, 0.4],
    [right, -up, 1.5],
  );
  cubic(
    ctx,
    p.fold,
    [right - 6, top, 0],
    [right - 1, -up - 0.2, 2.6],
    [right, -up - 1.8, 1.8],
    [right + 1, -up + 0.3, 0],
  );
  cubic(
    ctx,
    p.fold,
    [left + 1, -up, 0],
    [-13, bottom + 1, 1.6],
    [15, bottom + 1, 0.4],
    [right, -up, 0],
  );
  cubic(
    ctx,
    p.rim,
    [-6, bottom + 4, 0],
    [-3, bottom + 6, 2.2],
    [4, bottom + 6, 2.3],
    [8, bottom + 4, 0],
  );
  cubic(
    ctx,
    p.wash,
    [-11, bottom + 13, 0],
    [-3, bottom + 15, 4],
    [6, bottom + 14, 4],
    [9, bottom + 12, 0],
  );
  if (r.age === "old" || r.age === "mature") {
    for (const d of sides) {
      ctx.save();
      ctx.scale(d, 1);
      const f = 1 - d * s.yaw * 0.35;
      cubic(
        ctx,
        p.fold,
        [22 * f, -31, 0],
        [31 * f, -23, 2],
        [38 * f, -2, 1.5],
        [35 * f, 12, 0],
      );
      if (r.age === "old")
        cubic(
          ctx,
          p.fold,
          [27 * f, -27, 0],
          [35 * f, -20, 1],
          [46 * f, 8, 1.3],
          [38 * f, 25, 0],
        );
      ctx.restore();
    }
  }
  ctx.restore();
}

function cheeks(ctx, r, s, p, eyes) {
  if (ctx.pencil) return;
  for (const eye of eyes) {
    const x = eye.x + 11 * eye.d;
    const blush = ctx.createRadialGradient(x, 37, 3, x, 37, 40);
    blush.addColorStop(0, "#c533443b");
    blush.addColorStop(1, "#c5334400");
    ellipse(ctx, x, 37, 42, 41, blush);
  }
  if (["vale", "tavi"].includes(r.id) || r.details.includes("freckles")) {
    ctx.save();
    ctx.translate(53 * s.yaw, 36);
    ctx.globalAlpha *= 0.64;
    for (let i = 1; i <= 69; i++) {
      const x = 75 * Math.sin(i * 5.69) * Math.sqrt(i / 69);
      const y = 12 * Math.cos(i * 7.2) - 5 * Math.cos(x / 31);
      ellipse(ctx, x, y, 0.48 + 0.18 * (i % 5), 0.48 + 0.16 * (i % 7), p.fold);
    }
    ctx.restore();
  }
}

function ringlet(ctx, p, x, y, w, h, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(w / 24, h / 42);
  ink(
    ctx,
    "M-6 -18C-19 -10 -16 14 -6 19Q2 25 9 17C20 6 4 -5 9 -15L4 -10L1 -19Q-4 -9 -6 -18Z",
    p.root,
  );
  ink(
    ctx,
    "M-6 -23C-15 -13 -14 -3 -12 6Q-9 18 4 19Q-6 14 -3 9Q2 3 7 9Q3 0 -3 -1Q5 -6 9 2L6 -8L8 -15Q2 -9 -3 -16Z",
    p.hair,
  );
  ink(
    ctx,
    "M-9 1Q-4 -6 3 0L0 -7L5 -3Q-2 -15 -9 -6ZM-9 5Q-7 13 0 16L-4 11L-3 7L-7 4Z",
    p.sheen,
  );
  cubic(ctx, p.root, [-11, 16, 0], [-16, 4, 1.3], [-6, -7, 1.8], [5, 0, 0]);
  cubic(ctx, p.sheen, [4, 14, 0], [14, 9, 2], [4, 3, 1.7], [0, 8, 0]);
  ctx.restore();
}

function curlyBeard(ctx, r, s, p) {
  const pivot = 48 * s.yaw;
  const sway = 1.7 * Math.sin(s.time * 2.3);
  const drop = s.talk * 5;
  for (const d of sides) {
    ctx.save();
    ctx.translate(pivot, 0);
    ctx.scale(d * (1 - 0.47 * d * s.yaw), 1);
    const mass = new Path2D();
    mass.moveTo(-1, 111 + drop);
    mass.quadraticCurveTo(29, 110 + drop, 34, 91);
    mass.bezierCurveTo(51, 75, 87, 74, 95, 33);
    mass.bezierCurveTo(116, 108, 65, 183, -5, 188 + drop);
    mass.lineTo(-1, 111 + drop);
    ink(ctx, mass, p.root);
    ringlet(ctx, p, 83, 102, 36, 56, 0.36);
    ringlet(ctx, p, 72, 134, 34, 51, 0.05);
    ringlet(ctx, p, 53, 160, 36, 56, 0.23);
    ringlet(ctx, p, 28, 169, 35, 58, 0.51);
    for (let index = 8; index >= 0; index--) {
      const t = (index + 0.5) / 9;
      const phase = 3.7 * index + d;
      const wave = Math.cos(phase);
      const x = 96 * Math.sin(1.37 * t) * (0.85 + 0.15 * r.face[2]);
      const y = 115 - 62 * t * t + drop;
      const dx = x * 0.76 + d * (sway - pivot * 0.14);
      const dy = y + 60 - 12 * t + 6 * wave;
      const w = 26 + 5 * Math.sin(phase);
      cubic(
        ctx,
        p.root,
        [x, y, 19],
        [x + 6 * wave, y + 22, w + 10],
        [dx - 8 * wave, dy - 21, w + 14],
        [dx, dy + 7, 16],
      );
      cubic(
        ctx,
        p.hair,
        [x, y, 11],
        [x + 7 * wave, y + 20, w - 1],
        [dx - 9 * wave, dy - 21, w + 1],
        [dx, dy, 13],
      );
      cubic(
        ctx,
        p.sheen,
        [x, y + 3, 0],
        [x + 7 * wave, y + 18, 5],
        [dx - 9 * wave, dy - 21, 4],
        [dx, dy, 0],
      );
      ringlet(ctx, p, dx + 3, dy, w + 4, 50 + 7 * wave, 0.26 + 0.44 * wave);
      ringlet(ctx, p, x * 0.91, y + 26, w, 43, 0.3 - 0.36 * wave);
      if (index > 3) ringlet(ctx, p, x - 3, y + 4, w * 0.85, 32, 0.46);
    }
    ctx.restore();
  }
  ringlet(ctx, p, pivot * 0.88 + sway, 183 + drop, 28, 42, -0.27);
  ringlet(ctx, p, pivot, 141 + drop, 27, 51, 0.32);
  cubic(
    ctx,
    p.sheen,
    [pivot - 19, 116, 0],
    [pivot - 13, 111, 2.1],
    [pivot + 6, 118, 5],
    [pivot + 18, 114, 0],
  );
  for (const d of sides) {
    ctx.save();
    ctx.translate(52 * s.yaw, 72);
    ctx.scale(d * (1 - 0.33 * d * s.yaw), 1);
    ink(
      ctx,
      "M0 2Q19 -12 42 12Q60 32 73 16C72 32 48 34 41 25L45 31Q31 26 23 14Q1 15 0 2Z",
      p.hair,
      p.root,
      1.5,
    );
    cubic(ctx, p.root, [1, 2, 0], [21, -4, 2], [34, 32, 4], [65, 25, 0]);
    cubic(ctx, p.sheen, [7, 0, 0], [35, -3, 6], [39, 27, 5], [64, 22, 0]);
    cubic(ctx, p.sheen, [31, 7, 0], [47, 12, 2], [54, 34, 2.5], [77, 11, 0]);
    cubic(ctx, p.root, [3, 9, 0], [24, 12, 2], [36, 20, 1], [43, 35, 0]);
    ctx.restore();
  }
}

function beard(ctx, r, s, p) {
  const style = r.details.find((v) => v.endsWith("beard"));
  if (!style) return;
  if (style === "curlybeard") return curlyBeard(ctx, r, s, p);
  const extra = { shortbeard: 0, beard: 22, longbeard: 58 }[style];
  const length = 165 + extra + s.talk * 3;
  const bulk = r.face[2];
  const fx = 49 * s.yaw;
  const ease = (2.5 * Math.sin(s.time * 2.5) * extra) / 58;
  for (const d of sides) {
    ctx.save();
    ctx.translate(fx, 0);
    ctx.scale(d, 1);
    const span = 98 - d * fx;
    const w = Math.min(span - 12, 76 * bulk - 31 * d * s.yaw);
    const tail = (fx * -0.14 + ease) * d;
    const chin = length - 4 + (d === -1 ? 4 : 0);
    const tip = -7 + tail;
    const whisker = new Path2D();
    whisker.moveTo(span - 4, 28);
    whisker.quadraticCurveTo(span - 3, 47, w - 5, 66);
    whisker.bezierCurveTo(w - 15, 78, 39, 76, 28, 94);
    whisker.quadraticCurveTo(23, 111, 0, 112 + s.talk * 6);
    whisker.lineTo(-3, 115 + s.talk * 6);
    whisker.lineTo(tip, chin);
    whisker.lineTo(tail + 13, chin - 5);
    whisker.lineTo(tail + 10, chin + 1);
    whisker.bezierCurveTo(
      w * 0.68,
      chin - 14,
      w * 0.9,
      137 + extra * 0.62,
      w,
      112 + extra * 0.24,
    );
    whisker.lineTo(w + 3, 124 + extra * 0.15);
    whisker.bezierCurveTo(w + 19, 101, span + 7, 74, span - 4, 28);
    ink(ctx, whisker, p.root);
    ctx.save();
    ctx.clip(whisker);
    const outer = new Path2D();
    outer.moveTo(span - 7, 37);
    outer.quadraticCurveTo(w, 64, w - 14, 71);
    outer.lineTo(w - 10, 81);
    outer.quadraticCurveTo(41, 72, 24, 104);
    outer.lineTo(1, 111);
    outer.quadraticCurveTo(2, chin - 19, tail + 2, chin - 2);
    outer.quadraticCurveTo(w * 0.56, chin - 12, w * 0.56, chin - 35);
    outer.lineTo(w * 0.48, chin - 16);
    outer.quadraticCurveTo(w * 0.91, chin - 31, w * 0.88, 112);
    outer.lineTo(w * 0.94, 123);
    outer.quadraticCurveTo(w + 15, 84, span - 7, 37);
    ink(ctx, outer, p.hair);
    cubic(
      ctx,
      p.hair,
      [span, 48, 0],
      [span + 5, 93, 19],
      [w - 25, 67, 15],
      [24, 105, 0],
    );
    cubic(
      ctx,
      p.sheen,
      [span - 6, 57, 0],
      [w + 2, 86, 6],
      [40, 72, 4],
      [32, 98, 0],
    );
    cubic(
      ctx,
      p.root,
      [span - 6, 69, 0],
      [w + 19, 113, 5],
      [w - 15, 85, 8],
      [w - 21, 144, 0],
    );
    for (let i = 0; i < 5; i++) {
      const k = 0.15 + i * 0.18;
      const x = w * k;
      const y = 126 - 45 * k;
      cubic(
        ctx,
        i % 2 ? p.sheen : p.root,
        [x + 5, y - 7, 0],
        [x + 11, y + 12, 3.5],
        [x - 7, chin - 54 * k, 5],
        [x - 19, chin - 39 * k, 0],
      );
      cubic(
        ctx,
        p.sheen,
        [x - 2, y + 2, 0],
        [x, y + 11, 1.5],
        [x, chin - 56 * k, 1.6],
        [x - 9, chin - 49 * k, 0],
      );
    }
    ctx.restore();
    for (let i = 1; i <= 3; i++) {
      const a = tail + 5 + i * (w - tail) * 0.13;
      cubic(
        ctx,
        p.hair,
        [a - 4, chin - 54, 0],
        [a + 6, chin - 14, 11],
        [a - 11, chin + 8 - i * 7, 7],
        [a - 24, chin + 9 - i * 6, 0],
      );
      cubic(
        ctx,
        p.sheen,
        [a + 1, chin - 40, 0],
        [a - 2, chin - 20, 2],
        [a - 7, chin + 4 - i * 7, 1.6],
        [a - 17, chin + 5 - i * 6, 0],
      );
    }
    cubic(
      ctx,
      dark,
      [span - 4, 28, 0],
      [span + 7, 74, 2.8],
      [w + 19, 101, 2.4],
      [w + 3, 124 + extra * 0.15, 0],
    );
    cubic(
      ctx,
      dark,
      [w, 112 + extra * 0.24, 0],
      [w * 0.9, 137 + extra * 0.62, 2.9],
      [w * 0.68, chin - 14, 2.5],
      [tail + 10, chin + 1, 0.5],
    );
    ctx.restore();
  }
  ctx.save();
  ctx.translate(fx, 75);
  ctx.scale((1 - 0.23 * s.yaw * s.yaw) * r.face[3], 1);
  for (const d of sides) {
    ctx.save();
    ctx.scale(d, 1);
    ink(
      ctx,
      "M0 -3Q9 -13 26 -2Q34 3 42 23L32 15L33 20Q29 12 13 10L16 8Q0 13 0 -3Z",
      p.hair,
      p.root,
      1.4,
    );
    cubic(ctx, p.sheen, [4, 1, 0], [9, -7, 2.4], [26, -3, 4], [32, 7, 0]);
    cubic(ctx, p.root, [1, 0, 0], [11, 8, 2], [21, 2, 1.5], [26, 9, 0]);
    cubic(ctx, p.hair, [3, 1, 0], [10, 10, 6], [35, 3, 9], [43, 28, 0]);
    cubic(ctx, p.root, [7, 3, 0], [15, 10, 1.9], [35, 5, 1.5], [42, 24, 0]);
    cubic(ctx, p.sheen, [7, -7, 0], [19, -7, 1.8], [24, -3, 2.3], [29, 8, 0]);
    ctx.restore();
  }
  ctx.restore();
}

function ear(ctx, r, s, p, d) {
  const far = d * s.yaw;
  if (far >= 0.65) return;
  ctx.save();
  ctx.translate(d * (96 + Math.min(1.5, 16 * far)), 14);
  ctx.scale(d * (1 - 1.37 * Math.max(0, far)), 1);
  ctx.globalAlpha *= Math.min(1, (0.65 - far) * 4);
  const satyr = r.details.includes("satyr");
  const shape = satyr
    ? "M-5 -13Q12 -19 41 -40Q37 2 10 33Q5 41 -8 32Z"
    : "M-5 -11C4 -37 29 -31 20 4C16 19 14 36 4 37Q-9 39 -8 27";
  ink(ctx, shape, p.skin, dark, 1.8);
  ink(
    ctx,
    "M-1 -5C5 -25 21 -25 16 -1Q15 -17 7 -10Q4 -6 7 -4C14 -4 11 10 8 12Q11 0 5 4Q0 10 5 14Q12 17 5 24Q0 20 -3 24Q3 17 -4 9L-3 6L3 0Z",
    p.wash,
    p.fold,
    1,
  );
  cubic(ctx, p.rim, [12, 13, 0], [20, -2, 2.3], [19, -17, 3.6], [15, -22, 0]);
  const vale = r.id === "vale";
  const hoops = r.details.includes("hoops");
  if (
    hoops ||
    r.details.includes("studs") ||
    vale ||
    r.details.includes("earring")
  ) {
    ctx.translate(3, 31);
    ctx.rotate(0.08 * Math.cos(s.time * 3.1));
    if (hoops) {
      ellipse(ctx, 2, 16, 9, 17, null, dark, 4.5);
      ellipse(ctx, 2, 16, 9, 17, null, p.gold, 2.3);
      cubic(ctx, p.rim, [10, 14, 0], [12, 25, 2.3], [4, 32, 3], [2, 32, 0]);
    } else if (vale || r.details.includes("earring")) {
      ink(ctx, "M0 0L0 17", null, dark, 2.8);
      ink(ctx, "M0 0L0 17", null, p.gold, 1.6);
      ink(ctx, "M0 13Q-10 31 0 33Q10 33 0 13Z", "#145057", dark, 1.5);
      ellipse(ctx, 1, 26, 1.8, 2.1, p.rim);
    }
    ellipse(ctx, 0, 0, 4.2, 4.2, p.gold, dark, 1.4);
    ellipse(ctx, -1, -1.2, 1.6, 1.6, "#fff7d1");
  }
  ctx.restore();
}

function spectacles(ctx, s, p, eyes) {
  const [left, right] = eyes;
  const rim = (d) => {
    ink(ctx, d, null, dark, 4.1);
    ink(ctx, d, null, p.gold, 1.5);
  };
  const bridge = new Path2D();
  bridge.moveTo(left.x + left.width * 31, 1);
  bridge.quadraticCurveTo(47 * s.yaw, -7, right.x - right.width * 31, 1);
  rim(bridge);
  for (const { d, x, width } of eyes) {
    const leg = new Path2D();
    leg.moveTo(x + d * 31 * width, -3);
    leg.lineTo(d * (96 + Math.min(1.5, 16 * d * s.yaw)), -2);
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, (0.61 - d * s.yaw) * 3.2));
    rim(leg);
    ctx.restore();
    ctx.save();
    ctx.translate(x, 1);
    ctx.scale(width, 1);
    const lens = new Path2D();
    lens.ellipse(0, 0, 31, 30, 0, 0, Math.PI * 2);
    ink(ctx, lens, "#cee8ff18");
    rim(lens);
    ctx.clip(lens);
    ink(ctx, "M-33 -5L-11 -34H-3L-29 3ZM-31 15L1 -34H3L-28 15Z", "#fffbdd5b");
    cubic(ctx, p.rim, [24, 16, 0], [14, 29, 2.4], [6, 29, 3], [-1, 29, 0]);
    ctx.restore();
  }
}

export function face(ctx, r, s) {
  const p = palette(r, s.glow);
  const eyes = placements(r, s.yaw);
  ctx.save();
  ctx.lineJoin = "round";
  const outline = skull(ctx, r, s, p);
  ctx.save();
  ctx.clip(outline);
  cheeks(ctx, r, s, p, eyes);
  for (const placement of eyes) eye(ctx, r, s, p, placement);
  nose(ctx, r, s, p);
  ctx.restore();
  beard(ctx, r, s, p);
  lips(ctx, r, s, p);
  for (const d of sides) ear(ctx, r, s, p, d);
  if (r.details.includes("spectacles") && eyes.length === 2)
    spectacles(ctx, s, p, eyes);
  ctx.restore();
}
