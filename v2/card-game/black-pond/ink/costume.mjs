import { ink, cubic } from "./brush.mjs";

const outline = "#1a1826",
  inkBlue = "#232032",
  hide = "#693b32";
const edge = "#ffcd80",
  moon = "#a4b7ef";
const tint = (base, target, t) => {
  const a = parseInt(base.slice(1), 16),
    b = parseInt(target.slice(1), 16);
  const ch = (i) =>
    Math.round(((a >> i) & 255) * (1 - t) + ((b >> i) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};
function dyes(r) {
  const swatch = (name) => "#" + r[name];
  const skin = swatch("skin"),
    wool = swatch("cloth"),
    shirt = swatch("shirt");
  const lining = swatch("lining"),
    pants = swatch("trousers");
  const trim = "#" + (r.trim || "e8b765");
  return {
    skin,
    wool,
    shirt,
    lining,
    pants,
    trim,
    tan: tint(skin, "#642c38", 0.46),
    shine: tint(skin, edge, 0.64),
    light: tint(wool, edge, 0.29),
    shade: tint(wool, inkBlue, 0.47),
    dark: tint(wool, inkBlue, 0.77),
    fold: tint(shirt, inkBlue, 0.37),
    trouserFold: tint(pants, inkBlue, 0.51),
  };
}

function wheel(ctx, x, y, radius, trim) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.93, 1);
  function ring(r, paint, color, w) {
    const circle = new Path2D();
    circle.arc(0, 0, r, 0, 2 * Math.PI);
    ink(ctx, circle, paint, color, w);
  }
  ring(radius, null, outline, 10);
  ring(radius - 4, null, "#867681", 2.4);
  ring(radius + 3, null, "#514856", 1);
  for (let i = 0; i < (radius > 30 ? 18 : 8); i++) {
    ctx.rotate(Math.PI / (radius > 30 ? 9 : 4));
    ink(
      ctx,
      `M-2 0L0 ${radius - 5}`,
      null,
      i % 2 ? "#a9999f" : "#695969",
      1.35,
    );
  }
  if (radius > 30) {
    ring(radius - 11, null, inkBlue, 5);
    ring(radius - 11, null, trim, 2);
    ring(13, hide, outline, 2);
    cubic(ctx, moon, [-81, 0, 0], [-82, -45, 3], [-46, -82, 3], [0, -81, 0]);
  }
  ring(6, trim, inkBlue, 1.3);
  ctx.restore();
}

function seat(ctx, p, c) {
  wheel(ctx, 304, 441, 78, c.trim);
  wheel(ctx, 398, 493, 17, c.trim);
  p("M263 249L281 249L316 391H412L441 497H466", null, inkBlue, 11);
  p("M263 247L284 247L319 388H416L444 494H464", null, c.trim, 2.1);
  p(
    "M276 258L303 253L338 365L421 373L420 392L302 392Z",
    c.lining,
    outline,
    2.6,
  );
  p("M288 268L300 265L327 365L315 364Z", c.light);
  p(
    "M323 325L364 317L420 347L432 366L446 448L421 467L399 419L387 382L328 380Q300 366 323 325Z",
    c.pants,
    outline,
    1.6,
  );
  p(
    "M318 341L346 366L410 368L394 375L423 389L407 390L439 450L420 462L390 384L318 375Z",
    c.trouserFold,
  );
  p(
    "M412 449L444 442L447 467L465 478Q476 483 473 495L433 493Z",
    hide,
    outline,
    1.8,
  );
  p("M420 461L446 455M449 473L439 479M442 472L450 470", null, c.trim, 2);
  p("M429 495L477 495", null, inkBlue, 6);
  p("M416 493L397 390M340 449L422 489", null, "#6a6379", 6);
  wheel(ctx, 424, 507, 17, c.trim);
}

