import { academy } from "./academy.mjs";
import { cubic, ink, trace } from "./brush.mjs";
import { seed } from "./painting.mjs";
import { lamp, pool } from "./lamp.mjs";
import { castBody, bust } from "./model.mjs";
import { figure } from "./figure.mjs";
import { hand } from "./hand.mjs";
import { portrait } from "./portrait.mjs";

const tau = 2 * Math.PI;

function water(ctx, x, y, w, h, { time, glow, pencil }, column = false) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 108; i++) {
    const v = seed(i + 340),
      phase = time * (1 + seed(i)) + i;
    const a =
      (seed(i + 200) * 2 - 1) * (column ? w * (0.14 + 0.86 * v) : w * 0.5);
    const b = h * v + Math.sin(phase) * 1.7;
    const size = (3 + seed(i + 78) * w * 0.09) * (1 + Math.sin(phase) * 0.45);
    const warm = i % 4 !== 1;
    const light = warm ? glow : 1;
    if (!light) continue;
    ctx.globalAlpha = light * (0.48 + 0.44 * Math.cos(phase));
    const col = pencil
      ? "#51425b"
      : warm
        ? i % 3
          ? "#ffd99a"
          : "#ed9547"
        : "#9cbadd";
    trace(
      ctx,
      [
        [a - size, b, 0],
        [a - size * 0.4, b - 0.55, 1],
        [a, b, 1 + 1.7 * v],
        [a + size * 0.64, b + 0.12, 0.6],
        [a + size, b - 0.5, 0],
      ],
      col,
    );
  }
  ctx.restore();
}

function mirror(ctx, art, s) {
  const { attic, glow, pencil } = s;
  const x = attic ? 898 : 1204,
    y = attic ? 316 : 167;
  const w = attic ? 97 : 54,
    h = attic ? 182 : 118;
  ctx.save();
  ctx.globalAlpha = attic ? 1 - glow : glow;
  ctx.translate(x, y);
  const open = new Path2D();
  if (attic) {
    open.moveTo(-w, 84);
    open.bezierCurveTo(-105, -241, 104, -279, w, 72);
    open.quadraticCurveTo(93, 187, 61, 187);
    open.lineTo(-58, 187);
    open.quadraticCurveTo(-94, 185, -w, 84);
  } else open.ellipse(0, 0, w, h, -0.055, 0, tau);
  const rim = pencil ? "#734b42" : attic ? "#d4efff" : "#ffc875";
  ctx.save();
  ctx.clip(open);
  if (attic)
    ctx.drawImage(art.pond(pencil), 532, 50, 510, 754, -122, -240, 244, 454);
  else if (art.portal)
    ctx.drawImage(art.portal, -64, -125, 128, 250);
  else
    ctx.drawImage(art.attic(pencil), 1170, 35, 398, 752, -66, -138, 133, 275);
  if (!pencil) pool(ctx, 0, 50, w * 1.6, h, attic ? "#77caff" : "#ffaf45", 0.5);
  ctx.restore();
  ink(ctx, open, null, rim, 2.5);
  if (!pencil)
    pool(ctx, 0, h * 0.89, w * 3, 76, attic ? "#77caff" : "#ffb143", 0.54);
  ctx.restore();
}

