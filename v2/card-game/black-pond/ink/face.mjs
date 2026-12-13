import { ink, cubic } from "./brush.mjs";

const dark = "#231a26";
const sides = [-1, 1];

function blend(a, b, weight) {
  const left = parseInt(a, 16);
  const right = parseInt(b, 16);
  return [16, 8, 0].map(shift => {
    const x = (left >> shift) & 255;
    const y = (right >> shift) & 255;
    return Math.round(x + (y - x) * weight).toString(16).padStart(2, "0");
  }).join("");
}

function palette(r, glow) {
  const skin = blend(r.skin, "ffdaac", 0.2);
  const moon = blend(r.skin, "7185b6", 0.49);
  const base = blend(moon, skin, glow);
  const hair = blend(r.hairColor, "37304a", 0.26 * (1 - glow));
  return {
    skin: "#" + base,
    wash: "#" + blend(base, "462037", 0.38),
    fold: "#" + blend(base, "45192b", 0.69),
    lip: "#" + blend(base, "b03941", 0.42),
    rim: "#" + blend("9dbcf3", "ffe1a2", glow),
    hair: "#" + hair,
    root: "#" + blend(hair, "191325", 0.5),
    sheen: "#" + blend(hair, "ffcb87", 0.21),
    gold: "#" + (r.trim || "edb15b"),
  };
}

function ellipse(ctx, x, y, rx, ry, fill, stroke, width, tilt = 0) {
  const d = new Path2D();
  d.ellipse(x, y, rx, ry, tilt, 0, 2 * Math.PI);
  ink(ctx, d, fill, stroke, width);
}

function skull(ctx, r, s, p) {
  const yaw = s.yaw;
  const cx = 46 * yaw;
  const chin = 150 + ({short: -7, pointed: 5, soft: -2, strong: 2}[r.jawShape] || 0) + 4 * s.talk;
  const round = r.headFamily === "round";
  const angle = r.headFamily === "square" || r.jawShape === "strong";
  const cheek = r.headFamily === "diamond" ? 6 : round ? 4 : 0;
  const half = (angle ? 27 : r.jawShape === "pointed" ? 9 : 16) * r.face[2];
  const outline = new Path2D();
  for (const d of sides) {
    const far = d * yaw;
    const jaw = d * (82 + (r.face[2] - 1) * 55 + 9 * far - 6 * far * far);
    const edge = d * (101 + 3 * far - 6 * far * far);
    const temple = d * (105 - 5 * far);
    outline.moveTo(0, -150);
    outline.bezierCurveTo(d * 83,-150,d * 111,-87,temple,-16);
    outline.bezierCurveTo(temple,12,edge + d * cheek,28,edge,48);
    outline.bezierCurveTo(edge - d * 3,68,jaw + d * (round ? 14 : 6), angle ? 84 : 78,jaw,angle ? 96 : 89);
    outline.bezierCurveTo(jaw - d * 11,109,cx + d * half,chin,cx,chin);
  }
  const wash = ctx.createLinearGradient(-108, -40, 100, 52);
  wash.addColorStop(0, p.wash);
  wash.addColorStop(0.5, p.skin);
  wash.addColorStop(1, "#" + blend(p.skin.slice(1), p.rim.slice(1), 0.13));
  ink(ctx, outline, wash, dark, 2);
  ctx.save();
  ctx.clip(outline);
  ink(ctx, "M-130 -145H118L112 -34L84 -87L92 -68Q47 -105 -7 -88L12 -91L-69 -63L-85 23L-72 5Q-78 58 -52 88L-62 82L-12 150L-113 132Z", "#481b3936");
  cubic(ctx, p.rim, [99,-28,0], [107,6,3], [101,68,5], [80,102,0]);
  ctx.restore();
  return outline;
}
export function face(ctx, r, s) {
  const p = palette(r, s.glow);
  ctx.save();
  ctx.lineJoin = "round";
  skull(ctx, r, s, p);
  ctx.restore();
}
