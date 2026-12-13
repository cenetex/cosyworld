import { ink, cubic } from "./brush.mjs";
import { hair, backdrop } from "./hair.mjs";
import { face } from "./face.mjs";
import { costume } from "./costume.mjs";

export function shade(hex, target, f) {
  const from = parseInt(hex, 16),
    to = parseInt(target, 16);
  return (
    "#" +
    [16, 8, 0]
      .map((k) =>
        Math.round(((from >> k) & 255) * (1 - f) + ((to >> k) & 255) * f)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

function head(ctx, r, s, x, y, size, angle, behind = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size * r.face[0], size * r.face[1]);
  if (behind) backdrop(ctx, r, s);
  else {
    hair(ctx, r, s, false);
    face(ctx, r, s);
    hair(ctx, r, s, true);
  }
  ctx.restore();
}

export function castBody(ctx, s, drawLamp) {
  const r = s.actor;
  return costume(ctx, r, s, drawLamp, (x, y, size, angle, behind) => {
    head(
      ctx,
      r,
      { ...s, yaw: Math.min(1, 0.8 + s.yaw * 0.2) },
      x,
      y,
      size,
      angle,
      behind,
    );
  });
}

function brooch(ctx, trim, stone) {
  const circle = (radius, color) => {
    const path = new Path2D();
    path.arc(0, 0, radius, 0, 2 * Math.PI);
    ink(ctx, path, color, "#3b2433", 1.5);
  };
  circle(18, trim);
  circle(12, "#713e38");
  circle(9, stone);
  ink(ctx, "M-14 2 Q-12 -17 6 -14 L-5 -10Z M-6 -3 L1 -7 -1 -2Z", "#ffedbb");
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ink(ctx, "M-1 -14L0 -17 2 -14 0 -13Z", "#ffe2a0");
  }
}

function shoulders(ctx, r, s) {
  const c = shade(r.cloth, "252644", 0.33 - 0.26 * s.glow);
  const inkColor = "#20192b",
    shadeColor = shade(r.cloth, "14132d", 0.54);
  const silk = shade(r.shirt, "242044", 0.34 - 0.29 * s.glow);
  const lining = shade(r.lining, "2d2335", 0.25);
  const rim = shade(r.cloth, "ffc776", 0.34 + 0.27 * s.glow);
  const trim = shade(r.trim || "efb966", "41374b", 0.39 - 0.29 * s.glow);
  const skin = shade(r.skin, "50233b", 0.37 - 0.14 * s.glow);
  const p = (d, f, e = inkColor, w = 2) => ink(ctx, d, f, e, w);
  const pin = (x, y) => {
    ctx.save();
    ctx.translate(x, y);
    brooch(ctx, trim, lining);
    ctx.restore();
  };
  const jacket = ["uniform", "tails", "short", "overalls"].includes(r.cut);
  ctx.save();
  ctx.translate(0, 139);
  ctx.scale(r.build, 1);
  p(
    "M-256 213 Q-243 127 -216 98 Q-197 76 -129 60 L-79 38 77 31 189 80 Q231 88 249 164 L264 224Z",
    c,
  );
  if (jacket) p("M-156 113 Q-132 76 -165 -36 Q-35 -4 119 -26 L92 68Z", lining);
  p(
    "M-52 -79 Q-36 31 -75 59 L-113 75 Q-57 136 20 151 Q68 125 97 71 L62 53 Q38 33 49 -70Z",
    skin,
  );
  p(
    "M-51 -42 L47 -47 Q32 28 65 58 L35 79 21 46 -32 11 -45 44Z",
    shade(r.skin, "321635", 0.56),
    null,
  );
  p(
    "M-223 104 L-139 76 -188 102 -152 94 -204 136 -246 199Z M180 86 L221 133 189 109 212 143 204 185 174 133 136 108Z",
    shadeColor,
    null,
  );
  if (r.greek) {
    const diagonal = ["himation", "chlamys"].includes(r.cut);
    p("M-121 56 Q-30 126 114 58 L154 151 78 224 -137 219Z", silk);
    p(
      "M-96 78 Q-33 133 88 85 L38 123 72 114 Q14 153 -37 139 L12 133Z",
      shade(r.shirt, "392940", 0.4),
      null,
    );
    if (diagonal) {
      p(
        "M-199 211 Q-99 177 -15 135 L103 34 Q151 43 180 76 Q146 124 176 223Z",
        c,
      );
      p(
        "M-140 208 Q39 130 111 50 Q103 87 48 132 L127 83 Q112 119 64 144 L84 138 -45 199 0 162Z",
        shadeColor,
        null,
      );
      p(
        "M93 45 Q46 130 -158 199 Q28 113 93 45Z M151 84L141 122 155 160 147 123Z",
        rim,
        null,
      );
      p("M-191 213Q18 131 96 42", null, trim, 4);
      pin(115, 68);
    } else {
      p(
        "M-176 74 L-108 41 Q-27 137 109 40 L177 70 L148 120 116 219 -145 203Z",
        c,
      );
      p(
        "M-120 68 Q-57 160 98 75 L42 123 79 106 Q23 157 -6 143 L24 142 Q-79 160 -120 68Z M-154 88L-98 142 -129 124 -103 197Z",
        shadeColor,
        null,
      );
      p("M-105 48Q-21 141 110 45 M-97 64 Q-32 144 97 63", null, trim, 3);
      pin(-119, 66);
      pin(119, 66);
    }
  } else {
    p("M-79 44 L-13 108 62 46 94 67 47 207 -87 216 -111 83Z", silk);
    p(
      "M-70 68 L-19 118 -55 106 -12 145 12 113 1 164 60 97 43 196 -64 208Z",
      shade(r.shirt, "412945", 0.44),
      null,
    );
    if (r.cut === "apron" || r.cut === "overalls") {
      p("M-143 58L-115 47 -78 132 72 132 111 51 142 64 123 211 -133 211Z", c);
      p("M-117 86 L-95 149 109 145 104 161 -107 165Z", shadeColor, null);
      pin(-102, 132);
      pin(102, 132);
    } else {
      p(
        "M-176 67 L-109 6 -57 62 -10 201 -135 220 -114 133 -160 101 -128 92Z M111 25 L171 85 133 96 154 109 90 196 34 205 76 77Z",
        c,
      );
      p(
        "M-158 63 L-117 27 -44 147 -98 106 -86 129Z M125 46 L151 79 96 108 135 111 65 169Z",
        shadeColor,
        null,
      );
      p(
        "M-176 67L-108 6 -60 64 -112 22Z M110 24 L169 84 133 96 160 82Z",
        rim,
        null,
      );
      p("M-114 102L-37 173 M112 101L72 155", null, trim, 2);
      if (r.details.includes("chain") || r.cut === "uniform") pin(-114, 123);
    }
    if (r.details.includes("bow")) {
      p("M-16 99Q-70 68 -85 83L-75 144 -20 119 51 147 59 78Z", lining);
      pin(-12, 109);
    }
  }
  cubic(ctx, rim, [158, 66, 0], [226, 85, 9], [225, 102, 6], [249, 154, 0]);
  cubic(
    ctx,
    "#8494c7",
    [-248, 170, 0],
    [-223, 98, 5],
    [-217, 103, 3],
    [-162, 77, 0],
  );
  ctx.restore();
}

export function bust(ctx, r, s) {
  const angle = 0.018 * Math.sin(s.time * 1.9) + (0.5 - s.look) * 0.085;
  ctx.save();
  ctx.translate(385, 204 + Math.sin(s.time * 2) * 1.3);
  const k = r.details.some((d) =>
    [
      "straw",
      "helm",
      "crest",
      "crown",
      "horns",
      "serpents",
      "feathers",
    ].includes(d),
  )
    ? 0.91
    : 1;
  ctx.scale(k, k);
  head(ctx, r, s, 6 * s.yaw, 2 - 5 * s.look, 1, angle, true);
  shoulders(ctx, r, s);
  head(ctx, r, s, 6 * s.yaw, 2 - 5 * s.look, 1, angle);
  ctx.restore();
}