function legs(ctx, p, r, c, dip) {
  const hoof = r.details.includes("satyr"),
    bare = r.greek || r.cut === "short";
  for (const far of [true, false]) {
    const x = far ? 348 : 391,
      y = far ? 521 : 531;
    const dx = far ? 29 : 10,
      hip = dx - 45 * dip,
      h = -244 + dip * 75;
    const knee = (far ? 8 : 16) + dip * 35,
      k = -125 + 13 * dip;
    ctx.save();
    ctx.translate(x, y);
    const skin = far ? c.tan : c.skin;
    const thigh = r.greek ? skin : far ? c.trouserFold : c.pants;
    const shadow = r.greek ? "#48223155" : "#1b162c69";
    p(
      `M${hip - 11} ${h - 15}Q${hip - 27} ${h + 32} ${knee - 16} ${k}L${knee - 15} ${k + 20}Q-19 -82 -10 -40L-10 -12L8 -9L11 -43L${knee + 15} ${k + 11}L${knee + 18} ${k - 5}Q${hip + 55} ${h + 13} ${hip + 24} ${h}Z`,
      bare ? skin : thigh,
      outline,
      1.4,
    );
    p(
      `M${knee - 16} ${k}L${knee + 8} ${k - 14}L${knee - 7} ${k + 1}L${knee + 8} ${k + 13}L${knee} ${k + 13}L-3 -65L-9 -32L-12 -65L${knee - 15} ${k + 20}Z`,
      shadow,
    );
    if (!r.greek) {
      const end = r.cut === "short" ? k + 8 : -63;
      const cuff = r.cut === "short" ? knee : 4;
      p(
        `M${hip - 12} ${h - 13}Q${hip - 35} ${h + 33} ${knee - 21} ${k - 3}L${cuff - 20} ${end}L${cuff + 16} ${end + 4}L${knee + 20} ${k - 8}Q${hip + 54} ${h + 22} ${hip + 29} ${h - 15}Z`,
        thigh,
        outline,
        1.35,
      );
      p(
        `M${hip - 8} ${h}L${knee - 14} ${k - 29}L${knee + 10} ${k - 41}L${knee - 19} ${k}L${hip - 28} ${h + 14}ZM${cuff - 18} ${end}L${knee + 7} ${k - 22}L${knee - 9} ${k}L${cuff + 7} ${end}Z`,
        shadow,
      );
      p(`M${cuff - 21} ${end - 3}L${cuff + 17} ${end + 1}`, null, c.lining, 8);
    }
    if (hoof) {
      p(
        `M${knee - 17} ${k}L${knee + 16} ${k}L19 -65L21 -49L14 -56L7 -34L3 -40L-9 -20L-7 -40L-23 -44Z`,
        "#925333",
        outline,
      );
      p("M-15 -26L9 -29L24 -1H6L0 -16L3 -1H-19Z", hide, outline, 2);
    } else if (r.greek) {
      p("M-10 -25L8 -25Q8 -15 32 -11L41 -8L43 -3L-12 -2Z", skin, outline, 1.25);
      p(
        "M-12 -31L11 -29M-12 -15L9 -26M-8 -28L16 -4L27 -12L26 -3M-13 -2H43",
        null,
        hide,
        4.3,
      );
      p("M-13 -2H43M25 -12L31 -9", null, outline, 1.6);
      p("M-11 -33L11 -31M26 -7L28 -10", null, c.trim, 1.5);
    } else {
      p(
        "M-17 -71L20 -68L14 -39L16 -32L10 -24L21 -15Q46 -11 41 -1L-15 0L-17 -12L-13 -21L-18 -28L-14 -34Z",
        far ? inkBlue : "#50373b",
        outline,
        1.5,
      );
      p(
        "M-13 -57L8 -56L-8 -42L6 -45L-13 -24L-8 -19L-15 -13L-16 -30L-10 -34Z",
        inkBlue,
      );
      p("M-17 -66L21 -63M-16 -3L42 -3", null, outline, 6);
      p(
        "M2 -68L13 -67L12 -60L1 -61ZM7 -24L16 -28M10 -19L19 -23M16 -15L24 -18",
        null,
        c.trim,
        1.65,
      );
      p("M14 -32L12 -24L23 -15L39 -11", null, edge, 1.3);
    }
    if (!far && !hoof) {
      p("M-8 -8L6 -5L2 -12L22 -7L14 -13L36 -9L41 -5L-8 -3Z", "#fbab5844");
      p(
        `M${knee + 15} ${k + 3}L${knee + 12} ${k + 15}L${knee + 10} ${k + 11}L${knee + 4} ${k + 19}Z`,
        "#ffbd6d80",
      );
    }
    ctx.restore();
  }
}

