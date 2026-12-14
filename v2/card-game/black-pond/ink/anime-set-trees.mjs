import { tau } from "./anime-set-paint.mjs";

function gate(p, x, y, s, far) {
  const { ctx, box, path, wash, grove, ink, edge, night, hill } = p;
  const red = night ? "#8c2c42" : "#ba3032", bright = night ? "#d4524d" : "#ff7252";
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.globalAlpha = far ? 0.68 : 1;
  for (const i of [-1, 1]) {
    const a = i * 346;
    path(ink, [a - 28, -449, a + 28, -449, a + i * 15 + 28, 5, a + i * 15 - 28, 5]);
    path(red, [a - 25, -444, a + 25, -444, a + i * 15 + 25, -38, a + i * 15 - 25, -38]);
    path(bright, [a + 13, -442, a + 23, -442, a + i * 15 + 23, -40, a + i * 15 + 13, -40]);
    path("#480f2c88", [a - 25, -440, a - 4, -440, a + i * 15 - 4, -40, a + i * 15 - 25, -40]);
    box(ink, a + i * 15 - 31, -59, 62, 61);
    box(grove, a + i * 15 - 18, -52, 33, 49);
    box(ink, a + i * 15 - 35, -12, 70, 15);
    box(ink, a - 37, -446, 74, 22);
    box(bright, a - 29, -423, 53, 4);
    box("#510d2788", a - 27, -419, 53, 39);
  }
  box(ink, -429, -387, 858, 34);
  box(red, -420, -387, 840, 27);
  box(bright, -417, -387, 834, 6);
  box(ink, -23, -428, 46, 41);
  box(red, -18, -428, 36, 41);
  for (const i of [-1, 1]) box(ink, i * 396 - 4, -398, 8, 35);
  const band = (y, height, w, rise, color) => {
    ctx.beginPath();
    ctx.moveTo(-w, y - rise);
    ctx.quadraticCurveTo(0, y + rise, w, y - rise);
    ctx.lineTo(w - 19, y + height - rise);
    ctx.quadraticCurveTo(0, y + height + rise, -w + 19, y + height - rise);
    ctx.fillStyle = color;
    ctx.fill();
  };
  band(-469, 39, 497, 41, wash(-486, -437, red, bright, red));
  band(-484, 24, 521, 48, ink);
  band(-484, 7, 521, 48, grove);
  band(-486, 3, 521, 48, hill);
  band(-458, 4, 484, 40, edge + "8a");
  if (!far) {
    const rope = (x) => -324 + 58 * (1 - (x / 348) ** 2);
    const points = [];
    for (let x = -348; x <= 348; x += 3) points.push(x, rope(x));
    path(ink, points, 9);
    path(night ? hill : "#bc7746", points, 6);
    for (let x = -348; x < 348; x += 8) {
      const h = rope(x);
      path(night ? "#b78f6a" : "#ffd484", [x, h - 2, x - 2, h + 3], 2);
    }
    for (let x = -270; x <= 270; x += 90) {
      const h = rope(x);
      path(night ? "#dfd8cc" : "#fff9df", [x - 5, h, x + 5, h, x + 7, h + 14,
        x + 3, h + 12, x + 6, h + 28, x, h + 27, x + 5, h + 44,
        x - 7, h + 41, x - 10, h + 24, x - 5, h + 25, x - 8, h + 11, x - 3, h + 12]);
    }
  }
  ctx.restore();
}

function lantern(p, x, y, scale) {
  const { ctx, box, oval, path, glow, ink, grove, hill, lamp, edge } = p;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  box(ink, -15, -137, 30, 135);
  box(grove, -9, -124, 20, 123);
  box(hill, -7, -120, 7, 111);
  for (const level of [-127, -37, -21, -8]) {
    const width = level === -127 ? 69 : 64 + level;
    box(ink, -width / 2, level, width, 13);
    box(hill, -width / 2, level, width, 3);
  }
  box(ink, -25, -191, 50, 66);
  box(lamp, -20, -181, 40, 48);
  for (let k = -1; k <= 1; k++) box(ink, k * 10 - 1, -181, 2, 48);
  box(ink, -20, -160, 40, 2);
  path(ink, [-52, -179, -23, -203, 0, -219, 23, -203, 52, -179]);
  path(grove, [-50, -184, 0, -217, 2, -184]);
  path(hill, [-42, -187, 0, -216, -9, -195]);
  path(edge, [-43, -187, 0, -216], 1.5);
  oval(ink, 0, -222, 10, 11);
  glow(0, -158, 123, "#fff8a79c", "#ec65153a", "#ff982400");
  ctx.restore();
}

