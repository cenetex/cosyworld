import { ink, cubic } from "./brush.mjs";

const outline = "#221927";
function blend(a, b, k) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const x = parseInt(a.slice(i, i + 2), 16),
          y = parseInt(b.slice(i, i + 2), 16);
        return Math.round(x + (y - x) * k)
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

function sweptLight(ctx, r, s, p, mask, front) {
  const { glow, yaw, pitch = 0 } = s;
  const dye = parseInt(r.hairColor, 16);
  const fair = Math.max(0, Math.min(1, (((dye >> 8) & 255) - 115) / 90));
  const copper = Math.max(0, Math.min(1, ((dye >> 16) - (dye & 255) - 6) / 60));
  const shine = blend(
    blend("#71c8ff", blend("#ec98d4", "#ffc37b", copper), glow),
    "#fff5d7",
    fair,
  );
  const lamp = 1 - 2 * glow;
  const peak = 59 * lamp + 27 * yaw;
  const under = ctx.createLinearGradient(-145, -105, 145, -34);
  under.addColorStop(0, p.deep + Math.round(60 + 39 * lamp).toString(16));
  under.addColorStop(0.5 + 0.18 * lamp, p.deep + "00");
  under.addColorStop(1, p.deep + Math.round(60 - 39 * lamp).toString(16));
  ctx.save();
  ctx.clip(mask);
  ctx.fillStyle = under;
  ctx.fillRect(-240, -210, 480, 550);
  ctx.translate(peak, -108 + 53 * pitch + 10 * Math.abs(yaw));
  ctx.rotate(-0.14 * lamp + 0.17 * yaw);
  const crown = ctx.createRadialGradient(0, 0, 10, 0, 0, 143);
  crown.addColorStop(0, shine + "ff");
  crown.addColorStop(0.52, shine + "b6");
  crown.addColorStop(1, shine + "00");
  ctx.globalAlpha *= front ? 0.15 : 0.11;
  ink(
    ctx,
    "M-145 34 Q-92 -24 -31 -20 L-45 -25 Q41 -44 145 26 Q83 2 60 14 L69 10 Q20 1 -4 13 L5 6 Q-80 14 -145 34Z",
    crown,
  );
  ctx.globalAlpha *= 2.9;
  ink(
    ctx,
    "M-122 28 L-82 5 -91 14 -68 4 -81 18Z M-69 8 Q-49 -5 -22 -7 L-29 -1 -6 -6 -14 2 -51 7 -44 2Z M-3 -7 L19 -11 15 -7 55 -2 44 1 65 9 21 2 26 -1 4 3Z M59 1 L77 8 82 14 66 8Z M85 13 L114 27 93 22Z",
    crown,
  );
  ink(
    ctx,
    "M-67 19 Q-53 12 -22 11 L-40 15Z M-1 13 Q26 6 46 14 L35 14 37 16 15 12Z M31 -13 L47 -10 40 -9Z",
    crown,
  );
  ctx.globalAlpha *= 0.65;
  ink(
    ctx,
    "M-115 64 L-84 46 -91 54 -77 50 -87 60Z M-70 63 L-51 59 -66 66Z M55 54 L71 52 65 55 84 63 63 60Z M92 62 L115 71 102 71Z",
    crown,
  );
  ctx.restore();
}

function brushes(ctx, r, s) {
  const dye = "#" + r.hairColor;
  const glow = s.glow;
  const base = blend(dye, "#303263", 0.28 - 0.23 * glow);
  const rim = blend("#9bbafa", "#ffce7f", glow);
  return {
    base,
    rim,
    shadow: blend(base, "#100e23", 0.41),
    deep: blend(base, "#0c0920", 0.71),
    light: blend(base, blend("#91aaf2", "#ffcb99", glow), 0.32),
    sheen: blend(base, rim, 0.6),
    gold: "#" + (r.trim || "e8b657"),
    d: (p, c = base, line = outline, w = 1.45) => ink(ctx, p, c, line, w),
    edge: (p, c = base) => ink(ctx, p, c),
    stroke: (color, a, b, c, d) => cubic(ctx, color, a, b, c, d),
  };
}

