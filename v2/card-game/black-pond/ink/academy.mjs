import { cubic, ink } from "./brush.mjs";
import { paint, seed } from "./painting.mjs";

const size = 1254;

export async function loadAcademy() {
  async function load(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return paint(image);
  }
  const [day, night] = await Promise.all([
    load("../../assets/greek-drama/academy-porch.webp"),
    load("../../assets/greek-drama/academy-porch-night.webp"),
  ]);
  return { day, night };
}

function marble(ctx, glow, pencil) {
  const rim = pencil ? "#544255" : glow < 0.5 ? "#b4d6ff" : "#fff1ba";
  const shade = pencil ? "#433243" : "#211729";
  const line = (color, x, y, u, v, w) =>
    cubic(ctx, color, [x,y,0], [0.72*x+0.28*u,0.72*y+0.28*v,w],
      [0.22*x+0.78*u,0.22*y+0.78*v,w*0.55], [u,v,0]);
  ctx.save();
  ctx.globalAlpha *= pencil ? 0.85 : 0.6;
  for (const [left, right, top, base] of [
    [463, 572, 202, 810], [632, 718, 268, 687], [1066, 1181, 188, 820],
  ]) {
    const mid = (left + right) / 2;
    const radius = (right - left) / 2;
    for (let i = -3; i <= 3; i++) {
      const x = radius * Math.sin(i * 0.405);
      const a = mid + x * 0.88, b = mid + x;
      line(shade, a - 4, top, b - 4, base - 3, i < 1 ? 4.4 : 2.2);
      line(rim, b + 2, base, a + 2, top + (3-i)*69, i < 1 ? 1.2 : 3.4);
    }
    cubic(ctx, rim, [right-9, top-6, 0], [right-7, top+155, 5],
      [right-4, base-100, 1.6], [right, base, 0]);
    cubic(ctx, shade, [left-7, base-3, 0], [left-7, base+12, 4],
      [right+2, base+12, 3], [right+9, base-3, 0]);
    cubic(ctx, rim, [mid-8, base+15, 0], [right-2, base+16, 4.5],
      [right+10, base+10, 3], [right+1, base-1, 0]);
  }
  line(rim, 7, 787, 459, 741, 5);
  line(shade, 22, 835, 460, 773, 5);
  line(rim, 122, 789, 119, 830, 3);
  line(rim, 455, 743, 461, 773, 3.1);
  for (const [x, y, end] of [[711, 730, 736], [691, 764, 773], [662, 801, 812]]) {
    line(shade, x, y+3, 1063, end+3, 4);
    line(rim, 1060, end, x, y, 5);
    line(rim, x, y, x+97, y+1, 2.8);
  }
  ctx.restore();
}
