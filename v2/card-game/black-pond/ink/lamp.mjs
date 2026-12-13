import { ink, cubic } from "./brush.mjs";

export function pool(ctx, x, y, rx, ry, color, strength = 1) {
  if (ctx.pencil || strength <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  wash.addColorStop(0, color);
  wash.addColorStop(1, color.slice(0, 7) + "00");
  ctx.globalAlpha *= strength;
  ctx.fillStyle = wash;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function oval(ctx, x, y, rx, ry, fill, outline, width = 1.5) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ink(ctx, p, fill, outline, width);
}

// Handle pivot is the local origin. The sole sits exactly 330 units below it.
// The bail passes between the palm and the row of curled fingers.
export function lamp(ctx, x, y, height, { time, glow }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 330, height / 330);
  ctx.lineJoin = ctx.lineCap = "round";
  const pen = "#171326",
    brass = "#aa6539",
    hot = "#ffcf76",
    cool = "#8589a1";
  const flare =
    glow * (0.94 + 0.04 * Math.sin(time * 11) + 0.02 * Math.sin(time * 19));
  const shine = glow > 0.4 ? hot : cool;
  const body = ctx.createLinearGradient(-85, 0, 85, 0);
  for (const [stop, col] of [
    [0, pen],
    [0.08, "#614040"],
    [0.18, "#333042"],
    [0.31, "#252034"],
    [0.61, "#1c1b2a"],
    [0.84, "#58332a"],
    [0.95, "#272536"],
    [1, pen],
  ])
    body.addColorStop(stop, col);
  const draw = (d, fill = body, edge = pen, w = 3) =>
    ink(ctx, d, fill, edge, w);
  const line = (d, col, w = 1.5) => ink(ctx, d, null, col, w);
  const bail = "M-69 121 C-68 56 -69 -2 0 0 C67 1 67 56 68 121";
  line(bail, pen, 7);
  line(bail, brass, 3.7);
  cubic(ctx, shine, [-69, 114, 0], [-67, 43, 4], [-65, 10, 2], [-24, 4, 0]);
  cubic(ctx, shine, [23, 4, 0], [67, 9, 3.5], [66, 75, 2], [68, 116, 0]);
  oval(ctx, 0, 49, 13, 11, pen, brass, 2);
  oval(ctx, 0, 49, 8, 7, "#544049", pen);
  draw(
    "M-32 135 L-39 80 -55 75 Q-56 65 -31 60 L-13 52 H13 L33 61 Q58 66 55 75 L39 80 32 135Z",
  );
  draw("M-54 74 Q-9 64 54 74 Q18 84 -54 74Z", "#493135", brass, 1);
  line(
    "M-53 71 Q-29 65 -8 66 M24 66 Q42 66 54 72 M-36 103 Q0 97 36 103",
    shine,
  );
  for (let i = -2; i <= 2; i++) {
    const u = i * 15;
    oval(ctx, u, 89 + Math.abs(i), 5, 3.4, pen, brass, 1);
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    draw(
      "M31 104 Q69 99 73 139 L87 239 Q90 272 50 279 L47 258 Q71 253 66 228 L54 142 Q52 123 31 125Z",
    );
    line("M35 107 Q66 103 69 139 L83 233 M84 244 Q83 263 66 268", cool);
    line("M40 122 Q56 123 58 144 L70 236 Q71 251 57 256", shine, 3);
    oval(ctx, 68, 120, 9, 10, brass, pen);
    oval(ctx, 68, 120, 5, 6, pen, shine, 1.2);
    ctx.restore();
  }
  const glass =
    "M-37 130 C-44 161 -70 188 -55 233 Q-47 259 -24 267 H24 Q49 257 56 229 C69 187 43 157 37 130Z";
  draw(glass, "#323149de");
  ctx.save();
  ctx.clip(new Path2D(glass));
  ctx.globalAlpha *= flare;
  const amber = ctx.createRadialGradient(0, 212, 1, 0, 212, 90);
  ["#fff8be", "#ffca4c", "#df7428", "#723527"].forEach((c, i) =>
    amber.addColorStop(i / 3, c),
  );
  ctx.fillStyle = ctx.pencil ? "#ece2d1" : amber;
  ctx.fillRect(-70, 120, 140, 160);
  pool(ctx, 0, 213, 47, 62, "#fffbc2");
  ctx.save();
  ctx.translate(0, 228);
  ctx.transform(
    1,
    0,
    Math.sin(6 * time) * 0.07,
    1 + Math.sin(15 * time) * 0.045,
    0,
    0,
  );
  ink(ctx, "M-4 0 C-29 -22 -3 -38 -2 -61 Q1 -44 10 -33 Q25 -8 4 0Z", "#fffde0");
  ctx.restore();
  ctx.restore();
  draw(
    "M-37 264 L-26 251 -22 239 -12 237 -9 226 H9 L12 237 22 239 26 251 37 264Z",
    brass,
  );
  draw("M-22 243 Q-5 237 22 243 L26 252 Q0 257 -26 252Z");
  line("M-16 239 L12 238 M-25 251 L-8 249", shine, 2);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ink(
      ctx,
      "M40 156 Q55 185 50 211 L44 223 44 195 38 182Z M34 152 L38 170 31 166Z",
      "#fff5cd85",
    );
    line("M47 165 Q67 212 48 241 M43 248 L31 259", shine, 2.7);
    const wire = "M-71 187 Q-20 207 70 249";
    line(wire, pen, 4.6);
    line(wire, brass, 2.5);
    line("M-65 189 L-36 202 M15 222 L52 240", shine, 1.3);
    oval(ctx, 71, 187, 5, 7, brass, pen);
    oval(ctx, 71, 187, 2, 4, shine);
    ctx.restore();
  }
  draw(
    "M-42 108 Q0 102 42 108 L42 123 51 130 51 135 Q0 129 -51 135 V130 L-42 123Z",
  );
  line(
    "M-42 111 Q-20 108 14 109 M-45 128 Q-10 123 39 127 M-48 134 Q0 129 49 134",
    shine,
    2,
  );
  draw(
    "M-52 257 Q0 265 52 257 L54 270 75 283 79 306 88 315 88 323 Q0 337 -88 323 L-88 315 -79 306 -75 283 -54 270Z",
  );
  draw("M-54 269 Q0 275 54 269 L75 283 Q8 292 -75 283Z", "#55404a", brass, 2);
  line(
    "M-73 285 Q-52 289 -12 288 M10 288 Q62 287 72 284 M-85 315 Q0 326 85 315 M-51 259 Q-7 265 50 259",
    shine,
    2,
  );
  line("M-77 307 Q-28 315 40 311 M-59 293 L-62 303", cool, 2);
  oval(ctx, 40, 277, 15, 7, pen, brass, 3);
  oval(ctx, 40, 274, 12, 5, brass, shine);
  ctx.globalCompositeOperation = "screen";
  pool(ctx, 0, 211, 154, 162, "#fda42c", 0.46 * flare);
  pool(ctx, 0, 207, 75, 89, "#ffaf43", 0.51 * flare);
  ctx.restore();
}