function temples(ctx, r, s, p, side) {
  const { d, edge, stroke, light, base, shadow, sheen, deep, rim } = p;
  const n = r.hairVariant || 0;
  const part = 45 * s.yaw + (n - 1.5) * 6;
  ctx.save();
  ctx.translate(part, 0);
  ctx.scale(side * (1 - (side * part) / 113), 1);
  const wind = Math.sin(2.13 * s.time + side) * 2.8 + 4 * side * (s.sway ?? 0);
  ctx.transform(1, 0, wind / 124, 1, wind, 0);
  d(
    "M-2 -149 C28 -181 124 -136 123 -31 Q122 -6 109 11 Q111 -8 101 -13 L102 9 Q97 3 92 -19 L87 -10 Q85 -44 62 -57 Q50 -60 40 -70 L47 -59 Q27 -65 12 -90 L15 -80 Q6 -86 -3 -104Z",
  );
  edge(
    "M6 -128 C8 -87 55 -98 82 -53 L73 -62 Q103 -37 101 -14 L102 6 L92 -19 L87 -10 Q80 -51 53 -61 L43 -68 L47 -59 Q15 -78 6 -128Z",
    shadow,
  );
  edge(
    "M23 -142 Q66 -139 90 -103 L76 -112 L95 -92 L70 -105 L76 -97 Q54 -114 29 -114 L40 -120 L17 -123Z",
    light,
  );
  edge("M78 -113 L88 -99 L63 -112 L69 -105 L48 -116L59 -116Z", sheen);
  stroke(deep, [27, -134, 0], [35, -89, 4], [94, -105, 3], [92, -36, 0]);
  stroke(base, [34, -91, 7], [75, -75, 19], [60, -43, 8], [92, -40, 0]);
  stroke(deep, [23, -109, 0], [48, -80, 2], [58, -37, 2], [94, -38, 0]);
  stroke(rim, [66, -137, 0], [110, -133, 3], [123, -59, 3], [119, -38, 0]);
  stroke(sheen, [82, -107, 0], [118, -111, 1], [131, -56, 3], [120, -63, 0]);
  ctx.restore();
}

function curl(ctx, p, x, y, size, angle = 0) {
  const { d, edge, stroke, shadow, light, sheen, deep } = p;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  d(
    "M-21 13 C-52 -11 -14 -39 8 -28 Q34 -24 30 7 Q26 25 12 26 Q0 40 -14 23 Q-24 22 -21 13Z",
    p.base,
    deep,
    1.1,
  );
  edge(
    "M-27 -7 Q-31 12 -10 12 C-28 2 -6 -18 6 -5 Q-8 -5 -4 7 Q10 19 24 3 Q23 22 10 24 Q1 34 -13 21 Q-24 21 -21 12 Q-29 2 -27 -7Z",
    shadow,
  );
  edge(
    "M-28 -6 Q-21 -36 12 -24 L4 -23 Q18 -22 23 -6 Q9 -17 -2 -11 L5 -17 Q-13 -15 -18 -6 L-17 -13Z",
    light,
  );
  stroke(sheen, [-26, -8, 0], [-21, -20, 3], [-6, -25, 4], [1, -21, 0]);
  stroke(deep, [20, -3, 0], [20, 20, 4], [-7, 19, 3], [-1, 2, 0]);
  ctx.restore();
}

