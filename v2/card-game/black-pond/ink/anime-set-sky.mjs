import { tau } from "./anime-set-paint.mjs";

function cloud(p, x, base, w, h, side) {
  const { random: r, oval, ctx, edge, shade, bell, wash, path } = p;
  const light = wash(base - h * 1.2, base, edge, bell, shade);
  const mass = [];
  for (let i = 0; i <= 28; i++) {
    const u = i / 28;
    const size = Math.sin(u * Math.PI) * (0.76 + 0.15 * Math.sin(12 * u));
    const bump = size * r(0.11, 0.47) * h;
    mass.push([x + w * (u - 0.5), base - size * h * r(0.46, 0.8), bump, bump * r(0.7, 1.24)]);
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base);
  for (const [cx, cy] of mass) ctx.lineTo(cx, cy);
  ctx.closePath();
  for (const [cx, cy, a, b] of mass) {
    ctx.moveTo(cx + a, cy);
    ctx.ellipse(cx, cy, a, b, 0, 0, tau);
  }
  ctx.clip();
  ctx.fillStyle = light;
  ctx.fill();
  for (let i = 0; i < 280; i++) {
    const [cx, cy, a, b] = mass[Math.floor(r(0, mass.length))];
    const u = r(-1, 1), v = r(-0.95, 1.85);
    const c = u * side - v > 0.43 ? edge + "92" : v > 0.03 ? shade + "69" : bell + "66";
    oval(c, cx + u * a, cy + b * v, r(0.02, 0.18) * h, r(0.01, 0.09) * h, -side * 0.25);
  }
  ctx.restore();
  for (let i = 0; i < 26; i++) {
    const u = r(-0.56, 0.56), cy = base + r(-0.14, 0.105) * h;
    const a = x + u * w;
    path((i % 4 ? shade : edge) + "67", [a, cy, a + w * r(0.03, 0.3), cy - h * 0.02, a + 8, cy + h * r(0.003, 0.04)]);
  }
}

export function sky(p, sun, place) {
  const { random: r, box, path, oval, glow, wash, top, mid, rim, edge, night, ctx } = p;
  box(wash(-15, 410, top, mid, rim), -120, -8, 1520, 744);
  for (let i = 0; i < 160; i++) {
    const x = r(-120, 1400), y = r(0, 335);
    path(edge + "0a", [x, y, x + r(100, 510), y + r(-28, 3), x + 23, y + r(0, 12)]);
    if (night) oval("#fffadcce", x, y, r(0.15, 1.2));
  }
  const [sx, sy] = sun;
  glow(sx, sy, 410, edge + "a8", edge + "23", edge + "00");
  for (let i = 0; i < 8; i++) {
    const y = 218 + i * 18;
    ctx.globalAlpha = 0.83 - i / 15;
    cloud(p, r(-70, 1340), y, r(190, 570), r(18, 76), sx > 700 ? 1 : -1);
  }
  ctx.globalAlpha = 1;
  if (place !== "shrine") {
    cloud(p, 78, 225, 645, 191, 1);
    cloud(p, 1260, 241, 488, 152, -1);
  }
  glow(sx, sy, 115, "#fffed4ea", edge + "59", edge + "00");
  oval(night ? "#fffbdc" : "#fffde2", sx, sy, night ? 29 : 36);
  for (let i = 0; i < 26; i++)
    oval(edge + "70", sx + r(-170, 170), sy + r(10, 78), r(18, 147), r(0.26, 2.2), -0.02);
}

export function hills(p, place) {
  const { random: r, box, path, far, hill, grove, rim, wash, edge, lamp, night } = p;
  const tall = place === "shrine" ? 2.1 : place === "harbor" ? 1.6 : 1;
  for (const [i, c] of [far, hill, grove].entries()) {
    const ridge = [], phase = r(0, tau);
    let crag = 0;
    for (let x = -120; x <= 1400; x += 4) {
      crag = 0.91 * crag + r(-3.4, 3.4);
      const side = Math.min(1, Math.abs((x - 761) / 540));
      const y = 324 + 45 * i + crag + Math.sin(phase + x / 37) * 8 +
        Math.cos(phase + x / 105) * 22 - side * (76 + r(-1, 1)) * tall;
      ridge.push(x, y);
    }
    path(wash(188 + i * 54, 460, c, c, i === 2 ? hill : far), [...ridge, 1400, 580, -120, 580]);
    for (let k = 0; k < ridge.length - 2; k += 2) {
      const x = ridge[k], y = ridge[k + 1], length = r(8, 70);
      const lean = (x < 745 ? 1 : -1) * length * (0.83 + 0.39 * Math.sin(x * 0.02));
      if (ridge[k + 3] > y) {
        const bright = (k % 6 ? "0b" : "16");
        path(edge + bright, [x, y + 1, x + 6, y + 4, x + lean * 0.7, y + length * 0.51,
          x + lean * 0.8, y + length * 0.61, x + lean, y + 1.25 * length, x + lean * 0.2, y + 16]);
      }
      if (i === 2) {
        const h = r(1, 13);
        path(grove, [x - 3, y + 4, x, y - h, x + 4, y + 5]);
        if (x < 660 || x > 827) {
          const v = y + r(12, 50);
          box(k % 4 ? far : hill, x, v, r(3, 18), 6);
          if (r() < 0.6) box(night ? lamp : rim, x, v, r(1, 5), 1.8);
        }
      }
    }
  }
  box(wash(346, 447, rim + "00", rim + "45"), -120, 346, 1520, 101);
}