function dust(ctx, w, h, s) {
  ctx.save();
  for (let i = 0; i < 46; i++) {
    const x = w * seed(451 + i) + Math.sin(s.time * 0.41 + i) * 12;
    const y =
      h * (0.2 + seed(31 + i) * 0.7) + 17 * Math.sin(i * 2 + s.time * 0.52);
    ctx.globalAlpha = 0.36 + 0.32 * Math.sin(s.time * 1.5 + i * 1.66);
    const bright = i % 3 !== 1 && s.glow;
    const r = seed(i) * 1.85 + 0.45;
    if (bright) pool(ctx, x, y, 7 * r, 7 * r, "#ffb95e", 0.45);
    ctx.fillStyle = bright ? "#ffe4a4" : "#b9cffe";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

function reeds(ctx, x, y, size, s, side) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side * size, size);
  for (let i = 0; i < 34; i++) {
    const u = seed(i + 30) * 214 - 70;
    const tipX =
      u + 140 * (seed(i + 759) - 0.27) + 7 * Math.sin(s.time * 1.75 + i * 0.1);
    const tipY = -60 - 135 * seed(i + 32);
    const bow = seed(i + 240) * 80 + 20;
    const col = s.pencil ? "#4d3a3f" : i % 3 ? "#121930" : "#705454";
    cubic(
      ctx,
      col,
      [u, 40, 5],
      [u, -30, 6],
      [tipX - 32, tipY - bow, 3],
      [tipX, tipY, 0],
    );
    if (i % 3) continue;
    for (let f = 0; f < 16; f++) {
      const t = f / 16,
        ax = tipX - 44 * t,
        ay = tipY - bow * t * 0.76 + bow * t * t * 0.48;
      const c = s.pencil ? "#594352" : f % 3 ? "#e9b37d" : "#9f7658";
      cubic(
        ctx,
        c,
        [ax - 1, ay, 1],
        [ax + 9, ay - 7, 5],
        [ax + 19, ay + 10, 2.5],
        [ax + 20, ay + 16, 0],
      );
    }
  }
  ctx.restore();
}

export function wide(ctx, w, h, art, s) {
  const k = Math.max(w / 1672, h / 940);
  const narrow = w / h < 0.88;
  const left = Math.min(
    0,
    Math.max(w - 1672 * k, w * 0.745 - (s.attic ? 898 : 1204) * k),
  );
  const top = narrow
    ? 54
    : Math.min(0, Math.max(h - 940 * k, h * 0.278 - (s.attic ? 315 : 175) * k));
  if (s.academy) academy(ctx, w, h, art.academy, s);
  else {
    const bed = s.attic ? (s.glow > 0.5 ? art.attic : art.dark) : art.pond;
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(k, k);
    if (narrow) {
      ctx.drawImage(
        bed(s.pencil),
        0,
        0,
        1672,
        22,
        0,
        -54 / k,
        1672,
        54 / k + 1,
      );
    }
    ctx.drawImage(bed(s.pencil), 0, 0);
    mirror(ctx, art, s);
    if (!s.attic) {
      water(ctx, 1204, 305, 116, 273, s, true);
      water(ctx, 815, 322, 595, 240, s);
      if (!s.pencil) {
        pool(ctx, 1204, 402, 88, 175, "#ffac50", 0.19 * s.glow);
        pool(ctx, 158, 189, 220, 100, "#ffb451", 0.14);
      }
    }
    ctx.restore();
  }
  const scale =
    s.shot === "vista"
      ? Math.min(h / 868, w / 530)
      : Math.min(h / 568, w / 335);
  const origin = s.actor
    ? Math.min(w * 0.4, Math.max(149 * scale, w * 0.316))
    : Math.min(w * 0.283, w - 218 * scale);
  const hits = [
    {
      action: "cross",
      x: left + (s.attic ? 898 : 1204) * k,
      y: top + (s.attic ? 316 : 167) * k,
      rx: (s.attic ? 108 : 68) * k,
      ry: (s.attic ? 202 : 132) * k,
    },
    {
      action: "face",
      x: origin + 20 * scale,
      y: h * 0.899 - 370 * scale,
      rx: 57 * scale,
      ry: 88 * scale,
    },
  ];
  if (s.academy) hits.shift();
  if (s.mesh) s.mesh(ctx, w, h, hits);
  else {
    ctx.save();
    ctx.translate(origin - 390 * scale, h * 0.899 - 530 * scale);
    ctx.scale(scale, scale);
    if (!s.attic && !s.academy) {
      ink(
        ctx,
        "M430 528L459 517L537 520L566 532L524 541L441 538L419 533Z",
        "#30273b",
        "#201b2e",
        1,
      );
      ink(
        ctx,
        "M431 527L459 518L526 520L555 529L503 531L467 528L434 533Z",
        "#625057",
      );
      cubic(
        ctx,
        "#a48168",
        [417, 533, 0],
        [463, 524, 2],
        [510, 526, 4],
        [554, 530, 0],
      );
    }
    if (s.here && !s.pencil)
      pool(ctx, 466, 524, 182, 42, "#f7ac52", s.glow * (0.49 + 0.36 * s.lower));
    pool(ctx, 384, 529, 113, 13, "#0f0d20", 0.92);
    if (s.here) pool(ctx, 485, 529, 36, 6, "#120e20", s.lower);
    const center = (s.actor ? castBody : figure)(ctx, s, (x, y) => {
      if (!s.here) return;
      if (!s.pencil) pool(ctx, x, y + 51, 104, 116, "#ff993d", s.glow * 0.43);
      hits.unshift({
        action: "carry",
        x: origin + (x - 390) * scale,
        y: h * 0.899 + (y - 486) * scale,
        rx: Math.max(25, 35 * scale),
        ry: Math.max(30, 50 * scale),
      });
      lamp(ctx, x, y, 82, s);
    });
    if (s.actor) {
      const target = hits.find((h) => h.action === "face");
      target.x = origin + (center[0] - 390) * scale;
      target.y = h * 0.899 + (center[1] - 530) * scale;
      target.ry = 56 * scale;
    }
    ctx.restore();
  }
  if (s.academy) return hits;
  if (!s.attic) {
    reeds(ctx, 0, h, Math.min(w / 1140, h / 820), s, 1);
    reeds(ctx, w, h, Math.min(w / 980, h / 720), s, -1);
  }
  if (!s.pencil) dust(ctx, w, h, s);
  return hits;
}

