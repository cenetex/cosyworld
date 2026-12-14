import { forest, shrine } from "./anime-set-trees.mjs";
import { station, port, harbor } from "./anime-set-places.mjs";
import { dice, paint, palette } from "./anime-set-paint.mjs";
import { sky, hills } from "./anime-set-sky.mjs";

function water(p, sun, place) {
  const { random: r, box, wash, path, glow, grove, mid, edge, hill, ink, rim, night } = p;
  const sea = place === "harbor" && p.light === "dawn";
  box(wash(446, 641, sea ? "#6bbcd1" : rim, sea ? "#2282a6" : hill, grove), -120, 446, 1520, 240);
  glow(sun[0], 448, 148, edge + "87", edge + "10", edge + "00");
  for (let i = 0; i < 1470; i++) {
    const x = r(-120, 1400), y = 447 + r() ** 2 * 179;
    const tint = Math.abs(x - sun[0]) < r(2, 110) ? edge + "cc" :
      [ink + "38", mid + "80", edge + "51"][i % 3];
    const w = r(1, 51);
    path(tint, [x, y, x + w, y - r(0, 2), x + w * 0.31, y + r(0.2, 1.9)]);
  }
}

function flight(p, time, pan, wind, place) {
  const { random: r, oval, path, ink, edge, night } = p;
  for (let i = 0; i < 7; i++) {
    const t = time * 34 + wind * 9 * Math.sin(time * 0.5) + r(0, 1500);
    const x = (t % 1500) - 110 - pan * 18, y = r(68, 300) + 11 * Math.sin(0.013 * t);
    const w = r(3, 9), h = -w * (0.29 + 0.35 * Math.cos(i * 34 + time * (5 + i * 0.21)));
    const c = i % 4 ? ink + "b8" : edge;
    path(c, [x - w, y + h, x - w * 0.37, y + h * 0.25 - 1.5, x, y - 0.5,
      x + w * 0.41, y + h * 0.44 - 1.5, x + w, y + h, x, y + 1.2]);
  }
  if (place === "harbor") {
    const x = 677 + Math.sin(r(0, 6.28) + time * 0.036) * 119 - pan * 29;
    const y = 468 + Math.cos(time * 1.8) * 1.6;
    path(ink, [x - 24, y, x + 25, y, x + 17, y + 7, x - 16, y + 7]);
    path(ink, [x, y, x - 1, y - 62], 1.5);
    path(edge, [x + 2, y - 57, x + 12, y - 36, x + 22, y - 4, x + 2, y - 4]);
    path(night ? p.far : "#f88957", [x - 3, y - 45, x - 25, y - 7, x - 3, y - 4]);
    for (let j = 0; j < 23; j++)
      oval(j % 4 ? ink + "88" : edge + "b9", x + r(-19, 31) + 3 * Math.sin(j + time * 1.3),
        y + r(8, 21), r(1, 9), 0.85);
  }
}

function breeze(p, time, pan, wind, place) {
  const { random: r, oval, path, night, glow } = p;
  if (place === "station") {
    const x = 310 - pan * 90, phase = 0.27 + Math.floor(time) * Math.PI / 30;
    path("#de513a", [x, 191, x + 28 * Math.sin(phase), 191 - 28 * Math.cos(phase)], 1.4);
  }
  if (place === "shrine") {
    for (let i = 0; i < 36; i++) {
      const phase = r(0, 6.28) + time * r(0.7, 1.3);
      const x = (r(0, 1660) + time * 32 + wind * 17 * Math.sin(0.86 * time)) % 1660 - 190 +
        34 * Math.cos(phase) - pan * 81;
      const y = (r(0, 840) + time * r(28, 94)) % 840 - 60;
      oval(i % 3 ? "#d13e23" : "#ff9844", x, y, 5 + 3 * Math.sin(phase), 2.3, phase * 2);
    }
  }
  if (!night) return;
  for (let j = 0; j < 22; j++) {
    const t = r(0.5, 1.2) * time + j * 2.78;
    const x = r(0, 1340) + Math.sin(t) * 22 - pan * 75;
    const y = r(264, 555) + Math.cos(t * 1.1) * 31;
    const k = 1.01 + Math.sin(t * 2.24);
    glow(x, y, k * 8, "#ffe7908a", "#fec05300");
    oval("#fff0ae", x, y, k * 0.94);
  }
}

function layer(ctx, scale, seed, colors, render) {
  const surface = ctx.canvas.ownerDocument?.createElement("canvas") ?? new OffscreenCanvas(1, 1);
  surface.width = Math.ceil(1504 * scale);
  surface.height = Math.ceil(728 * scale);
  const brush = surface.getContext("2d");
  brush.setTransform(surface.width / 1504, 0, 0, surface.height / 728, 0, 0);
  brush.translate(112, 4);
  render(paint(brush, seed, colors));
  return surface;
}

function build(ctx, scale, seed, place, light) {
  const colors = palette(light, place);
  const sun = [dice(seed ^ 27818)(768, 970), light === "night" ? 105 : 210];
  return {
    sun, colors,
    sky: layer(ctx, scale, seed, colors, (p) => sky(p, sun, place)),
    far: layer(ctx, scale, seed ^ 773, colors, (p) => {
      hills(p, place);
      if (place === "shrine") return forest(p);
      water(p, sun, place);
      if (place === "harbor") port(p);
    }),
    front: layer(ctx, scale, seed ^ 841, colors, (p) => {
      if (place === "harbor") return harbor(p);
      if (place === "station") return station(p);
      shrine(p);
    }),
  };
}

export function createSets() {
  let set, previous;
  return function draw(ctx, {
    width = ctx.canvas.width, height = ctx.canvas.height, seed = 23,
    place = "station", light = "dusk", time = 0, pan = 0, zoom = 1, wind = 0.4,
  } = {}) {
    const scale = Math.min(1.5, Math.max(0.5, width / 1280));
    const key = [scale, seed, place, light].join("/");
    if (key !== previous) {
      set = build(ctx, scale, seed, place, light);
      previous = key;
    }
    ctx.save();
    ctx.scale(width / 1280, height / 720);
    ctx.translate(640, 360);
    ctx.scale(zoom, zoom);
    ctx.translate(-640, -360);
    const drawLayer = (surface, x) => ctx.drawImage(surface, x - 112, -4, 1504, 728);
    drawLayer(set.sky, -pan * 9);
    drawLayer(set.far, -pan * 26);
    const p = paint(ctx, seed ^ 3527, set.colors);
    if (place !== "shrine") for (let i = 0; i < 96; i++) {
      const s = i * 3.1 + time * 2.14 + wind * Math.cos(time), x = set.sun[0] + p.random(-95, 95) + 11 * Math.sin(s * 0.29);
      const y = p.random(449, 579);
      p.oval(p.edge + "be", x - pan * 9, y, (1.01 + Math.sin(s)) * p.random(1, 12), p.random(0.4, 1.1));
    }
    flight(p, time, pan, wind, place);
    drawLayer(set.front, -pan * 90);
    breeze(p, time, pan, wind, place);
    ctx.restore();
  };
}
