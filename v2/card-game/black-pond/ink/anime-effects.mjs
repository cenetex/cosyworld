import { random } from "./anime-story.mjs";

const tau = Math.PI * 2;
const loop = (v) => v - Math.floor(v);
function polygon(ctx, fill, points, stroke) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function bird(ctx, time) {
  const wing = Math.sin(time * 8.6 + 0.3);
  const dark = "#5f3951";
  ctx.lineWidth = 0.94;
  ctx.lineJoin = "round";
  const shoulder = [-2, -1];
  const nearTip = [-27 + 8 * wing, -22 - 22 * wing];
  const farTip = [6 - 7 * wing, -26 - 16 * wing];
  polygon(ctx, "#f6ad81", [shoulder, [-10, -4], farTip, [6, 1]], dark);
  polygon(
    ctx,
    "#ffdfb0",
    [
      [0, -1],
      [-43, -8],
      [-9, 8],
      [11, 1],
    ],
    dark,
  );
  polygon(ctx, "#ff896c", [[-43, -8], [-9, 8], shoulder]);
  polygon(
    ctx,
    "#fff2c2",
    [
      [-10, 8],
      [12, -14],
      [23, -11],
      [16, -9],
      [12, -7],
      [5, 5],
    ],
    dark,
  );
  polygon(ctx, "#ee9161", [
    [12, -14],
    [23, -11],
    [14, -10],
  ]);
  polygon(ctx, "#fff6db", [[7, 1], nearTip, [-15, 0], [-9, 8]], dark);
  polygon(ctx, "#eea28c", [nearTip, [-9, 8], [-15, 0]]);
  polygon(ctx, "#e97959", [
    [5, 1],
    [1, 6],
    [-9, 8],
  ]);
  polygon(ctx, "#d9574b", [
    [12, -11],
    [14, -10],
    [12, -9],
  ]);
}

function petal(ctx, phase) {
  ctx.rotate(phase);
  ctx.scale(0.32 + 0.68 * Math.abs(Math.sin(phase * 0.63)), 1);
  ctx.fillStyle = Math.cos(phase) > 0.2 ? "#fff0dc" : "#ffb5ba";
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-7, 1, -5, -9, -1, -6);
  ctx.lineTo(0, -4.5);
  ctx.bezierCurveTo(3, -11, 8, -1, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#a9446777";
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

function light(ctx, x, y, r, tint) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, tint + "f0");
  glow.addColorStop(0.17, tint + "72");
  glow.addColorStop(1, tint + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export function atmosphere(ctx, s, w, h, foreground) {
  const rng = random(s.seed),
    t = s.time;
  const petals = s.motif === "petals",
    fire = s.motif === "firefly";
  ctx.save();
  ctx.scale(w / 1280, h / 720);
  for (let i = 0; i < (petals ? 56 : 35); i++) {
    const a = rng(),
      b = rng(),
      c = rng(),
      d = rng(),
      p = t * (1.1 + c) + tau * d;
    const near = i % 4 === 0;
    if (near !== foreground) continue;
    const k = near ? 1.24 : 0.58;
    const x =
      1450 *
        loop(
          a +
            t * k * (petals ? 0.078 : 0.033) +
            0.03 * Math.sin(p * 0.61) -
            0.08 * s.pan * k,
        ) -
      85;
    const y = petals
      ? 820 * loop(b + t * (0.038 + 0.048 * c) * k) - 50 + 13 * Math.sin(p)
      : 740 * b - 28 + 42 * Math.sin(p * 0.42) + 17 * Math.cos(p * 0.75);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = near ? 0.79 : 0.61;
    if (petals) {
      ctx.scale(k * (0.6 + c), k * (0.6 + c));
      petal(ctx, p);
    } else {
      const r = (1.2 + 0.6 * Math.cos(p)) * (0.65 + c) * k;
      if (fire) light(ctx, 0, 0, r * 9, "#ffc747");
      ctx.fillStyle = fire ? "#fff890" : "#ffebac";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  }
  if (foreground && !petals) {
    const vista = s.cut.shot === "vista",
      wide = s.cut.shot === "wide";
    const side = s.actors.length === 1 ? s.focus : 1;
    const curve = (at) => {
      const x =
        wide || vista
          ? 640 + 440 * Math.sin(at * 0.64 - 1)
          : 640 +
            side * (s.actors.length === 2 ? 95 : 352) +
            93 * Math.sin(at * 1.26);
      const y =
        (vista ? 305 : wide ? 240 : 388) +
        62 * Math.sin(at * 1.69) +
        28 * Math.cos(at * 3.03);
      return [x, y];
    };
    const [x, y] = curve(t);
    if (fire || vista) {
      for (let i = 26; i > 0; i--) {
        const [a, b] = curve(t - i * 0.026);
        ctx.globalAlpha = 0.5 * (1 - i / 26);
        light(ctx, a, b, 4.3 + 0.14 * (26 - i), "#ffce74");
      }
      ctx.globalAlpha = 1;
    }
    ctx.translate(x, y);
    if (fire) {
      light(ctx, 0, 0, 80 + 20 * Math.sin(t * 6), "#ffb441");
      light(ctx, 0, 0, 26, "#fffabd");
      ctx.fillStyle = "#ffffd8";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, tau);
      ctx.fill();
    } else {
      const [x1, y1] = curve(t + 0.01);
      const turn = wide || vista ? Math.cos(t * 0.64 - 1) : side;
      ctx.rotate(0.13 + 0.004 * (y1 - y) * 100);
      const k = vista
        ? 2.35
        : wide
          ? 0.83
          : s.cut.shot === "face"
            ? 1.43
            : 1.09;
      ctx.scale(k * Math.tanh(turn * 5), k);
      bird(ctx, t);
    }
  }
  ctx.restore();
}

export function grade(ctx, s, w, h) {
  ctx.save();
  const sky = { dusk: "#ffac73", dawn: "#fff1c3", night: "#709bf9" }[s.light];
  const g = ctx.createLinearGradient(0, 0, w * 0.3, h);
  g.addColorStop(0, sky + "3b");
  g.addColorStop(0.67, sky + "00");
  g.addColorStop(1, "#42346826");
  ctx.globalCompositeOperation = "soft-light";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";
  const edge = ctx.createRadialGradient(
    0.51 * w,
    0.41 * h,
    h * 0.28,
    0.5 * w,
    0.47 * h,
    0.61 * w,
  );
  edge.addColorStop(0, "#20132c00");
  edge.addColorStop(1, "#1c153b56");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function caption(ctx, text, w, h) {
  if (!text) return;
  ctx.save();
  ctx.scale(w / 1280, h / 720);
  ctx.textAlign = "center";
  ctx.font = "600 31px system-ui, sans-serif";
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/u)) {
    const next = (line + " " + word).trim();
    if (line && ctx.measureText(next).width > 988) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  const fade = ctx.createLinearGradient(0, 541, 0, 720);
  fade.addColorStop(0, "#0c0b1d00");
  fade.addColorStop(1, "#0c0b1dd1");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 541, 1280, 179);
  ctx.lineJoin = "round";
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = "#141021d9";
  ctx.fillStyle = "#fff9ed";
  ctx.shadowColor = "#130f2b";
  ctx.shadowBlur = 6;
  lines.forEach((str, i) => {
    const y = 670 - (lines.length - i - 1) * 42;
    ctx.strokeText(str, 640, y, 1060);
    ctx.fillText(str, 640, y, 1060);
  });
  ctx.restore();
}