function rear(ctx, r, s, p, pin) {
  const { d, edge, stroke, shadow, light, deep, rim, base, sheen } = p;
  const style = r.hair;
  const n = r.hairVariant || 0;
  const sway = 8 * Math.sin(s.time * 1.7 + n) + 22 * (s.sway ?? 0);
  if (style === "tonsure") {
    d(
      "M-112 52 C-144 -34 -93 -97 -84 -85 L81 -84 Q147 -51 111 60 Q75 118 8 106 Q-83 116 -112 52Z",
      shadow,
    );
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const a = 0.64 * (i - 2);
        curl(
          ctx,
          p,
          side * (85 + 22 * Math.cos(a)) - 10 * s.yaw,
          36 * i - 68,
          0.76 + 0.08 * Math.cos(i + n),
          side * a,
        );
      }
    }
    return;
  }
  if (style === "knot") {
    ctx.save();
    ctx.translate(-110 * s.yaw, -114 + 8 * n);
    ctx.rotate(-0.45);
    d(
      "M-56 18 Q-63 -43 -20 -48 Q0 -62 31 -44 Q72 -25 59 21 Q42 58 -3 57 Q-51 51 -56 18Z",
    );
    edge(
      "M-51 12 Q-30 38 -23 35 Q-35 0 -10 -32 Q-27 55 33 37 Q-2 78 -43 32Z",
      shadow,
    );
    for (let i = -1; i < 2; i++) {
      const x = i * 23;
      stroke(
        light,
        [x + 3, -44, 0],
        [x - 29, -25, 9],
        [x - 22, 28, 12],
        [x + 6, 52, 0],
      );
      stroke(
        deep,
        [x, -48, 0],
        [x - 20, -23, 3],
        [x - 13, 28, 5],
        [x + 7, 51, 0],
      );
    }
    stroke(rim, [-69, 1, 0], [-64, -59, 2], [-5, -45, 2], [3, -52, 0]);
    ctx.restore();
  }
  if (style === "queue") {
    ctx.save();
    ctx.translate(-96 * s.yaw - 18, -55);
    ctx.scale(1, 0.85 + 0.06 * n);
    ctx.transform(1, 0, -s.yaw * 0.22 + sway / 199, 1, 0, 0);
    d(
      "M-22 0 C-95 45 15 180 -86 280 Q-65 278 -51 250 Q-49 268 -64 287 Q-6 261 -14 188 C-4 205 6 243 -6 270 Q41 223 22 152 Q35 162 31 192 C53 140 0 104 23 50 Q30 25 24 0Z",
      shadow,
    );
    edge(
      "M-39 28 Q-31 125 -15 150 L-28 127 Q-9 192 -48 250 Q-18 201 -37 108 L-40 135Z M-6 171 Q18 209 0 249 Q4 202 -6 171Z",
      base,
    );
    stroke(sheen, [-35, 65, 0], [-33, 95, 6], [-18, 144, 8], [-29, 163, 0]);
    stroke(rim, [-39, 143, 0], [-21, 219, 2], [-54, 251, 2], [-93, 266, 0]);
    pin("M-38 7L-33 -4 29 -7 30 8 25 21 -42 21Z", p.gold);
    ctx.restore();
  }
  if (style === "loose" || style === "ringlets") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.transform(1, 0, (sway * side - 30 * s.yaw * side) / 225, 1, 0, 0);
      d(
        "M65 -90 C192 -12 81 95 160 164 Q143 161 128 147 Q183 209 143 268 Q150 207 117 183 Q151 266 58 289 Q117 250 84 193 Q32 107 65 -90Z",
        shadow,
      );
      edge(
        "M112 -39 C155 12 104 85 135 140 L112 114 Q114 144 143 190 Q125 178 108 150 Q134 261 84 272 Q111 254 113 218 Q107 147 84 106Z",
        base,
      );
      stroke(light, [124, 10, 0], [104, 84, 11], [147, 165, 7], [148, 152, 0]);
      stroke(rim, [126, 45, 0], [119, 85, 2], [148, 143, 3], [159, 150, 0]);
      stroke(shadow, [116, 90, 0], [169, 148, 3], [204, 167, 2], [194, 212, 0]);
      if (style === "ringlets")
        for (let i = 0; i < 7; i++)
          curl(
            ctx,
            p,
            115 + 13 * Math.cos(i * 2),
            16 + i * 33,
            1.3 - 0.06 * i,
            0.25 * i,
          );
      ctx.restore();
    }
  }
  if (style === "bob")
    d(
      "M-118 -36 C-137 27 -109 93 -140 108 L-120 104 -127 111 -65 127 -67 113 -60 128 70 127 75 117 74 128 141 107 Q108 82 117 -37Z",
      shadow,
    );
  if (style === "plait") {
    ctx.save();
    ctx.translate(-94 - 20 * s.yaw, 45);
    ctx.transform(1, 0, -0.12 + sway / 180, 1, 0, 0);
    for (let i = 7; i >= 0; i--) {
      ctx.save();
      ctx.translate(0, 26 * i);
      const a = 1.04 - i * 0.067;
      ctx.scale(i % 2 ? a : -a, a);
      d("M-29 -21 C-52 27 28 24 33 67 C40 21 39 10 -29 -21Z");
      edge(
        "M-13 -10 L9 9 -6 4 Q5 19 21 26 L4 22 Q28 39 29 48 Q14 28 -1 23 Q-31 4 -13 -10Z",
        light,
      );
      stroke(deep, [-21, -7, 0], [-22, 7, 3], [27, 46, 5], [31, 58, 0]);
      ctx.restore();
    }
    pin("M-17 200L14 199 13 216 -18 217Z", p.gold);
    ctx.restore();
  }
  d(
    "M-117 40Q-153 -157 -10 -161 Q115 -171 120 -27 Q126 73 79 97 L83 84 Q61 122 12 121 L25 111 Q-68 121 -99 55 L-96 79Z",
    shadow,
  );
  if (["coils", "ringlets", "wave"].includes(style)) {
    for (let i = 0; i <= 16; i++) {
      const a = -0.5 + (i * (Math.PI + 1)) / 16;
      const range = style === "coils" ? 1.46 : style === "wave" ? 0.92 : 1.3;
      curl(
        ctx,
        p,
        Math.cos(a) * 110,
        -Math.sin(a) * 123 - 12,
        range * (1 + 0.11 * Math.sin(7.8 * i + n)),
        0.17 * i,
      );
    }
  }
}

