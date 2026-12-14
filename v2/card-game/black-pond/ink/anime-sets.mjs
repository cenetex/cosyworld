import { forest, shrine } from "./anime-set-trees.mjs";
import { station, port, harbor } from "./anime-set-places.mjs";
import { dice, paint, palette } from "./anime-set-paint.mjs";
import { sky, hills } from "./anime-set-sky.mjs";

function water(p, sun, place) {
  const { random: r, box, wash, path, glow, grove, mid, edge, hill, ink, rim, night } = p;
  const sea = place === "harbor" && !night;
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
  const sun = [dice(seed ^ 27818)(768, 970), light === "night" ? 126 : 194];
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
      const s = i * 3.1 + time * (1.8 + wind), x = set.sun[0] + p.random(-95, 95) + 11 * Math.sin(s * 0.29);
      const y = p.random(449, 579);
      p.oval(p.edge + "be", x - pan * 9, y, (1.01 + Math.sin(s)) * p.random(1, 12), p.random(0.4, 1.1));
    }
    drawLayer(set.front, -pan * 90);
    ctx.restore();
  };
}