function maple(p, x, y, turn, scale) {
  const { ctx, random: r, path, oval, ink, grove, night } = p;
  const leaf = night ? ["#211537", "#401c40", "#742043", "#ba4643", "#db6943"]
    : ["#471d44", "#801e39", "#b42f26", "#ed5326", "#ffa845"];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(turn * scale, scale);
  for (const [bx, by, reach] of [[10, -90, 0.34], [21, -188, 0.64], [28, -291, 0.78],
    [56, -426, 1.29], [59, -517, 1.52], [44, -580, 0.93]]) {
    const cx = bx + 256 * reach, cy = by - 57;
    path(ink, [bx - 18, by - 11, bx + 105 * reach, by - 50, cx, cy, bx + 114 * reach, by - 29, bx + 9, by + 20]);
    for (let i = 0; i < 23; i++) {
      const t = r(-0.3, 1.1);
      const xx = cx - t * reach * 201, yy = cy + r(-41, 12) + t * 21;
      const w = r(20, 88), h = r(8, 33);
      path(ink, [xx, yy, xx - 20, yy + 19, xx - 86, yy + 21], 2.6);
      oval(leaf[1], xx, yy, w, h, -0.08);
      for (let j = 0; j < 58; j++) {
        const a = r(0, tau), d = Math.sqrt(r(0, 1.45));
        const v = Math.sin(a) * d;
        const l = Math.max(0, Math.min(4, Math.floor(2.5 - 1.7 * v + r(-1.2, 1.2))));
        oval(leaf[l], xx + Math.cos(a) * d * w, yy + v * h, r(2, 10), r(1, 3.4), r(-0.93, 0.6));
      }
    }
  }
  path(ink, [-75, 21, -31, -282, 7, -456, 65, -621, 77, -614, 49, -445, 55, -288, 24, -112, 52, 0]);
  for (let i = 0; i < 21; i++) {
    const u = r(-33, 25);
    path(grove, [u, r(-36, -6), u + 15, -260, u * 0.49 + 32, -418], 1.45);
  }
  ctx.restore();
}

export function forest(p) {
  const { box, path, oval, wash, random: r, hill, far, grove, ink, edge, rim } = p;
  box(wash(369, 681, far + "00", hill, grove), -120, 369, 1520, 380);
  for (let i = 0; i < 104; i++) {
    const x = r(-120, 1400), y = r(348, 466);
    const h = r(109, 299) * (0.45 + Math.abs(x - 692) / 652);
    const c = i < 43 ? hill : grove;
    box(c, x, y - h, 4, h + 98);
    for (let k = 0; k < 21; k++) {
      const a = y - h + k * h / 24, w = (4 + k) * h * r(0.004, 0.011);
      path(c, [x, a - 25, x - w, a + 13, x + w, a + 6]);
    }
  }
  box(wash(175, 527, far + "00", rim + "63", hill), -120, 175, 1520, 407);
  for (let i = 0; i < 660; i++) {
    const x = r(-120, 1400), y = r(414, 580);
    oval(i % 5 ? grove : hill, x, y, r(8, 58), r(6, 23));
  }
  for (let i = 0; i < 650; i++) {
    const x = r(-120, 1400), y = r(402, 567);
    const c = i % 6 ? grove : hill;
    for (let j = 0; j < 7; j++)
      oval(c, x + r(-17, 17), y + r(-6, 6), r(3, 12), r(1.4, 5.4), r(-1, 0.3));
  }
  gate(p, 664, 443, 0.22, true);
  for (let i = 0; i < 18; i++) {
    const y = 440 + i * 4.92 + i * i * 0.16, w = 87 + i * 26;
    box(ink, 665 - w, y, 2 * w, 17);
    box(hill, 665 - w, y, 2 * w, 3 + i * 0.06);
    box(edge + "60", 665 - w, y, 2 * w, 0.85);
  }
  for (const side of [-1, 1]) {
    for (const i of [0, 1, 2]) lantern(p, 665 + side * (139 + i * 164), 456 + 47 * i, 0.22 + i * 0.17);
  }
}

export function shrine(p) {
  const { box, path, oval, wash, random: r, grove, hill, ink, rim, night } = p;
  box(wash(559, 724, hill, grove, ink), -120, 559, 1520, 188);
  for (let i = 0; i < 9; i++) {
    const y = 560 + i * i * 3.2;
    box(ink, -120, y, 1520, 2);
    box(rim + "64", -120, y + 2, 1520, 1);
    for (let x = -120 + (i % 2) * 83; x < 1400; x += 166)
      path(ink, [x, y, x + (x - 640) * 0.078, y + 6.4 * i + 3.2], 2);
  }
  gate(p, 651, 590, 1.01, false);
  maple(p, -21, 573, 1, 1.13);
  maple(p, 1282, 572, -1, 1.07);
  for (let i = 0; i < 870; i++) {
    const x = r(-120, 1400), y = r(576, 740);
    const c = [ink, grove, hill, night ? "#8c2e49" : "#ce5426", night ? "#cc523e" : "#e78232"][i % 5];
    if (Math.abs(x - 640) / 535 > r(0, 1.8))
      oval(c, x, y, r(2, 8), r(0.6, 2.5), r(-0.9, 0.4));
  }
  for (const x of [158, 1135]) {
    lantern(p, x, 602, 1.04);
    p.glow(x, 586, 160, "#ffa74422", "#ff962400");
  }
}
