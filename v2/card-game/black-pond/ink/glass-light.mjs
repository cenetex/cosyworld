import { pool } from "./lamp.mjs";
import { seed } from "./painting.mjs";
import { ink } from "./brush.mjs";

export function ease(lo, hi, t) {
  const u = Math.min(1, Math.max(0, (t - lo) / (hi - lo)));
  return u * u * (3 - 2 * u);
}

function leaf(ctx, x, y, angle, size, green) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ink(ctx, "M-68 4 Q-33 -34 69 -6 Q0 29 -68 4 Z", green, "#3d3627", 2);
  ink(ctx, "M-66 4 Q-8 -11 67 -6 Q8 3 -66 4", "#e7c97791");
  ink(ctx, "M-88 11 Q-51 -2 52 -4", null, "#e7bb70", 2);
  ctx.restore();
}

export function finding(ctx, x, y, size, t, light) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  const breeze = ease(21.15, 22.66, t);
  ctx.rotate(-0.34);
  ctx.scale(1, 0.77);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  pool(ctx, 0, 12, 220, 57, "#392120", 0.72);
  ctx.restore();
  ctx.globalAlpha = 0.25 + 0.75 * light;
  const outline =
    "M-61 -12 L100 -12 L112 0 L108 11 L106 39 L90 39 L90 24 L77 24 L77 34 L60 34 L60 10 L-61 10 Z";
  ink(ctx, outline, "#bb7934", "#412535", 5);
  ink(ctx, "M-57 -9 L98 -9 L104 -4 L-57 0 Z", "#ffe68e");
  ink(ctx, "M-62 5 L103 5 L103 9 L-62 9 Z", "#6b3923");
  for (const u of [-51, -39, 47]) {
    ctx.save();
    ctx.translate(u, 0);
    ink(ctx, "M-4 -15 L4 -15 L3 15 L-3 15Z", "#e5a84f", "#673c28", 2);
    ctx.restore();
  }
  for (const [dx, dy, r] of [
    [-81, -21, 20],
    [-107, 0, 20],
    [-81, 21, 20],
  ]) {
    for (const [off, line, col] of [
      [2, 17, "#4e2b26"],
      [0, 12, "#cd8642"],
      [-3, 5, "#ffe391"],
    ]) {
      ctx.beginPath();
      ctx.arc(dx, dy + off, r, 0, Math.PI * 2);
      ctx.lineWidth = line;
      ctx.strokeStyle = col;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  leaf(
    ctx,
    -42 - 166 * breeze,
    -10 - 94 * breeze,
    0.76 + 2.4 * breeze,
    1.36,
    "#87924d",
  );
  leaf(ctx, -148, -89, -0.46, 0.87, "#646a3c");
  const glint =
    Math.pow(Math.max(0, Math.sin((t - 21.91) * 3.3)), 6) *
    ease(21.92, 22.15, t);
  ctx.translate(-101, -17);
  ctx.scale(glint, glint);
  pool(ctx, 0, 0, 90, 90, "#fff5b9", 0.67);
  ink(
    ctx,
    "M0 -59 Q3 -7 10 -5 L58 0 L11 4 Q4 6 0 59 Q-3 8 -9 5 L-62 0 L-11 -5 Q-4 -7 0 -59Z",
    "#fffde2",
  );
  ctx.restore();
}

export function keyShot(ctx, w, h, art, time, age, day) {
  const k = w / 1600;
  ctx.save();
  ctx.scale(k, k);
  const zoom = 1 + 0.074 * ease(0, 2.8, age);
  ctx.translate(800, 450);
  ctx.scale(zoom, zoom);
  ctx.translate(-800, -450);
  for (const [image, a] of [
    [art.night(false), 1],
    [art.day(false), day],
  ]) {
    ctx.globalAlpha = a;
    ctx.drawImage(image, 908, 524, 463, 261, 0, 0, 1600, 900);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "screen";
  pool(ctx, 840, 518, 1060, 381, "#ffbd4c", 0.44);
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 16; i++) {
    const x = 1600 * seed(i * 23 + 7),
      y = 900 * seed(710 + i);
    if (x > 360 && x < 1160 && y > 200 && y < 760) continue;
    ctx.globalAlpha = 0.72;
    leaf(
      ctx,
      x + Math.cos(i + time * 2) * 1.6,
      y,
      i * 43,
      0.57 + 0.48 * seed(i + 2),
      "#686639",
    );
  }
  ctx.globalAlpha = 1;
  finding(ctx, 794, 509, 2.28, time, day);
  ctx.restore();
}

export function ripple(ctx, portal, w, h, time, lit) {
  const x = w * (1204 / 1672),
    y = h * 0.324;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 96; i++) {
    const a = i / 96,
      dy = h * (0.008 + a * 0.244);
    const offset =
      Math.sin(21 * a - time) * a * 8 + Math.sin(i * 4 + time) * a * 28;
    ctx.globalAlpha = (1 - a) * (0.3 + 0.19 * seed(i)) * (0.55 + lit);
    const width = w * (0.064 + 0.029 * a);
    ctx.drawImage(
      portal,
      0,
      Math.max(0, portal.height * (1 - a) - 5),
      portal.width,
      5,
      x + offset - width / 2,
      y + dy,
      width,
      h * 0.0027,
    );
  }
  ctx.globalAlpha = 1;
  pool(ctx, x, y + h * 0.062, w * 0.065, h * 0.115, "#ffc566", lit * 0.37);
  ctx.restore();
}

export function carryLight(ctx, w, h, t) {
  const progress = ease(18.74, 20.73, t);
  let light;
  ctx.save();
  ctx.scale(w / 1600, h / 900);
  ctx.globalCompositeOperation = "screen";
  for (let k = 0; k < 120; k++) {
    const u = progress - k / 310;
    if (u < 0) break;
    const width = 1 - k / 121;
    const x =
      654 +
      509 * u +
      60 * Math.sin(u * Math.PI * 2) +
      (14 * (seed(k + 374) - 0.5) * k) / 20;
    const y =
      699 -
      480 * u -
      104 * Math.sin(u * Math.PI) +
      (21 * (seed(k + 1) - 0.5) * k) / 30;
    const r = 2 + 5.2 * width;
    if (!k) {
      light = { x, y, u };
      pool(ctx, x, y, 114, 99, "#ff983d", 0.66);
      pool(ctx, x, y, 35, 36, "#fff0af", 1);
      pool(ctx, x, 690 - 389 * u, 145, 37, "#ffd964", 0.34);
    }
    ctx.fillStyle = k % 3 ? "#fff0bb" : "#ffb346";
    ctx.globalAlpha = width * (0.54 + 0.44 * Math.sin(t * 15 + k));
    ctx.beginPath();
    ctx.ellipse(x, y, r, 0.61 * r, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return light;
}
