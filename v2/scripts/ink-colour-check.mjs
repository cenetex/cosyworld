// Checks that the ink painter keeps the engine's colours: compares a frame
// with the painter off and on, outside the pixels where it drew a line.
// node v2/scripts/ink-colour-check.mjs off.png on.png [lines.png]
// The lines mask comes from the same shot with ?ink=lines.
import { pathToFileURL } from "node:url";

const linear = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);

export function oklch(r, g, b) {
  const [R, G, B] = [r, g, b].map((v) => linear(v / 255));
  const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B);
  const m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B);
  const s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const Bv = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [L, Math.hypot(A, Bv), Math.atan2(Bv, A) * 180 / Math.PI];
}

const percentile = (values, p) => {
  if (!values.length) return 0;
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
};

export function colourShift(off, on, lines, { channels = 4, greyChroma = .02, lineCut = 13 } = {}) {
  const hue = [], chroma = [];
  let drawn = 0, pixels = 0;
  for (let i = 0; i < off.length; i += channels) {
    pixels++;
    if (lines && lines[i] > lineCut) { drawn++; continue; }
    const [, c0, h0] = oklch(off[i], off[i + 1], off[i + 2]);
    if (c0 < greyChroma) continue;
    const [, c1, h1] = oklch(on[i], on[i + 1], on[i + 2]);
    hue.push(Math.abs(((h1 - h0 + 540) % 360) - 180));
    chroma.push(Math.abs(c1 - c0) / c0);
  }
  return { hue: percentile(hue, .95), chroma: percentile(chroma, .95),
    lines: pixels ? drawn / pixels : 0, checked: hue.length };
}

async function main([offPath, onPath, linesPath]) {
  if (!offPath || !onPath) throw Error("usage: ink-colour-check.mjs off.png on.png [lines.png]");
  const { default: sharp } = await import("sharp");
  const read = async (path) => (await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
  const [off, on, lines] = await Promise.all([offPath, onPath, linesPath].map((p) => p && read(p)));
  if (off.info.width !== on.info.width || off.info.height !== on.info.height) throw Error("frames differ in size");
  const result = colourShift(off.data, on.data, lines?.data);
  const pass = result.hue < 2 && result.chroma < .05 && result.lines < .12;
  console.log(`hue ${result.hue.toFixed(2)}°, chroma ${(100 * result.chroma).toFixed(1)}%, ` +
    `lines ${(100 * result.lines).toFixed(1)}% of frame, ${result.checked} pixels: ${pass ? "pass" : "fail"}`);
  if (!pass) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
