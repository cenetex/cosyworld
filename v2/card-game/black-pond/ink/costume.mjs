import { ink, cubic } from "./brush.mjs";

const outline = "#1a1826", inkBlue = "#232032", hide = "#693b32";
const edge = "#ffcd80", moon = "#a4b7ef";
const tint = (base, target, t) => {
  const a = parseInt(base.slice(1), 16), b = parseInt(target.slice(1), 16);
  const ch = i => Math.round((a >> i & 255) * (1 - t) + (b >> i & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};
function dyes(r) {
  const swatch = name => "#" + r[name];
  const skin = swatch("skin"), wool = swatch("cloth"), shirt = swatch("shirt");
  const lining = swatch("lining"), pants = swatch("trousers");
  const trim = "#" + (r.trim || "e8b765");
  return { skin, wool, shirt, lining, pants, trim,
    tan: tint(skin, "#642c38", 0.46), shine: tint(skin, edge, 0.64),
    light: tint(wool, edge, 0.29), shade: tint(wool, inkBlue, 0.47),
    dark: tint(wool, inkBlue, 0.77), fold: tint(shirt, inkBlue, 0.37),
    trouserFold: tint(pants, inkBlue, 0.51) };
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
    ink(ctx, `M-2 0L0 ${radius - 5}`, null, i % 2 ? "#a9999f" : "#695969", 1.35);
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
  p("M276 258L303 253L338 365L421 373L420 392L302 392Z", c.lining, outline, 2.6);
  p("M288 268L300 265L327 365L315 364Z", c.light);
  p("M323 325L364 317L420 347L432 366L446 448L421 467L399 419L387 382L328 380Q300 366 323 325Z", c.pants, outline, 1.6);
  p("M318 341L346 366L410 368L394 375L423 389L407 390L439 450L420 462L390 384L318 375Z", c.trouserFold);
  p("M412 449L444 442L447 467L465 478Q476 483 473 495L433 493Z", hide, outline, 1.8);
  p("M420 461L446 455M449 473L439 479M442 472L450 470", null, c.trim, 2);
  p("M429 495L477 495", null, inkBlue, 6);
  p("M416 493L397 390M340 449L422 489", null, "#6a6379", 6);
  wheel(ctx, 424, 507, 17, c.trim);
}

