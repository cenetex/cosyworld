import { palette } from "./face.mjs";
import { shade } from "./model.mjs";
import { ink, cubic } from "./brush.mjs";
import { lamp, pool } from "./lamp.mjs";
import { smooth } from "../sequence.mjs";

function finger(ctx, i, open, skin, shadow) {
  const [x, y, a, b, c] = [
    [-36, -24, 31, 21, 13],
    [-11, -34, 39, 24, 15],
    [13, -37, 41, 25, 16],
    [34, -36, 38, 23, 14],
  ][i];
  ctx.save();
  ctx.translate(x, y);
  const r = 10 + (i === 0 ? -1 : 1);
  const curl = 1 - open;
  const tilt = open * (0.12 + i * 0.115) + (0.2 - 0.05 * i) * curl;
  ctx.rotate(-tilt);
  const t1 = (0.86 - 0.115 * i) * curl - 0.06;
  const t2 = (2.47 - 0.1 * i) * curl + 0.23;
  const x1 = -Math.sin(t1) * b,
    y1 = a + Math.cos(t1) * b;
  const x2 = x1 - Math.sin(t2) * c,
    y2 = y1 + Math.cos(t2) * c;
  const joints = [
    [0, -5],
    [0, a],
    [x1, y1],
    [x2, y2],
  ];
  function contour(col, w, skip) {
    ctx.beginPath();
    ctx.moveTo(0, skip ? 6 : -9);
    for (const [u, v] of joints.slice(1)) ctx.lineTo(u, v);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  contour("#411f2b", 2 * r + 2.8, true);
  contour(ctx.pencil ? "#f4e9d3" : skin, 2 * r, false);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(r - 1, a - 6);
  ctx.lineTo(x1 + r - 1, y1 - 1);
  ctx.lineTo(x2 + 2, y2 + 2);
  ctx.lineTo(x2 - 4, y2 + 4);
  ctx.lineTo(x1 - 3, y1 + 4);
  ctx.lineTo(1, a);
  ctx.fillStyle = ctx.pencil ? "#b6a6a1" : shadow;
  ctx.fill();
  ctx.restore();
  cubic(
    ctx,
    "#843e34",
    [r - 1, a - 3, 0],
    [r - 3, a, 1.4],
    [5, a, 1.1],
    [1, a + 4, 0],
  );
  cubic(
    ctx,
    "#ffd09b",
    [r - 4, 1, 0],
    [r - 3, 7, 2.5],
    [r - 3, a - 8, 3],
    [r - 6, a - 6, 0],
  );
  ctx.restore();
}

function sleeve(ctx, glow, r, skin, shadow) {
  const d = (p, col, s, w = 1.8) => ink(ctx, p, col, s, w);
  const fabric = ["vest", "apron", "overalls", "seated"].includes(r?.cut)
    ? r.shirt
    : r?.cloth;
  if (r?.greek) {
    d(
      "M-523 -264 Q-353 -224 -170 -111 L-67 -80 31 -51 41 -21 -40 -8 -127 -36 -200 -57 Q-332 -85 -522 -99Z",
      skin,
      "#361e2d",
    );
    d(
      "M-520 -146 Q-356 -126 -215 -80 L-151 -66 -87 -27 -215 -56 -520 -99Z",
      shadow,
    );
    d(
      "M-244 -144 Q-224 -115 -256 -61 L-210 -48 Q-184 -63 -193 -127Z",
      "#" + r.trim,
      "#432332",
    );
    d(
      "M-251 -75 Q-224 -102 -243 -143 L-208 -131 -236 -129 Q-222 -104 -251 -75Z",
      "#ffe6b3",
    );
    d("M-229 -74 L-218 -108 -207 -82Z M-225 -68 L-214 -78 -207 -63Z", shadow);
    return;
  }
  d(
    "M-520 -370 L-107 -195 -135 -23 Q-232 20 -253 182 L-315 360 -570 496Z",
    r ? shade(fabric, "1a1c30", 0.5) : "#1a1c30",
    "#0f1021",
  );
  d(
    "M-512 -92 L-174 -128 Q-250 -38 -241 -50 L-355 0 -296 -46 -498 51Z M-330 112 L-416 419 -381 128 -327 53 -367 81Z",
    r ? shade(fabric, "303047", 0.22) : "#303047",
  );
  d(
    "M-519 -50 L-295 -105 -198 -196 -159 -41 Q-237 -59 -298 20 L-379 68 -338 17 -512 112Z",
    r ? shade(fabric, "282537", 0.38) : "#282537",
    "#100f1d",
  );
  d(
    "M-267 -125 L-129 -91 -146 -48 -203 -25 -224 4 -269 -23 -308 -67Z",
    r ? shade(fabric, "706273", 0.29) : "#706273",
    "#241729",
  );
  d(
    "M-194 -106 Q-130 -111 -91 -87 L-29 -76 Q9 -74 34 -47 L44 -23 31 -9 15 -16 -21 -14 -54 -1 -85 -20 -162 -42 -214 -49Z",
    r ? shadow : glow > 0.4 ? "#d9865c" : "#876074",
    "#361e2d",
  );
  d(
    "M-259 -167 L-164 -123 Q-148 -84 -194 -38 L-222 -4 -248 -12 -235 -23 -264 -17 -282 -46 -267 -66 -303 -70Z",
    r ? shade(r.shirt, "dbb897", 0.15) : "#dbb897",
    "#322536",
  );
  d(
    "M-235 -23 L-215 -61 -218 -84 -242 -58 -229 -93 -258 -112 -197 -115 -187 -93 -220 -31Z M-277 -50 L-262 -39 -269 -32Z",
    r ? shade(r.shirt, "8b6b68", 0.69) : "#8b6b68",
  );
  d(
    "M-202 -49 L-186 -108 -199 -93 -193 -113 -167 -120 Q-156 -100 -202 -49Z",
    r ? shade(r.shirt, "ffe6b3", 0.68) : "#ffe6b3",
  );
  d(
    "M-443 -18 L-294 -133 -257 -201 -278 -145 -276 -110 -343 -66Z",
    r ? shade(fabric, "414053", 0.28) : "#414053",
  );
  cubic(
    ctx,
    "#995846",
    [-373, 40, 0],
    [-332, 18, 3],
    [-308, -15, 2],
    [-277, -32, 0],
  );
}

export function hand(ctx, frame) {
  const { time, lower, release, glow } = frame;
  const x = 407 + 14 * lower;
  const y = 59 + 50 * lower;
  const open = smooth(release / 0.39);
  const pull = smooth((release - 0.23) / 0.77);
  const across = -335 * pull - 15 * open;
  const up = -207 * pull - 64 * open;
  const colors = frame.actor && palette(frame.actor, glow);
  const skin = colors?.skin ?? (glow > 0.4 ? "#eda370" : "#b58c92"),
    shadow = colors?.wash ?? (glow > 0.4 ? "#af5440" : "#774e68");
  const place = () => {
    ctx.translate(x + across, y + up);
    ctx.rotate(-0.17 * pull + 0.015 * Math.sin(time * 2));
  };
  ctx.save();
  place();
  sleeve(ctx, glow, frame.actor, skin, shadow);
  ink(
    ctx,
    "M-77 -57 Q-50 -21 -41 3 Q-29 30 -6 22 L18 13 Q30 4 10 -3 L-11 -10 -2 -45Z",
    shadow,
    "#442031",
    1.6,
  );
  ctx.restore();
  pool(ctx, 420, 412, 198, 54, "#ff972c", glow * (0.4 + 0.52 * lower));
  pool(ctx, 420, 414, 136, 18, "#0e0b20", 0.5 + 0.5 * lower);
  lamp(ctx, x, y, 303, frame);
  ctx.save();
  place();
  ctx.lineJoin = ctx.lineCap = "round";
  ink(
    ctx,
    "M-173 -108 Q-130 -111 -75 -85 L-26 -74 Q8 -70 34 -48 L45 -32 23 -19 -22 -8 Q-45 -9 -69 -23 L-121 -51 -192 -63Z",
    skin,
    null,
    1.8,
  );
  ink(
    ctx,
    "M-176 -74 Q-104 -56 -71 -34 L-46 -38 -52 -17 Q-69 -19 -103 -42 L-185 -62Z",
    shadow,
  );
  cubic(
    ctx,
    "#542633",
    [-173, -108, 0],
    [-126, -108, 2],
    [-48, -69, 1.1],
    [-25, -74, 0],
  );
  for (let i = 3; i >= 0; i--)
    finger(ctx, i, smooth(open * 1.42 - i * 0.14), skin, shadow);
  cubic(
    ctx,
    "#924631",
    [-84, -76, 0],
    [-48, -64, 1.5],
    [-40, -61, 1.7],
    [-24, -50, 0],
  );
  cubic(
    ctx,
    "#ffe2ad",
    [-142, -99, 0],
    [-77, -76, 3],
    [-60, -84, 4],
    [-26, -71, 0],
  );
  ctx.restore();
  pool(ctx, x, y + 145, 210, 240, "#ffa438", glow * 0.1);
}