function skirt(ctx, p, r, c, dip, wind) {
  const { cut, greek, build } = r;
  const long = cut === "peplos",
    apron = cut === "apron";
  const train = cut === "tails" || cut === "uniform";
  const length = long ? 226 : apron ? 180 : train ? 134 : greek ? 105 : 49;
  const base = ["himation", "chlamys"].includes(cut) ? c.shirt : c.wool;
  const fold = tint(base, inkBlue, 0.4),
    shine = tint(base, edge, 0.27);
  ctx.save();
  ctx.translate(390 - 44 * dip, 257 + 70 * dip);
  ctx.transform(build, 0.22 * dip, 0.26 * dip, 1 - 0.34 * dip, 0, 0);
  if (train || cut === "himation" || cut === "chlamys") {
    ctx.save();
    ctx.rotate(wind * 0.041 - dip * 0.08);
    ctx.scale(cut === "himation" ? 0.79 : 1, cut === "chlamys" ? 0.63 : 1);
    p(
      "M-26 -24Q-59 23 -113 49Q-171 72 -178 130Q-158 112 -144 144L-157 170Q-115 152 -94 184Q-61 172 -22 194L15 66L23 -25Z",
      c.wool,
      outline,
      1.8,
    );
    p(
      "M-178 130Q-105 103 -55 38Q-110 130 -154 166L-114 145L-62 99L-97 157L-106 155L-95 183L-19 172L3 40L-21 12Q-72 83 -105 88Z",
      c.shade,
    );
    p("M-144 145Q-115 146 -46 76L-93 181L-113 161L-94 142L-155 169Z", c.dark);
    p(
      "M-176 123Q-157 106 -148 119M-116 156Q-101 159 -93 178Q-58 168 -28 185",
      null,
      c.trim,
      3,
    );
    cubic(ctx, moon, [-172, 113, 0], [-147, 46, 3], [-85, 67, 2], [-40, 1, 0]);
    ctx.restore();
  }
  if (cut !== "overalls") {
    ctx.scale(1, length / 180);
    ctx.transform(
      1,
      0,
      length < 55 ? 0 : (110 / length - 0.35) * dip * 0.25,
      1,
      0,
      0,
    );
    const trail = wind * 4 + (long || apron ? -14 : 0);
    const left = -73 + trail + (length < 55 ? 27 : 0);
    p(
      `M-30 -2Q-47 25 ${left} 174Q-50 186 -30 178Q-4 189 14 181L51 178Q48 42 26 -2Z`,
      base,
      outline,
      1.4,
    );
    p(
      `M-30 -1L${left} 174L-47 176L-19 35L-28 116L-8 4L-10 87L-34 178L-7 184L3 80L9 171L19 66L18 177L30 155L35 68L24 -1Z`,
      fold,
    );
    p(
      "M-1 178L2 62L12 16L5 85L12 157L5 135ZM26 162L34 22L39 109L35 92Z",
      shine,
    );
    p(
      `M${left + 3} 164Q-55 176 -31 167Q-15 176 12 170L50 167`,
      null,
      c.trim,
      4,
    );
    p("M50 167Q45 57 26 0", null, edge, 1.4);
    cubic(
      ctx,
      moon,
      [-31, 2, 0],
      [-42, 45, 2],
      [left + 4, 136, 2],
      [left, 174, 0],
    );
    p("M36 160L32 122L40 140L43 90L50 157Z", "#ffcf733d");
    if (apron) {
      p("M-28 84L31 81L28 133Q2 150 -26 134Z", c.shirt, c.shade);
      p(
        "M-21 88L27 86M-2 131Q-5 107 15 101L12 115L-3 121L-17 107L-14 120Z",
        null,
        c.lining,
        2,
      );
    }
    if (greek) {
      for (let i = -3; i < 3; i++) {
        ctx.save();
        ctx.translate(i * 15, 155 - Math.abs(i) * 0.8);
        p("M-7 5V-5H3V1H-2M7 -5V5H-2", null, c.trim, 1.5);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

function wings(ctx, p, c, wind) {
  ctx.save();
  ctx.translate(369, 203);
  ctx.rotate(wind * 0.035);
  for (let i = 0; i < 10; i++) {
    ctx.save();
    ctx.rotate(0.83 - i * 0.132);
    ctx.scale(1.12 - i * 0.047, 1);
    p(
      "M0 0Q-90 -56 -181 -17Q-136 0 -89 2L-96 7Q-63 18 0 0Z",
      i % 2 ? c.shirt : c.light,
      c.dark,
      1.6,
    );
    p("M-176 -17Q-125 -25 -23 -5L-107 -10L-90 -13Z", c.fold);
    ctx.restore();
  }
  p(
    "M4 0Q-35 -95 -113 -136Q-130 -105 -82 -79L-102 -82Q-87 -41 -43 -38L-68 -37Q-36 2 4 0Z",
    c.wool,
    c.dark,
    2,
  );
  p("M4 0Q-35 -95 -113 -136", null, moon, 2);
  ctx.restore();
}

function backArm(ctx, p, r, c, dip) {
  const { cut, greek } = r;
  ctx.save();
  ctx.translate(368, 193);
  ctx.rotate(-0.91 * dip + 0.045);
  ctx.translate(-368, -193);
  p(
    "M378 179L362 193L356 238L350 242L356 256L351 299L354 315L370 315L375 257L381 219Z",
    greek ? c.tan : c.dark,
    outline,
    1.35,
  );
  if (cut !== "seated") {
    p(
      "M353 312L348 331L351 343L356 346L363 340L363 332L367 329L365 312Z",
      c.tan,
      outline,
    );
    p("M352 338L356 331L359 339L363 332", null, outline, 0.8);
    p("M351 315L365 314", null, c.trim, 5);
  }
  ctx.restore();
}

function body(ctx, p, r, c, wind) {
  const { cut, details, greek } = r;
  const bib = ["seated", "overalls", "apron"].includes(cut);
  const wrap = ["chlamys", "himation"].includes(cut);
  const under = bib || wrap;
  p(
    "M395 132L394 162L377 175L400 207L435 179L418 157L418 138Z",
    c.skin,
    outline,
  );
  p("M396 150L414 162L417 140L394 136ZM396 152L405 177L390 165Z", c.tan);
  p(
    "M394 162Q362 173 363 204L369 233L355 259L402 268L426 261L424 240Q449 184 419 160L412 181Z",
    under ? c.shirt : c.wool,
    outline,
    1.65,
  );
  p(
    "M370 239L380 218L375 192L384 220L411 185L402 213L425 202L398 236L410 227L398 258L359 256L374 247L393 235Z",
    under ? c.fold : c.shade,
  );
  cubic(ctx, moon, [367, 229, 0], [360, 205, 3], [359, 175, 2], [395, 161, 0]);
  if (details.includes("wings") || details.includes("feathers"))
    wings(ctx, p, c, wind);
  if (greek) {
    if (wrap) {
      p(
        "M349 251Q396 228 407 180L421 165Q378 164 357 197Q363 163 393 162Q418 150 433 180Q431 219 380 256L347 270Z",
        c.wool,
        outline,
        1.2,
      );
      p(
        "M362 252Q407 220 427 178Q417 218 392 229L403 226L379 252L353 261Z",
        c.shade,
      );
      p("M354 251Q399 224 414 177M391 161L424 169", null, c.trim, 2);
      if (cut === "chlamys") {
        p(
          "M409 174Q350 177 347 224Q323 259 310 317Q366 299 383 272Q373 242 409 174Z",
          c.wool,
          outline,
          1.7,
        );
        p("M398 184Q351 215 345 271L365 238L335 307L377 277L370 268Z", c.shade);
        p("M314 307Q346 298 376 270", null, c.trim, 3);
      }
    } else if (cut === "peplos") {
      p(
        "M370 184L385 165Q401 189 423 165L434 190L429 238Q408 253 359 239Z",
        c.wool,
        outline,
        1.45,
      );
      p(
        "M388 171L369 228L399 184L384 240L407 214L399 234L418 181L408 191Z",
        c.shade,
      );
      p("M360 234Q401 248 427 234", null, c.trim, 2.6);
    } else {
      p("M370 175Q399 206 428 175M367 181Q399 219 428 183", null, c.trim, 2.5);
    }
  } else if (bib) {
    p(
      "M367 178L375 174L394 209L420 205L420 168L429 173L422 243L427 264L357 263L369 228L382 210Z",
      c.wool,
      outline,
      1.2,
    );
    p("M384 215L408 218L405 236L389 237ZM365 241L380 222L375 243Z", c.shade);
    p("M386 209L387 212M419 208L420 210", null, c.trim, 5);
  } else {
    p("M387 162L413 173L423 160L412 217Z", c.shirt, outline);
    p(
      "M364 192L388 162L388 178L383 184L412 219L387 204L380 193L363 208Z",
      c.lining,
      outline,
      1.4,
    );
    p("M392 165L380 181L410 215M429 166L411 207", null, c.trim, 1.8);
    if (details.includes("hood")) {
      p(
        "M427 168Q399 134 363 158L344 207L364 200L370 214L412 185Z",
        c.wool,
        outline,
        1.8,
      );
      p("M349 201L382 164L369 194L403 177L370 209L366 196Z", c.shade);
      p("M362 160Q391 146 414 162", null, moon, 1.7);
    }
  }
  if (details.includes("chain") || details.includes("braid")) {
    for (let i = 0; i < 3; i++)
      p(
        `M374 ${186 + i * 6}Q384 ${234 + i * 6} 418 ${194 + i * 8}`,
        null,
        c.trim,
        1.6,
      );
  }
  p(
    "M362 249L425 252L426 263L358 260Z",
    greek || details.includes("sash") ? c.lining : hide,
    outline,
    1.1,
  );
  p(
    "M361 250L424 253M397 251L408 252L407 262L396 261ZM402 257H410",
    null,
    c.trim,
    1.8,
  );
  if (details.includes("pouch")) {
    p("M363 254L393 265L383 297L349 289Z", hide, outline, 1.6);
    p("M361 256L394 265L376 279L357 267Z", "#945137", outline);
    p("M375 273L376 275", null, c.trim, 4);
  }
  if (details.includes("ribbing"))
    for (let i = 0; i < 5; i++)
      p(`M${381 + 6 * i} 269l-4 23`, null, c.shade, 2);
}

function sleeve(ctx, p, r, c, ax, ay, x, y, glow) {
  const dx = x - ax,
    dy = y - ay;
  const length = Math.max(1, Math.hypot(dx, dy));
  const bend = Math.sqrt(Math.max(49, 74 * 74 - (length * length) / 4));
  const ex = ax + dx * 0.47 - (bend * dy) / length;
  const ey = ay + dy * 0.47 + (bend * dx) / length;
  const pale = ["apron", "seated", "overalls", "vest"].includes(r.cut);
  const upper = pale ? c.shirt : c.wool,
    fold = pale ? c.fold : c.shade;
  function section(a, b, u, v) {
    ctx.save();
    ctx.translate(a, b);
    ctx.rotate(Math.atan2(v - b, u - a) - Math.PI / 2);
    ctx.scale(0.25 + 0.75 * r.build, Math.hypot(u - a, v - b) / 70);
  }
  section(ax, ay, ex, ey);
  p(
    "M-17 -3Q0 -26 15 -4L11 46L9 73L3 82L-9 79L-13 47Z",
    r.greek ? c.skin : upper,
    outline,
    1.35,
  );
  p("M-17 0L-6 4L-10 24L9 8L-5 46L-1 62L-7 76L-13 54Z", r.greek ? c.tan : fold);
  if (r.greek) {
    p("M-20 14Q-20 -27 11 -14Q21 -9 18 16Q-4 9 -20 19Z", c.wool, outline, 1.4);
    p("M-20 15Q-1 7 18 13", null, c.trim, 3);
  } else {
    p("M-13 40L0 34L-9 51L8 38L-5 62L-14 67Z", fold);
  }
  cubic(ctx, edge, [-11, -9, 0], [12, -26, 2], [17, -9, 2], [12, 35, 0]);
  ctx.restore();
  section(ex, ey, x, y);
  p(
    "M-9 -5Q-14 13 -8 35L-6 55L-9 68L6 69L10 56L7 50Q13 18 10 0",
    c.skin,
    outline,
    1.15,
  );
  p("M-10 0L-8 51L-2 47L-2 26L5 10Z", c.tan);
  p("M7 2Q13 20 7 48L1 49L6 28Z", c.shine);
  if (!r.greek) {
    p(
      "M-11 -10L1 -18L10 -11L15 6L11 10L17 17L13 27L18 34L-12 42L-17 33L-14 20L-19 14Z",
      upper,
      outline,
      1.4,
    );
    p("M-15 14L8 -6L-4 12L12 9L-10 21L6 22L-14 35Z", fold);
    p("M-13 35Q4 25 16 30L16 43L-12 47Z", c.shirt, outline, 1.2);
    p("M-9 45L-10 38L4 34L-2 41L9 41Z", c.fold);
    p("M-10 45L16 41", null, c.trim, 1.4);
  } else {
    p("M-9 40L9 39L9 48L-8 49Z", c.trim, outline, 1.2);
    p("M-7 42L8 41", null, edge, 1.7);
  }
  p("M5 56L11 65L7 74L-6 74L-11 65L-6 56", c.skin, outline);
  p(
    "M9 17L8 46L4 53L10 67L3 63L-1 56L-1 26Z",
    `rgba(255,196,91,${glow * 0.35})`,
  );
  ctx.restore();
}

export function costume(ctx, r, s, drawLamp, drawHead) {
  const p = (d, a, b, w) => ink(ctx, d, a, b, w);
  const c = dyes(r);
  const { time, glow, lower, release } = s;
  const dip = lower * (1 - release),
    seated = r.cut === "seated";
  const breath = (1 - dip) * 1.35 * Math.sin(2 * time);
  const wind = Math.sin(2.7 * time) + 0.44 * Math.sin(3.5 * time);
  const x = 455 + 30 * lower + Math.sin(time * 1.9) * 2 * (1 - lower);
  const y = 330 + 117 * lower + breath * (1 - lower);
  const u = x - (seated ? 76 : 70) * release;
  const v =
    y - (seated ? 92 : 107) * release - Math.sin(Math.PI * release) * 17;
  const lean = (seated ? 0.69 : 0.86) * dip + (r.age === "old" ? 0.085 : 0);
  const hipX = seated ? 342 + 6 * dip : 390 - 46 * dip;
  const hipY = (seated ? 357 + 15 * dip : 280 + 76 * dip) + breath;
  const point = (a, b) => [
    hipX + a * r.build * Math.cos(lean) - b * Math.sin(lean),
    hipY + a * r.build * Math.sin(lean) + b * Math.cos(lean),
  ];
  const [hx, hy] = point(14, -161);
  const [ax, ay] = point(31, -91);
  function local() {
    ctx.save();
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.translate(hipX, hipY);
    ctx.rotate(lean);
    ctx.scale(r.build, 1);
    ctx.translate(-390, -280);
  }
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  local();
  backArm(ctx, p, r, c, dip);
  ctx.restore();
  if (seated) seat(ctx, p, c);
  else {
    legs(ctx, p, r, c, dip);
    skirt(ctx, p, r, c, dip, wind);
  }
  const headSize = 0.235 * (0.7 + 0.3 * r.build),
    angle = lean + 0.23 * dip - 0.016 * Math.sin(time * 2);
  drawHead(hx, hy, headSize, angle, true);
  local();
  body(ctx, p, r, c, wind);
  ctx.restore();
  ctx.restore();
  drawHead(hx, hy, headSize, angle, false);
  local();
  if (r.details.includes("scarf") || r.details.includes("bow")) {
    p(
      "M362 170Q393 139 430 163L419 182Q409 166 367 183Z",
      c.lining,
      outline,
      1.35,
    );
    p(
      "M386 167L353 146L359 166L348 184L384 173L410 192L409 177L417 154Z",
      c.wool,
      outline,
      1.4,
    );
    p("M376 162L394 164L392 177L374 174Z", c.trim, outline);
  }
  if (r.details.includes("rosette")) {
    ctx.translate(384, 176);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      p("M0 0Q-10 -17 1 -15Q8 -12 0 0Z", c.light, c.lining);
    }
    p("M-1 -1L1 1", null, c.trim, 7);
  }
  ctx.restore();
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  if (seated) wheel(ctx, 327, 449, 77, c.trim);
  sleeve(ctx, p, r, c, ax, ay, u, v, glow);
  ctx.restore();
  drawLamp(x, y);
  ctx.save();
  ctx.translate(u, v);
  ctx.rotate(release * 0.44);
  p(
    "M-9 -7L-9 0Q-10 8 -5 4Q-3 7 0 4Q4 6 6 3Q11 3 11 -4L7 -10L2 -14",
    c.skin,
    outline,
    0.95,
  );
  p("M-5 4L-4 -2L-5 -6M0 4L0 -3L-2 -8M6 3L5 -5L2 -9", null, c.tan, 1.35);
  p("M9 -1L10 -5L7 -10L4 -10Z", c.shine);
  ctx.restore();
  return [hx, hy];
}
