import { tau } from "./anime-set-paint.mjs";

function floor(p, y, station) {
  const { box, path, wash, random: r, far, hill, grove, edge, ink, lamp } = p;
  box(wash(y, 748, hill, grove, ink), -120, y, 1520, 195);
  for (let i = -12; i < 13; i++) {
    const x = 640 + 82 * i;
    path(ink + "9e", [x, y, x + i * 74, 743], 1.6);
    path(far + "85", [x + 2, y, x + i * 74 + 3, 743], 1.2);
  }
  for (const k of [18, 42, 80, 143]) {
    box(ink + "dc", -120, y + k, 1520, 1.7);
    box(edge + "71", -120, y + k + 2, 1520, 0.8);
  }
  for (let i = 0; i < 1250; i++) {
    const x = r(-120, 1400), a = r(y, 739);
    box((i % 3 ? ink : edge) + "29", x, a, r(1, 16), r(0.3, 1.4));
  }
  if (!station) return;
  box(p.night ? "#9e7149" : "#d79549", -120, y + 5, 1520, 11);
  for (let x = -120; x < 1400; x += 7) {
    for (let i = 0; i < 2; i++) {
      box(ink + "80", x, y + 9 + i * 4, 3, 1);
      box(lamp, x, y + 8 + i * 4, 3, 1);
    }
    if ((x + 120) % 49 === 0) box(ink, x, y + 5, 1, 11);
  }
}

function rail(p, top, base, left, right, gap) {
  const { box, ink, grove, far, edge } = p;
  for (let x = left; x <= right; x += gap) {
    box(ink, x, top, 9, base - top);
    box(far, x + 7, top, 2, base - top);
    box(ink, x - 3, base - 9, 14, 9);
  }
  for (const y of [top, top + (base - top) * 0.49]) {
    box(ink, left, y, right - left, 7);
    box(grove, left, y, right - left, 4);
    box(edge, left, y, right - left, 1);
  }
}

function clock(p, x, y) {
  const { path, oval, box, ink, lamp, far, glow, hill } = p;
  box(ink, x - 4, y - 121, 8, 104);
  box(ink, x - 9, y - 47, 18, 13);
  oval(ink, x - 4, y, 44);
  oval(hill, x, y, 42);
  oval(far, x, y, 40);
  oval(ink, x, y, 38);
  oval(lamp, x, y, 34);
  for (let i = 0; i < 60; i++) {
    const a = i * tau / 60, r = i % 5 ? 29 : 24;
    const d = (k) => [x + k * Math.sin(a), y + k * Math.cos(a)];
    path(ink, [...d(32), ...d(r)], i % 5 ? 0.8 : 2.4);
  }
  path(ink, [x - 16, y - 13, x, y, x + 24, y - 9], 2.5);
  oval(ink, x, y, 3);
  glow(x, y, 75, "#ffdbc440", "#ffa76400");
}

