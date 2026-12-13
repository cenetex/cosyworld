import { cubic, ink } from "./brush.mjs";
import { paint, seed } from "./painting.mjs";

const size = 1254;

export async function loadAcademy(source = (url) => url) {
  async function load(url) {
    const image = new Image();
    image.src = source(url);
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
  const rim = pencil ? "#544255" : tint([180, 214, 255], [255, 241, 186], glow);
  const shade = pencil ? "#433243" : "#211729";
  const line = (color, x, y, u, v, w) =>
    cubic(
      ctx,
      color,
      [x, y, 0],
      [0.72 * x + 0.28 * u, 0.72 * y + 0.28 * v, w],
      [0.22 * x + 0.78 * u, 0.22 * y + 0.78 * v, w * 0.55],
      [u, v, 0],
    );
  ctx.save();
  ctx.globalAlpha *= pencil ? 0.85 : 0.6;
  for (const [left, right, top, base] of [
    [463, 572, 202, 810],
    [632, 718, 268, 687],
    [1066, 1181, 188, 820],
  ]) {
    const mid = (left + right) / 2;
    const radius = (right - left) / 2;
    for (let i = -3; i <= 3; i++) {
      const x = radius * Math.sin(i * 0.405);
      const a = mid + x * 0.88,
        b = mid + x;
      line(shade, a - 4, top, b - 4, base - 3, i < 1 ? 4.4 : 2.2);
      line(rim, b + 2, base, a + 2, top + (3 - i) * 69, i < 1 ? 1.2 : 3.4);
    }
    cubic(
      ctx,
      rim,
      [right - 9, top - 6, 0],
      [right - 7, top + 155, 5],
      [right - 4, base - 100, 1.6],
      [right, base, 0],
    );
    cubic(
      ctx,
      shade,
      [left - 7, base - 3, 0],
      [left - 7, base + 12, 4],
      [right + 2, base + 12, 3],
      [right + 9, base - 3, 0],
    );
    cubic(
      ctx,
      rim,
      [mid - 8, base + 15, 0],
      [right - 2, base + 16, 4.5],
      [right + 10, base + 10, 3],
      [right + 1, base - 1, 0],
    );
  }
  line(rim, 7, 787, 459, 741, 5);
  line(shade, 22, 835, 460, 773, 5);
  line(rim, 122, 789, 119, 830, 3);
  line(rim, 455, 743, 461, 773, 3.1);
  for (const [x, y, end] of [
    [711, 730, 736],
    [691, 764, 773],
    [662, 801, 812],
  ]) {
    line(shade, x, y + 3, 1063, end + 3, 4);
    line(rim, 1060, end, x, y, 5);
    line(rim, x, y, x + 97, y + 1, 2.8);
  }
  ctx.globalAlpha *= 0.68;
  cubic(ctx, shade, [770, 600, 0], [817, 559, 4], [764, 520, 7], [866, 468, 0]);
  cubic(ctx, rim, [855, 596, 0], [800, 593, 3], [818, 500, 4], [862, 467, 0]);
  cubic(ctx, rim, [805, 547, 0], [794, 529, 2], [818, 500, 3], [792, 480, 0]);
  ctx.restore();
}
function tint(night, day, k) {
  return `rgb(${night.map((channel, i) => Math.round(channel * (1 - k) + day[i] * k)).join(" ")})`;
}

function olive(ctx, time, glow, pencil) {
  const branch = tint([25, 25, 40], [73, 45, 26], glow);
  const silver = tint([138, 181, 214], [255, 232, 163], glow);
  const blades = [
    tint([21, 35, 54], [78, 77, 31], glow),
    tint([34, 51, 68], [129, 121, 49], glow),
    tint([42, 71, 87], [155, 140, 67], glow),
  ];
  function shoot(x, y, angle, length, phase) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + 0.024 * Math.sin(time * 1.25 + phase));
    const point = (t) => [length * t, 22 * t * (2 - t)];
    cubic(
      ctx,
      branch,
      [0, 0, 5],
      [length * 0.33, 15, 3.8],
      [length * 0.67, 22, 2],
      [length, 22, 0],
    );
    for (let i = 0; i < 9; i++) {
      const t = (i + 1) / 9,
        side = i % 2 ? 1 : -1;
      const pulse = Math.sin(time * 1.8 + phase + t * 3);
      const a = i === 8 ? 0.05 : side * (0.67 + 0.5 * seed(i + phase)) + 0.35;
      ctx.save();
      ctx.translate(...point(t));
      ctx.rotate(a + 0.058 * pulse);
      const k = 0.78 + 0.33 * seed(i * 33 + phase);
      ctx.scale(k, k * (0.93 + 0.15 * pulse));
      ink(ctx, "M0 0Q21 -23 73 3Q28 18 0 0Z", blades[i % 3], branch, 0.95);
      cubic(ctx, silver, [1, 0, 0], [28, -8, 1.2], [52, 0, 1.2], [70, 3, 0]);
      if (!pencil) {
        ctx.globalAlpha *= 0.44 + 0.31 * pulse;
        cubic(
          ctx,
          silver,
          [2, -1, 0],
          [23, -13, 2.6],
          [48, -8, 4.5],
          [72, 3, 0],
        );
      }
      ctx.restore();
    }
    ctx.restore();
  }
  shoot(41, 239, 0.91, 171, 1.1);
  shoot(129, 351, 0.34, 153, 2.4);
  shoot(-29, 235, 1.08, 221, 4.7);
}