function fringe(ctx, r, s, p) {
  const { d, edge, stroke, shadow, light, deep, rim, base, sheen } = p;
  const v = r.hairVariant || 0;
  if (r.hair === "tonsure") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const far = side * s.yaw;
      ctx.translate(12 * far, 0);
      ctx.scale(1 - 0.05 * far, 1);
      curl(ctx, p, 99, -62, 0.68 - 0.08 * far, -0.8);
      curl(ctx, p, 108, -42, 0.64 + 0.07 * Math.sin(v), -0.16);
      curl(ctx, p, 98, -28, 0.56, 0.1);
      stroke(deep, [88, -44, 0], [82, -24, 4], [100, -9, 4], [90, 14, 0]);
      ctx.restore();
    }
    return;
  }
  d(
    "M-118 -22 C-135 -186 122 -228 117 -27 Q104 -112 0 -86 Q-97 -104 -118 -22Z",
  );
  for (const side of [-1, 1]) {
    temples(ctx, r, s, p, side);
    if (["loose", "plait", "bob", "queue", "knot"].includes(r.hair)) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(16 * s.yaw * side + 19 * Math.max(0, s.yaw * side) ** 2, 0);
      const q =
        1 - side * 0.16 * s.yaw - 0.065 * Math.max(0, side * s.yaw) ** 2;
      ctx.scale(q, 1);
      ctx.transform(1, 0, Math.sin(s.time * 2.6 + side) * 0.03, 1, 0, 0);
      if (r.hair === "bob") {
        d(
          "M82 -96 Q147 -69 111 59 Q113 95 131 107 L106 117 103 100 L101 119 79 126 C107 32 60 -11 82 -96Z",
        );
        edge(
          "M90 -60 Q112 5 89 64 L95 32 Q94 82 86 116 L100 104 100 86 102 97 109 47 100 25 106 32Z",
          shadow,
        );
        edge("M88 -48 L109 -64 107 -55 120 -60 114 -47 116 -42 92 -32Z", light);
      } else {
        d(
          "M89 -57 C115 -18 64 3 97 47 Q85 45 79 26 Q83 42 86 45 C58 24 94 -19 89 -57Z",
          base,
          deep,
          1,
        );
        stroke(sheen, [91, -44, 0], [98, -1, 2], [62, 12, 2], [93, 44, 0]);
        stroke(deep, [96, -33, 0], [99, 6, 2], [65, 23, 1.5], [102, 61, 0]);
      }
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(44 * s.yaw + (v - 1.5) * 6, 0);
  ctx.scale(1 - 0.29 * s.yaw * s.yaw, 1);
  ctx.rotate(0.027 * Math.sin(s.time * 2.5 + v));
  if (r.hair === "tousled") {
    d(
      "M-88 -105 Q-64 -131 -23 -143 L-51 -142 Q-23 -173 -6 -156 Q6 -189 62 -163 L30 -157 Q65 -167 93 -120 L58 -132 Q90 -117 62 -64 Q65 -84 50 -97 Q59 -70 33 -44 Q43 -61 21 -93 C26 -57 -33 -52 -42 -13 Q-50 -41 -19 -67 C-54 -35 -81 -55 -94 -28 Q-94 -56 -67 -69 L-89 -64 Q-74 -98 -35 -112Z",
    );
    edge(
      "M-79 -67 Q-76 -96 -18 -103 Q-30 -95 -33 -83 L-10 -93 Q-35 -73 -67 -68 L-55 -77Z M16 -133 Q48 -131 58 -97 L40 -109 46 -96 28 -111 29 -103Z",
      light,
    );
    edge(
      "M33 -71 L19 -96 Q14 -57 -28 -50 Q-7 -77 -5 -106 Q-4 -66 -80 -54 Q-54 -38 -20 -66 Q-47 -38 -42 -18 Q-45 -33 -8 -53 L21 -80Z",
      shadow,
    );
    stroke(deep, [5, -111, 0], [20, -67, 4], [-39, -45, 4], [-52, -19, 0]);
    stroke(rim, [10, -152, 0], [43, -195, 2], [51, -161, 3], [98, -152, 0]);
  } else if (r.hair === "bob") {
    d(
      "M-76 -110 Q0 -174 76 -103 L71 -30 53 -32 48 -52 47 -32 4 -35 -4 -63 -4 -36 -57 -29 -60 -40 -61 -29 -81 -27Z",
    );
    edge(
      "M-70 -75 L-49 -85 -51 -80 -11 -82 -9 -88 0 -83 43 -85 55 -80 54 -85 69 -78 59 -74 63 -70 6 -71 2 -77 2 -71 -68 -66Z",
      light,
    );
    stroke(shadow, [26, -124, 0], [49, -99, 4], [37, -39, 7], [41, -32, 0]);
  } else {
    d(
      "M-38 -124 Q-3 -167 28 -140 Q18 -143 14 -135 Q37 -140 62 -94 L32 -112 Q14 -113 3 -92 Q-12 -115 -29 -100 Q-18 -111 -11 -112Z",
      base,
      null,
    );
    stroke(deep, [5, -151, 0], [-9, -135, 4], [19, -120, 2], [0, -92, 0]);
    stroke(light, [4, -141, 0], [-21, -133, 9], [-33, -103, 9], [-53, -107, 0]);
    stroke(sheen, [16, -144, 0], [41, -148, 2], [65, -102, 3], [71, -95, 0]);
    if (r.hair === "short" || r.hair === "crop") {
      d(
        "M-55 -111 Q-10 -153 33 -118 Q74 -93 44 -57 L41 -73 Q21 -61 0 -58 L9 -70 Q-15 -50 -44 -51 L-28 -66 Q-50 -64 -61 -76 Q-30 -64 -9 -97Z",
        base,
        deep,
        1,
      );
      edge(
        "M-37 -106 Q0 -124 33 -99 L14 -101 L25 -90 -3 -99 -3 -95 -15 -101Z",
        light,
      );
      if (r.hair === "short")
        stroke(
          base,
          [23, -98, 6],
          [14, -48, 22],
          [-40, -36, 11],
          [-43, -18, 0],
        );
    }
  }
  ctx.restore();
  if (["coils", "ringlets", "wave"].includes(r.hair)) {
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.34;
      const scale =
        (r.hair === "wave" ? 0.84 : 1.02) + 0.14 * Math.sin(i * 8 + v);
      curl(
        ctx,
        p,
        105 * Math.sin(a) + 22 * s.yaw * Math.cos(a),
        -68 * Math.cos(a) -
          23 +
          5 * Math.cos(3 * i) -
          17 * Math.max(0, Math.sin(a) * s.yaw),
        scale,
        a + 0.05 * Math.cos(2 * s.time + i),
      );
      if (r.hair !== "wave")
        curl(
          ctx,
          p,
          114 * Math.sin(a + 0.08),
          -114 * Math.cos(a) - 24,
          1.15 * scale,
          0.65 * a,
        );
    }
  }
}