export function station(p) {
  const { ctx, random: r, box, path, wash, glow, oval, ink, grove, hill, lamp, edge, rim, far } = p;
  rail(p, 503, 562, -120, 1400, 99);
  box(grove, -120, 559, 1520, 35);
  for (let x = -120; x < 1400; x += 24) path(ink, [x, 559, x - 9, 592], 8);
  for (const y of [562, 577]) {
    box(ink, -120, y, 1520, 6);
    box(rim, -120, y, 1520, 1.4);
  }
  floor(p, 590, true);

  for (const x of [1033, 1194]) {
    const f = x === 1033;
    const top = f ? 191 : 12;
    const w = f ? 6 : 14;
    box(ink, x, top, w, 557 - top);
    box(hill, x, top, w * 0.32, 557 - top);
    for (const k of [28, 66]) {
      const y = top + k;
      path(ink, [x - 2 * w, y, x + w / 2, y + 28, x + 3 * w, y], 3);
      box(ink, x - 3 * w, y, w * 7, 6);
      box(hill, x - 3 * w, y, w * 7, 1);
      for (const d of [-2.6, -1.6, 2.5, 3.5]) {
        box(ink, x + d * w, y - 12, 4, 12);
        for (let i = 0; i < 3; i++) box(grove, x + d * w - 2, y - 13 + 3 * i, 8, 2.5);
      }
    }
    for (let k = 0; k < 12; k++) box(ink, x - (k % 2 ? 7 : 0), 480 - 15 * k, w + 8, 3);
  }
  for (const k of [0, 11, 39, 47]) {
    ctx.beginPath();
    ctx.moveTo(-120, 55 + k);
    ctx.quadraticCurveTo(538, 243 + k * 0.9, 1160, 28 + k);
    ctx.quadraticCurveTo(1260, 110 + k, 1400, 109 + k);
    ctx.strokeStyle = ink;
    ctx.lineWidth = k % 2 ? 1.3 : 2;
    ctx.stroke();
  }
  for (const k of [0, 37]) {
    ctx.beginPath();
    ctx.moveTo(-120, 220 + k);
    ctx.quadraticCurveTo(642, 289 + k, 1018, 208 + k);
    ctx.quadraticCurveTo(1190, 260 + k, 1400, 211 + k);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  box(ink, 1152, 228, 17, 364);
  box(grove, 1152, 228, 4, 364);
  box(hill, 1151, 228, 1, 364);
  box(ink, 1145, 513, 31, 81);
  box(grove, 1146, 513, 8, 78);
  path(ink, [1074, 230, 1161, 230, 1161, 271, 1100, 231], 5);
  box(ink, 1079, 227, 9, 27);
  oval(lamp, 1083, 265, 16, 13);
  path(ink, [1052, 266, 1066, 250, 1099, 250, 1115, 266]);
  box(grove, 1051, 263, 65, 3);
  glow(1083, 271, 118, "#fff193de", "#ffa62c50", "#ff663300");

  box(ink, -120, 26, 305, 584);
  for (let x = -114; x < 160; x += 27) {
    box(grove, x, 63, 25, 529);
    box(hill + "8a", x + 24, 65, 1, 525);
  }
  box(ink, -120, 221, 263, 212);
  for (let x = -105; x < 116; x += 38) {
    for (let y = 229; y < 420; y += 65) {
      box(wash(y, y + 72, "#d16539", "#ffd888"), x, y, 33, 60);
      box(lamp, x, y + 59, 33, 1);
      box(grove + "33", x + 7, y, 4, 59);
    }
  }
  box(grove, -120, 431, 271, 11);
  glow(72, 348, 164, "#ffb45736", "#ffa73200");
  box(ink, 152, 67, 50, 551);
  box(grove, 158, 139, 28, 474);
  box(hill, 189, 139, 10, 474);
  box(rim, 200, 180, 2, 430);
  box(ink, 144, 527, 67, 93);
  box(grove, 153, 530, 29, 82);
  box(hill, 192, 530, 16, 82);
  for (const y of [228, 311, 510]) {
    box(ink, 148, y, 59, 16);
    box(hill, 148, y + 1, 59, 2);
    oval(far, 165, y + 9, 2.3);
  }
  path(ink, [188, 209, 284, 85], 21);
  path(hill, [197, 211, 282, 103], 4);
  clock(p, 310, 191);
  path(ink, [-120, -10, 561, -10, 508, 45, -120, 186]);
  path(grove, [-120, -6, 528, -6, 505, 28, -120, 159]);
  for (let i = 0; i < 25; i++) {
    const x = i * 27 - 122;
    path(ink, [x, -5, x - 66, 139 - x * 0.215], i % 4 ? 2 : 10);
  }
  path(hill, [-120, 127, 505, -8], 8);
  path(hill, [-120, 160, 500, 24], 4);
  path(edge, [-120, 177, 508, 37, 546, -8], 2);
  for (let i = 0; i < 90; i++) {
    const x = r(-112, 497);
    box(grove, x, 146 - x * 0.22, r(0.4, 1.7), r(1, 6));
  }
  path(ink + "88", [-112, 607, 211, 615, 396, 733, -112, 733]);
  for (let i = 0; i < 90; i++) {
    const x = r(-117, 198), y = r(189, 566);
    box((i % 2 ? edge : ink) + "27", x, y, r(0.3, 1.9), r(2, 41));
  }
}

function house(p, x, y, w, h) {
  const { path, box, random: r, edge, grove, hill, far, ink, lamp, night } = p;
  const front = night ? hill : r() > 0.6 ? "#f6c591" : "#f5e4c6";
  const roof = night ? grove : r() > 0.4 ? "#b05249" : "#315777";
  const tiles = night ? hill : roof === "#b05249" ? "#ef9770" : "#6d95ab";
  const top = y - h;
  const e = w * 0.06, peak = top - 2.6 * e;
  if (w > 34 && y < 475) {
    const base = Math.min(478, y + 58);
    path(grove, [x, y - 1, x + w, y - 1, x + w - 5, Math.min(base, y + 32), x + w * 0.42, base, x, base]);
    box(hill, x - 2, y, w + 4, 4);
  }
  box(front, x, top, w, h);
  box(far, x, top, w * 0.3, h);
  box(grove + "88", x, top, w, e * 0.76);
  const chimney = x + w * 0.62;
  box(front, chimney, peak - 2 * e, e * 1.4, 4 * e);
  box(grove, chimney - 0.2 * e, peak - 2 * e, e * 1.8, e * 0.56);
  path(grove, [x - e, top, x + 2 * e, peak, x + w - 2 * e, peak, x + w + e, top]);
  path(roof, [x + 4 * e, top, x + 2 * e, peak, x + w - 2 * e, peak, x + w + e, top]);
  for (let k = 0; k < 12; k++) {
    const dx = k * (w - 4 * e) / 12;
    path(tiles, [x + 2 * e + dx, peak, x + 4 * e + dx, top], 0.12 * e);
  }
  path(edge, [x + 2 * e, peak, x + w - 2 * e, peak], 0.19 * e);
  box(ink, x - e, top, w + 2 * e, e * 0.28);
  for (let row = top + e * 1.36; row + e * 2.16 <= y; row += w * 0.23) {
    for (const u of [0.105, 0.38, 0.59, 0.8]) {
      const dx = x + u * w;
      const tile = night && r() > 0.46 ? lamp : hill;
      box(ink, dx, row, 2.19 * e, 1.86 * e);
      box(tile, dx + e * 0.3, row + e * 0.3, 1.73 * e, 1.42 * e);
      box(grove, dx + e * 1.12, row, e * 0.18, 1.86 * e);
      box(edge, dx - e * 0.1, row + e * 1.9, e * 2.6, e * 0.26);
    }
  }
}

export function port(p) {
  const { ctx, random: r, oval, box, path, glow, wash, edge, far, hill, grove, ink, lamp, night } = p;
  const red = night ? "#95364d" : "#e95243";
  const tower = night ? far : "#fff2de";
  path(grove, [853, 464, 895, 454, 939, 451, 980, 439, 1033, 441, 1087, 439, 1318, 451, 1400, 489, 1110, 478, 987, 462]);
  for (let i = 0; i < 170; i++) {
    const x = r(915, 1400);
    oval(r() < 0.5 ? hill : grove, x, 463 + 0.05 * (x - 1020) + r(0, 6), r(1, 46), r(0.5, 2));
  }
  ctx.save();
  ctx.translate(1012, 445);
  path(tower, [-19, 0, -11, -96, 11, -96, 19, 0]);
  path(red, [-16, -28, -14, -52, 14, -52, 16, -28]);
  path(red, [-13, -72, -11, -92, 11, -92, 13, -72]);
  path(grove + "ac", [4, 0, 3, -96, 11, -96, 19, 0]);
  box(ink, -17, -99, 34, 5);
  box(grove, -8, -113, 16, 14);
  box(lamp, -6, -111, 9, 9);
  path(ink, [-12, -113, 0, -121, 12, -113]);
  box(ink, -1, -126, 2, 10);
  box(ink, -6, -17, 6, 17);
  box(ink, -5, -66, 4, 10);
  for (let x = -16; x <= 16; x += 4) box(ink, x, -105, 1, 7);
  box(ink, -17, -106, 34, 1);
  glow(0, -105, 42, "#fff284a6", "#ffc85300");
  ctx.restore();
  for (let i = 0; i < 14; i++) house(p, 1070 + i * 27, 452, r(17, 35), r(13, 45));
  path(wash(282, 514, hill, grove, ink), [-120, 403, 112, 353, 277, 341, 367, 325,
    429, 334, 441, 361, 491, 382, 504, 441, 528, 467, 494, 492, 372, 507, 372, 521, -120, 583]);
  for (let i = 0; i < 490; i++) {
    const x = r(348, 498), y = 348 + (x - 370) * 0.86 + r(1, 48);
    oval(grove, x, y, r(6, 14), r(8, 23));
    oval(hill, x - 3, y - 9, r(2, 12), r(1, 4), r(-0.3, 0.8));
  }
  for (let row = 0; row < 4; row++) {
    for (let x = -122; x < 397 - row * 50; ) {
      const w = r(35, 79) + row * 14;
      const y = 403 + row * 49 - x * 0.18;
      house(p, x, y, w, r(0.56, 1.23) * w);
      x += w + r(-3, 11);
    }
  }
  for (let i = 0; i < 19; i++) house(p, 246 + i * 14, 504 - i * 1.9, r(16, 35), r(17, 48));
  path(wash(485, 559, hill, ink), [-120, 531, 524, 471, 485, 495, -120, 587]);
  path(edge, [-120, 531, 524, 471], 3);
  for (let i = 0; i < 114; i++) {
    const x = r(-120, 475);
    box(i % 2 ? grove : far, x, 574 - x * 0.153 + r(0, 12), r(5, 33), r(0.5, 2));
  }
}

export function harbor(p) {
  const { random: r, box, path, oval, edge, hill, grove, ink, lamp, night } = p;
  for (const [x, y, h] of [[1169, 567, 320], [1245, 567, 287], [1348, 570, 355]]) {
    box(ink, x, y - h, 4, h);
    box(edge, x, y - h, 1, h);
    path(ink, [x - 100, y, x, y - h + 27, x + 71, y], 1.4);
    box(ink, x - 27, y - 0.6 * h, 54, 4);
    path(night ? "#ab395c" : "#fc6958", [x + 4, y - h + 7, x + 42, y - h + 22, x + 4, y - h + 30]);
    path(grove, [x - 107, y - 39, x + 88, y - 32, x + 68, y, x - 79, y]);
    path(edge, [x - 107, y - 39, x + 88, y - 32], 3);
  }
  floor(p, 566, false);
  rail(p, 475, 566, -120, 1400, 145);
  for (let x = -120; x < 1400; x += 11) box(ink, x, 478, 2, 88);
  for (const x of [175, 1110]) {
    box(ink, x - 6, 473, 12, 102);
    box(hill, x, 473, 2, 101);
    oval(ink, x, 474, 15, 7);
    oval(lamp, x, 470, 13, 6);
    if (night) p.glow(x, 470, 54, "#ffa65294", "#ffab3400");
  }
  for (let i = 0; i < 140; i++) {
    const x = r() < 0.5 ? r(-120, 198) : r(1119, 1400);
    const y = r(693, 772), dy = r(23, 128);
    path(grove, [x - 16, y, x - 9, y - dy * 0.61, x, y - dy, x, y]);
    path(hill, [x - 14, y, x - 6, y - dy * 0.65, x + 17, y - dy * 0.75, x - 7, y - 8]);
    if (r() < 0.36) {
      path(ink, [x, y, x - 1, y - dy], 2);
      for (let j = 0; j < 6; j++) oval(i % 4 ? edge : "#f0856c", x + 6 * Math.sin(j), y - dy + 6 * Math.cos(j), 3.5, 4.8, -j);
      oval("#f4ac43", x, y - dy, 3.8);
    }
  }
}