export function close(ctx, w, h, art, s) {
  const face = s.shot === "face" || s.shot === "talk";
  const scale =
    face && s.actor
      ? Math.min(h / 463, w / 315)
      : Math.max(h / 450, Math.min(w / 768, h / 407));
  const eye = s.actor ? 385 : Math.max(386, 528 - (w * 0.35) / scale);
  const left = w / 2 - (face ? eye : 409) * scale,
    top =
      face && s.actor
        ? h - Math.min(505 * scale, (h + 437 * scale) / 2)
        : h - 450 * scale;
  ctx.save();
  const bg = (s.attic ? (s.glow > 0.5 ? art.attic : art.dark) : art.pond)(
    s.pencil,
  );
  if (s.academy) academy(ctx, w, h, art.academy, s);
  else if (s.attic) ctx.drawImage(bg, 118, 48, 917, 852, 0, 0, w, h);
  else if (face) ctx.drawImage(bg, 498, 0, 580, 289, 0, 0, w, h);
  else {
    ctx.drawImage(bg, 550, 302, 606, 425, 0, 0, w, h);
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(scale, scale);
    water(ctx, 616, 87, 138, 205, s, true);
    ctx.restore();
  }
  if (!s.pencil) dust(ctx, w, h, s);
  if (s.mesh) {
    s.mesh(ctx, w, h);
    ctx.restore();
    return;
  }
  ctx.translate(left, top);
  ctx.scale(scale, scale);
  if (face && s.actor) bust(ctx, s.actor, s);
  else if (face) portrait(ctx, s);
  else {
    if (!s.attic && !s.academy) {
      ink(
        ctx,
        "M-800 460 L-148 377 114 398 224 360 264 366 343 354 495 370 622 359 693 374 723 411 680 467Z",
        s.pencil ? "#eedeca" : "#30293a",
        "#1d1928",
        3,
      );
      for (let i = 0; i < 106; i++) {
        const x = 235 + seed(i + 1341) * 398,
          y = 377 + seed(i) * 63;
        const c = s.pencil
          ? "#a99588"
          : i % 3 === 1
            ? "#534150"
            : i % 4
              ? "#766059"
              : "#1f1e30";
        trace(
          ctx,
          [
            [x - 34, y + 4, 1],
            [x, y - 1, seed(i + 20) * 13],
            [x + 31, y + 1, 0],
          ],
          c,
        );
      }
      reeds(ctx, 108, 460, 0.92, s, 1);
    }
    hand(ctx, s);
  }
  ctx.restore();
}
