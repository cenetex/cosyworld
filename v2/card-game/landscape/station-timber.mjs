import { effects, theban } from "../shore-materials.mjs";

export const oak = (color) => ({ effect: theban.oak.effect, color });
export const board = (color) => ({ effect: effects.plank, color });
export const glow = (color) => ({ effect: effects.clock, color });
export const unlit = [0, 0, 0, 0];
export const iron = "#2d2a3a";
export const brass = "#b8813f";

export function chance(i, j = 0) {
  let n = Math.imul(i + 41, 0x9e3779b1) ^ Math.imul(j + 7, 0x85ebca77);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
export const pick = (list, i, j) => list[Math.floor(chance(i, j) * list.length)];

export function arc(beam, material, from, corner, to, width, steps = 6) {
  const at = (t) => from.map((n, k) => n * (1 - t) * (1 - t) + 2 * corner[k] * t * (1 - t) + to[k] * t * t);
  for (let i = 0; i < steps; i++) beam(material, at(i / steps), at((i + 1) / steps), width);
}

export function turnedPost({ box, cylinder }, x, z, foot, top, size = 1, material = oak("#754834"), sides = 8) {
  const w = 0.2 * size;
  const block = (y, h, wide, m = material) => box(m, [x, y + h / 2, z], [wide, h, wide]);
  const ring = (y, h, r0, r1) => cylinder(material, [x, y, z], h, r0 * size, r1 * size, undefined, 1.1, sides);
  block(foot, 0.09, w * 1.5, "#514753");
  block(foot + 0.09, 0.56, w, material);
  block(foot + 0.65, 0.045, w * 1.24);
  ring(foot + 0.695, 0.1, 0.07, 0.108);
  ring(foot + 0.795, 0.09, 0.108, 0.064);
  const neck = top - 0.66;
  ring(foot + 0.885, neck - foot - 0.885, 0.083, 0.064);
  ring(neck, 0.07, 0.064, 0.11);
  ring(neck + 0.07, 0.06, 0.11, 0.07);
  block(neck + 0.13, top - neck - 0.19, w);
  block(top - 0.06, 0.06, w * 1.34);
}

export function fret({ quad }, material, from, to, y, drop, pitch = 0.13) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const count = Math.max(1, Math.round(length / pitch));
  const at = (t, h) => [from[0] + (to[0] - from[0]) * t, h, from[1] + (to[1] - from[1]) * t];
  for (let i = 0; i < count; i++) {
    const a = (i + 0.08) / count, b = (i + 0.92) / count, m = (i + 0.5) / count;
    const deep = drop * (i % 2 ? 0.72 : 1);
    quad(material, [at(a, y), at(b, y), at(b, y - deep * 0.68), at(a, y - deep * 0.68)]);
    quad(material, [at(a, y - deep * 0.68), at(b, y - deep * 0.68), at(m, y - deep), at(m, y - deep)]);
  }
}

export function face({ quad }, material, [x, y, z], w, h, side, light = 1) {
  const at = (u, v) => side ? [x, y + v, z - u] : [x + u, y + v, z];
  quad(material, [at(-w / 2, h / 2), at(w / 2, h / 2), at(w / 2, -h / 2), at(-w / 2, -h / 2)], undefined,
    light * (side ? 0.8 : 1));
}
