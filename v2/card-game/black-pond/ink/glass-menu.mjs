import { pool } from "./lamp.mjs";
import { ink } from "./brush.mjs";

function star(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.scale(r / 20, r / 20);
  ink(c, "M0 -22Q3 -2 16 0Q3 2 0 22Q-3 2 -16 0Q-3 -2 0 -22", "#ffe2a2");
  c.restore();
}
function frame(c, x, y, w, h, r, fill, line) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.strokeStyle = line;
  c.lineWidth = 1.6;
  c.stroke();
}
function letters(c, str, x, y, size, color = "#ffe1a4", serif = false) {
  c.fillStyle = color;
  c.textAlign = "center";
  c.font = serif
    ? "italic " + size + "px Georgia,serif"
    : "600 " + size + "px system-ui";
  c.fillText(str, x, y);
}
function card(c, x, low, over, time) {
  c.save();
  c.translate(x, 545 - (over ? 14 : 0));
  c.shadowColor = "#060518ad";
  c.shadowBlur = 22;
  c.shadowOffsetY = 10;
  const stops = c.createLinearGradient(0, -189, 0, 194);
  stops.addColorStop(0, low ? "#173454" : "#4a2939");
  stops.addColorStop(0.7, low ? "#0b192f" : "#211327");
  stops.addColorStop(1, "#111123");
  frame(c, -133, -200, 266, 400, 20, stops, over ? "#fffacc" : "#c49866");
  c.shadowColor = "#0000";
  frame(c, -124, -191, 248, 382, 15, null, "#ddba7773");
  for (const u of [-1, 1])
    for (const v of [-1, 1]) star(c, u * 107, v * 171, 7);
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.ellipse(0, -32, 88 + i * 6, 120 + i * 7, 0, 0, 2 * Math.PI);
    c.lineWidth = 1;
    c.strokeStyle = "#ffdb946e";
    c.stroke();
  }
  const y = low ? -20 : -59;
  pool(c, 0, y, 111, 119, "#fd9c32", 0.54 + 0.07 * Math.sin(time * 3));
  if (low) {
    for (const [r, v] of [
      [56, 37],
      [79, 49],
      [47, 59],
    ]) {
      c.beginPath();
      c.ellipse(0, v, r, 9, 0, 0, Math.PI * 2);
      c.strokeStyle = "#ffdf96";
      c.stroke();
    }
  } else {
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo((i - 2) * 11, 4);
      c.lineTo((i - 2) * 21, 64 - (i - 2) ** 2 * 8);
      c.strokeStyle = "#efbc6a";
      c.stroke();
    }
  }
  c.translate(0, y);
  ink(c, "M-24 -38C-49 -106 49 -106 24 -38", null, "#ffdda2", 4);
  ink(c, "M-34 -22H34L25 36H-25Z", "#ffbb47", "#734029", 5);
  ink(
    c,
    "M-43 -19L-14 -46H14L43 -19Z M-33 35H33L39 46H-39Z",
    "#8f4e30",
    "#ffdda3",
    4,
  );
  ink(c, "M-14 30Q-31 10 5 -14Q1 0 12 6Q25 18 11 30Z", "#fffacd");
  star(c, -59, -13, 9);
  star(c, 58, 16, 13);
  c.translate(0, -y);
  letters(c, low ? "Set it down" : "Hold it high", 0, 142, 35, "#fff3d3", true);
  c.restore();
}

export function menu(c, mode, over, time) {
  if (!["intro", "choose", "end"].includes(mode)) return;
  c.save();
  const center = 1088;
  pool(c, center, 565, 725, 500, "#03071a", 0.92);
  if (mode === "choose") {
    letters(
      c,
      "Where should the light fall?",
      center,
      302,
      49,
      "#fff1d0",
      true,
    );
    card(c, 943, false, over === "high", time);
    card(c, 1255, true, over === "low", time);
  } else {
    c.shadowColor = "#000617";
    c.shadowBlur = 20;
    c.shadowOffsetY = 4;
    const end = mode === "end";
    letters(c, "C O S Y W O R L D", center, 405, 21);
    star(c, 946, 396, 9);
    star(c, 1230, 396, 9);
    letters(c, "Across the Glass", center, 526, 95, "#fff1d2", true);
    c.shadowColor = "#0000";
    star(c, center, 574, 10);
    for (const dir of [-1, 1]) {
      const x = center + 20 * dir;
      const gold = c.createLinearGradient(x, 0, x + 177 * dir, 0);
      gold.addColorStop(0, "#f9ca89");
      gold.addColorStop(1, "#efc58000");
      c.fillStyle = gold;
      c.fillRect(x, 573, 177 * dir, 2);
    }
    frame(
      c,
      928,
      619,
      320,
      73,
      38,
      over === "start" ? "#ffebbe" : "#efca8f",
      "#fff0cb",
    );
    ink(c, "M998 644L998 668L1017 656Z", "#362338");
    letters(c, end ? "Play again" : "Play story", 1102, 666, 27, "#2b1a2d");
  }
  c.restore();
}