function wear(ctx, r, s, p) {
  const { d, edge, stroke, gold, rim } = p;
  const has = (x) => r.details.includes(x);
  const lining = "#" + r.lining;
  const cloth = "#" + r.cloth;
  const dark = "#563238";
  const band = has("headband") ? lining : gold;
  if (has("veil") || has("scarf")) {
    const fabric = has("crown") ? cloth : lining;
    d(
      "M-149 216Q-183 206 -157 93 C-150 60 -162 -104 -103 -148 Q-44 -198 31 -177 Q146 -165 145 -31 C162 73 135 159 174 205 L143 232 C110 154 138 69 118 -8 Q109 -130 0 -138 Q-109 -139 -121 -5 Q-146 55 -113 221Z",
      fabric,
    );
    edge(
      "M-149 188 Q-139 107 -136 56 L-121 196 -129 169 -126 214 -145 209Z M130 15 Q131 130 151 162 L144 114 160 208 146 224Z",
      blend(fabric, dark, 0.44),
    );
    stroke(gold, [-124, 215, 2], [-154, 8, 4], [-131, -139, 6], [-6, -142, 3]);
    stroke(gold, [-6, -142, 3], [149, -143, 6], [108, 99, 4], [149, 225, 2]);
    stroke(rim, [-157, 65, 0], [-157, -146, 5], [-95, -174, 8], [5, -178, 0]);
  }
  if (
    has("helm") ||
    has("crest") ||
    has("cap") ||
    has("brim") ||
    has("wings") ||
    has("straw")
  ) {
    const straw = has("straw");
    const brim = straw || has("brim") || has("wings");
    const dye = straw ? "#e4ae58" : has("cap") ? lining : "#a5683b";
    const light = blend(dye, "#fff4b8", 0.55);
    if (has("crest")) {
      ctx.save();
      ctx.translate(-44 * s.yaw, 0);
      d(
        "M-98 -139Q-49 -219 38 -210L30 -201 52 -205Q88 -181 94 -133L29 -105Z",
        "#9b2630",
      );
      edge("M-48 -178L-9 -199 -19 -183 13 -194 -5 -166Z", "#ec6744");
      ctx.restore();
    }
    d("M-131 -53 Q-133 -180 -7 -181 Q127 -188 132 -51 Q3 -96 -131 -53Z", dye);
    edge(
      "M-122 -74 Q-108 -166 1 -177 Q-63 -163 -81 -90Z",
      blend(dye, dark, 0.43),
    );
    edge(
      "M12 -172 Q78 -168 104 -87 L78 -94 78 -104 66 -98 Q65 -154 12 -172Z",
      light,
    );
    if (brim) {
      d(
        "M-224 -34C-228 -90 -97 -104 0 -105Q214 -103 226 -45 Q234 -22 170 -13L121 -8 129 -52 Q0 -93 -127 -52L-126 -17Q-212 -13 -224 -34Z",
        dye,
      );
      d(
        "M-224 -33Q-210 -72 -96 -85M-127 -52Q-57 -102 129 -52Q204 -56 222 -39",
        null,
        light,
        3,
      );
      for (let i = -5; i <= 5; i++)
        stroke(
          dark,
          [i * 27, -89, 0],
          [i * 29, -83, 1],
          [i * 33, -72, 1],
          [i * 36, -66, 0],
        );
    } else {
      d("M-128 -60Q0 -109 128 -60L129 -47 Q0 -90 -129 -46Z", gold);
      stroke(light, [-124, -57, 0], [-16, -90, 5], [40, -86, 4], [127, -55, 0]);
    }
  }
  if (["headband", "diadem", "crown", "laurel"].some(has)) {
    if (has("crown"))
      d(
        "M-128 -71 L-117 -150 -78 -121 -60 -167 -32 -145 0 -185 36 -141 63 -165 81 -122 116 -149 128 -71Z",
        gold,
      );
    d("M-124 -63Q0 -102 124 -63L123 -50Q2 -84 -123 -50Z", band);
    stroke(rim, [-120, -58, 0], [-36, -84, 3], [68, -76, 3], [121, -56, 0]);
    if (!has("headband")) {
      for (let i = -6; i <= 6; i++) {
        ctx.save();
        const t = i * 0.225 + 0.066 * s.yaw;
        ctx.translate(120 * Math.sin(t), -53 - 21 * Math.cos(t));
        ctx.rotate(0.35 * Math.sin(t));
        if (has("laurel")) {
          ctx.rotate(0.54 * Math.sign(i));
          d("M0 4 Q-17 -11 0 -36 Q14 -14 0 4Z", "#92953b");
          edge("M0 1L0 -34 Q10 -16 0 1Z", "#ccc65e");
        } else {
          d("M-7 0L0 -21 7 0 0 7Z", gold, dark, 1);
          edge("M0 -19L6 -1 0 4Z", "#fff6b8");
        }
        ctx.restore();
      }
      ctx.save();
      ctx.translate(54 * s.yaw, -72);
      d("M0 -41L14 -7 0 20 -14 -7Z", gold);
      d("M0 -22L9 -5 0 10 -9 -5Z", cloth);
      edge("M0 -18 L5 -6 0 -8Z", rim);
      ctx.restore();
    }
  }
  if (has("rosette") || has("bow")) {
    ctx.save();
    ctx.translate(-90 + s.yaw * 24, -80);
    const color = has("rosette") ? "#cc303d" : "#ad557a";
    if (has("rosette")) {
      for (let i = 0; i < 7; i++) {
        ctx.rotate((Math.PI * 2) / 7);
        d("M-2 0C-24 -34 9 -40 11 -23Q17 -7 -2 0Z", color);
        edge("M-2 -23 Q3 -34 9 -21 L6 -7 4 -20Z", "#ff8270");
      }
    } else
      d(
        "M-1 -7Q-26 -38 -42 -22L-39 12 -12 7 -41 57 -24 49 -20 60 -1 8 36 19 41 -25Z",
        color,
      );
    d("M-11 0Q-8 -14 4 -11Q17 -5 9 7Q-2 18 -11 0Z", gold);
    ctx.restore();
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    if (has("horns") || has("satyr")) {
      ctx.translate(20 * s.yaw * side, has("satyr") ? 22 : 0);
      d("M55 -115 Q117 -155 108 -207 Q147 -154 93 -96Z", "#ffedce");
      edge("M65 -111Q113 -143 111 -200Q133 -136 86 -100Z", "#c69075");
    }
    if (has("wings") || has("feathers")) {
      ctx.translate(has("feathers") ? 111 : 126, -61);
      ctx.rotate(has("feathers") ? -0.44 : 0.22);
      for (let i = 0; i < 5; i++) {
        ctx.rotate(-0.2);
        d(
          "M-4 6Q48 12 102 -42 Q63 -3 21 -21Z",
          has("wings") ? "#fff0c9" : "#d07a43",
        );
        stroke(dark, [0, 0, 0], [28, -6, 2], [65, -12, 2], [100, -42, 0]);
      }
    }
    if (has("serpents")) {
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(48 + i * 30, -86 + i * 28);
        ctx.rotate(Math.sin(s.time * 2 + i) * 0.09);
        for (const [color, w] of [
          [outline, 26],
          ["#778542", 21],
          ["#b4b25d", 7],
        ])
          stroke(
            color,
            [0, 0, w * 0.45],
            [98, -54, w],
            [-34, -138, w],
            [61, -111, w * 0.52],
          );
        ctx.translate(63, -111);
        d("M-14 -7Q5 -17 19 4 Q12 14 -11 5Z", "#9c9c41");
        d("M-2 -1L8 0 1 3Z", outline);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

export function backdrop(ctx, r, s) {
  if (r.hair === "loose" || r.hair === "ringlets") {
    const p = brushes(ctx, r, s);
    p.d(
      "M-121 6 Q-131 101 -118 208 Q-90 244 0 245 Q100 245 116 190 L121 -10Z",
      p.deep,
    );
  }
}

export function hair(ctx, r, s, front) {
  const p = brushes(ctx, r, s);
  const mask = ctx.pencil ? null : new Path2D();
  const fromCanvas = mask && ctx.getTransform().inverse();
  const locks = mask
    ? {
        ...p,
        d: (outline, ...paint) => {
          const path = new Path2D(outline);
          mask.addPath(path, fromCanvas.multiply(ctx.getTransform()));
          p.d(path, ...paint);
        },
      }
    : p;
  ctx.save();
  ctx.lineJoin = "round";
  if (front) fringe(ctx, r, s, locks);
  else rear(ctx, r, s, locks, p.d);
  if (mask) sweptLight(ctx, r, s, p, mask, front);
  if (front) wear(ctx, r, s, p);
  ctx.restore();
}
