import { ink, cubic } from "./brush.mjs";

const line = "#211922";
function oval(ctx, x, y, rx, ry, color, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

// Both eyes share the light and gaze. The farther eye turns into the profile.
function eye(ctx, far, look, blink, glow) {
  ctx.save();
  ctx.translate(far ? 481 : 383, far ? 133 : 130);
  if (far) {
    ctx.rotate(0.24);
    ctx.scale(0.50, 0.84);
  }
  const open = (1 - blink) * (0.78 + 0.22 * look);
  const top = [1, 0], a = [13, 9 - 26 * open], b = [44, 13 - 58 * open], tip = [55, 11];
  const shape = new Path2D();
  shape.moveTo(...top);
  shape.bezierCurveTo(...a, ...b, ...tip);
  shape.bezierCurveTo(44, 13, 13, 9, ...top);
  ink(ctx, shape, glow > 0.5 ? "#ffe7cd" : "#c0cadd", "#8b5148", 1.2);
  ctx.save();
  ctx.clip(shape);
  const x = 36 + 6 * look, y = 2 - 7.5 * look;
  oval(ctx, x, y, 8.6, 17.1, "#46202a", -0.26);
  oval(ctx, x, y, 7.4, 15.8, "#ac522d", -0.26);
  oval(ctx, x + 1.6, y + 7, 6.1, 8, "#f7a338", -0.26);
  oval(ctx, x + 1.9, y + 1.7, 3.8, 10.2, line, -0.24);
  ctx.translate(0, 6);
  ink(ctx, shape, null, "#431f2e66", 9);
  ctx.restore();
  if (open > 0) {
    ctx.save();
    ctx.clip(shape);
    oval(ctx, x + 3.3, y + 11.4, 3.1, 3.6, "#fff3be");
    oval(ctx, x - 3, y - 4, 1.7, 2.2, "#fff9dd");
    oval(ctx, x + 3.5, y - 7, 1.4 + glow, 2.1 + glow, "#fff9ec");
    ctx.restore();
  }
  const roots = [...top, 6];
  cubic(ctx, line, roots, [...a, 10], [...b, 6.7], [...tip, 0]);
  cubic(ctx, line, [-19, -5, 0], [-6, -3, 2], [3, -8 * open, 9], [11, 4 - 16 * open, 2]);
  cubic(ctx, "#703b39", [-7, -11, 0], [8, a[1] - 8, 2], [44, b[1] - 11, 2], [55, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 7 - (22 + i) * open;
    cubic(ctx, line, [31 + i * 4, y, 2], [34 + i * 4, y, 3], [41 + i * 4, y - 3, 0.8], [41 + i * 4, y - 8, 0]);
  }
  ctx.restore();
}

export function portrait(ctx, { time, glow, look, blink }) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.translate(0, Math.sin(2 * time) * 0.8);
  eye(ctx, false, look, blink, glow);
  eye(ctx, true, look, blink, glow);
  ctx.restore();
}
