import { effects, foliage, theban } from "../shore-materials.mjs";
import { samples } from "./relief.mjs";

const tone = (material, color) => ({ effect: material.effect, color });
export const oak = tone(theban.oak, "#8a5438");
export const darkOak = tone(theban.oak, "#5c3a30");
export const paleOak = tone(theban.oak, "#a96f43");
export const green = tone(theban.oak, "#3d573f");
export const greenDark = tone(theban.oak, "#283d30");
export const plaster = tone(theban.lime, "#c9a270");
export const stone = tone(theban.masonry, "#77707a");
export const brass = "#c99348";
export const iron = "#2c2833";
export const leaf = foliage("#3f5a40");
export const leafDark = foliage("#2e4438");

export const chance = samples(29, "yard")("kit");
export const flat = [0, 0, 0, 0];
const upright = [0, 1, 1, 0];

export function yardKit(kit) {
  const { quad, box, beam, cylinder } = kit;
  const face = (material, l, r, bottom, top, z, light = 1) =>
    quad(material, [[l, top, z], [r, top, z], [r, bottom, z], [l, bottom, z]], upright, light);
  const side = (material, x, back, front, bottom, top, light = 1) =>
    quad(material, [[x, top, back], [x, top, front], [x, bottom, front], [x, bottom, back]], upright, light);
  const glow = (color, points, light = 1) =>
    quad(color, points, flat, light, effects.clock);
  const pane = (l, r, bottom, top, z, high = "#ffb955", low = "#b85c25") => {
    const mid = bottom + (top - bottom) * .45;
    glow(high, [[l, top, z], [r, top, z], [r, mid, z], [l, mid, z]], [.86, .86, 1.08, 1.08]);
    glow(low, [[l, mid, z], [r, mid, z], [r, bottom, z], [l, bottom, z]], [1.38, 1.38, .94, .94]);
  };
  const disc = (color, x, y, z, r, sides = 12, light = 1, lit = false, rise = r) => {
    const at = i => [x + r * Math.sin(i * Math.PI * 2 / sides), y + rise * Math.cos(i * Math.PI * 2 / sides), z];
    for (let i = 0; i < sides; i += 2) {
      const points = [[x, y, z], at(i), at(i + 1), at(i + 2)];
      if (lit) glow(color, points, light);
      else quad(color, points, flat, light);
    }
  };
  const arch = (material, x, y, z, inner, outer, from, to, steps, light = 1, rise = 1) => {
    const at = (i, r) => {
      const a = from + (to - from) * i / steps;
      return [x + r * Math.cos(a), y + r * rise * Math.sin(a), z];
    };
    for (let i = 0; i < steps; i++)
      quad(material, [at(i + .04, outer), at(i + .96, outer), at(i + .96, inner), at(i + .04, inner)],
        upright, light * (.88 + .24 * chance(i, Math.round(x * 9 + y * 5))));
  };
  const leaves = (material, x, y, z, spread, count, size, seed) => {
    for (let i = 0; i < count; i++) {
      const u = chance(i, seed) - .5, v = chance(i, seed + 1) - .5, w = chance(i, seed + 2);
      const cx = x + u * spread[0], cy = y + v * spread[1], cz = z + w * spread[2];
      const a = chance(i, seed + 3) * Math.PI * 2, s = size * (.7 + .7 * chance(i, seed + 4));
      const c = Math.cos(a) * s, d = Math.sin(a) * s;
      quad(material, [[cx - c, cy - d, cz], [cx + d * .5, cy - c * .5, cz + .02],
        [cx + c, cy + d, cz + .01], [cx - d * .5, cy + c * .5, cz + .025]], upright, .85 + .4 * w);
    }
  };
  const flowers = (color, x, y, z, spread, count, size, seed) => {
    for (let i = 0; i < count; i++) {
      const cx = x + (chance(i, seed) - .5) * spread[0];
      const cy = y + (chance(i, seed + 1) - .5) * spread[1];
      const cz = z + chance(i, seed + 2) * spread[2];
      glow(color, [[cx - size, cy, cz], [cx, cy + size, cz], [cx + size, cy, cz], [cx, cy - size, cz]],
        .66 + .3 * chance(i, seed + 3));
    }
  };
  return { quad, box, beam, cylinder, face, side, glow, pane, disc, arch, leaves, flowers };
}