function light(ctx, time, glow) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = tint([141, 189, 255], [255, 214, 121], glow);
  for (let i = 0; i < 108; i++) {
    const wall = i < 36;
    const u = seed(i * 3 + 8),
      v = seed(i * 7 + 1);
    const phase = Math.sin(time * 1.37 + u * 6 + v * 3);
    const x = wall ? 49 + u * 153 + v * 164 : 100 + u * 605 + v * 287;
    const y = wall ? 738 - v * 250 : 1128 - v * 255 - u * 85;
    ctx.globalAlpha = (0.044 + 0.031 * phase) * (0.85 + 0.42 * glow);
    ctx.beginPath();
    ctx.ellipse(
      x + phase * 9,
      y + phase * 2,
      9 + 23 * seed(i + 13),
      4 + 6 * seed(i + 58),
      (wall ? -1.12 : -0.16) + 0.12 * phase,
      0,
      2 * Math.PI,
    );
    ctx.fill();
  }
  for (let i = 0; i < 45; i++) {
    const phase = i * 2.4 + time * (0.43 + seed(i));
    const x = 70 + seed(i + 771) * 1130 + Math.sin(phase * 0.57) * 24;
    const y = 204 + seed(i + 367) * 700 + Math.cos(phase * 0.42) * 29;
    ctx.globalAlpha = 0.27 + Math.sin(phase) * 0.25;
    ctx.beginPath();
    ctx.arc(x, y, 0.7 + seed(i + 124) * 1.85, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

export function academy(ctx, w, h, art, s) {
  const { time, day: glow, pencil, shot } = s;
  const zoom =
    shot === "face"
      ? 1.52
      : shot === "talk"
        ? 1.31
        : shot === "hand"
          ? 1.24
          : shot === "wide"
            ? 1.1
            : 1;
  const scale = (Math.max(w, h) * zoom) / size;
  const center =
    shot === "face"
      ? 521
      : shot === "hand"
        ? 760
        : Math.max(664, 884 - (h * 0.4) / scale);
  const top = Math.min(0, Math.max(h - scale * size, h / 2 - scale * center));
  ctx.save();
  ctx.translate((w - size * scale) / 2, top);
  ctx.scale(scale, scale);
  if (glow < 1) ctx.drawImage(art.night(pencil), 0, 0, size, size);
  if (glow > 0) {
    ctx.save();
    ctx.globalAlpha *= glow;
    ctx.drawImage(art.day(pencil), 0, 0, size, size);
    ctx.restore();
  }
  const prior = ctx.pencil;
  ctx.pencil = pencil;
  marble(ctx, glow, pencil);
  olive(ctx, time, glow, pencil);
  if (!pencil) light(ctx, time, glow);
  ctx.pencil = prior;
  ctx.restore();
}
