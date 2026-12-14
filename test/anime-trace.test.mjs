import { expect, it } from "vitest";
import {
  createTracer,
  drawTrace,
  traceImage,
  traceSvg,
} from "../v2/card-game/black-pond/ink/anime-trace.mjs";

function frame(pixel) {
  const data = new Uint8ClampedArray(96 * 96 * 4);
  for (let y = 0; y < 96; y++)
    for (let x = 0; x < 96; x++) data.set(pixel(x, y), 4 * (x + y * 96));
  return { width: 96, height: 96, data };
}

it("follows a silhouette through diagonals and keeps the same simplified loop", () => {
  const disk = frame((x, y) => [0, 0, 0, Math.hypot(x - 48, y - 48) <= 27 ? 255 : 0]);
  const trace = traceImage(disk);
  expect(traceImage(disk)).toEqual(trace);
  expect(trace.paths).toHaveLength(1);
  const [ring] = trace.paths;
  expect(ring[0]).toEqual(ring.at(-1));
  expect(ring.length).toBeLessThan(traceImage(disk, { simplify: 0 }).paths[0].length);
  for (const [x, y, pressure] of ring) {
    expect(Math.abs(Math.hypot(x - 48.5, y - 48.5) - 27)).toBeLessThan(1);
    expect(pressure).toBeGreaterThan(0);
  }
});

it("treats 1-pixel ink as one centre line, traces equal-luma colour and gates faint edges", () => {
  const hairline = frame((x) => x === 35 ? [0, 0, 0, 255] : [255, 255, 255, 255]);
  const { paths } = traceImage(hairline);
  expect(paths).toHaveLength(1);
  expect(paths[0].map(([x]) => x)).toEqual([35.5, 35.5]);
  const colour = frame((x) => x < 40 ? [255, 0, 0, 255] : [0, 131, 0, 255]);
  expect(traceImage(colour).paths).toHaveLength(1);
  const wash = frame((x) => x < 40 ? [145, 145, 145, 255] : [122, 122, 122, 255]);
  expect(traceImage(wash, { detail: 0 }).paths).toEqual([]);
  expect(traceImage(wash, { detail: 1 }).paths).toHaveLength(1);
});

it("ignores hidden RGB, blank paper and lone speckles", () => {
  const hidden = frame((x) => [x * 31 % 256, 0, 0, 0]);
  expect(traceImage(hidden).paths).toEqual([]);
  const blank = frame(() => [255, 255, 255, 255]);
  expect(traceImage(blank).paths).toEqual([]);
  blank.data.fill(0, 852, 855);
  expect(traceImage(blank).paths).toEqual([]);
  expect(() => traceImage({ ...hidden, width: 15 })).toThrow(RangeError);
});

it("tapers to the exact visible distance and shares paths between canvas and SVG", () => {
  const trace = { width: 96, height: 96, paths: [[[0, 10, 2], [80, 10, 2]], [[0, 35, 1], [20, 35, 1]]] };
  const options = { weight: 2, progress: 0.4, color: "#333" };
  const commands = [], point = (name) => (...args) => commands.push(name + args.map((x) => Math.round(100 * x) / 100).join(" "));
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, beginPath: noop, fill: noop, closePath: point("Z"),
    moveTo: point("M"), lineTo: point("L"), quadraticCurveTo: point("Q"),
  };
  drawTrace(ctx, trace, options);
  expect(commands).toContain("M0 10");
  expect(commands).toContain("L40 10");
  expect(ctx.fillStyle).toBe(options.color);
  expect(traceSvg(trace, options)).toContain('<path d="' + commands.join("") + '"/>');
  expect(traceSvg(trace, { progress: 0 })).not.toContain("<path");
  expect(traceSvg(trace, { weight: 0 })).not.toContain("<path");
  expect(traceSvg(trace).match(/<path/g)).toHaveLength(2);
  expect(() => traceSvg(trace, { color: '" onload="alert()' })).toThrow(TypeError);
});

it("reuses the frame buffers without carrying ink between shots or across resizes", () => {
  const trace = createTracer();
  const art = frame((x, y) => [x * 11 % 256, y * 15 % 256, 80, 255]);
  const blank = frame(() => [0, 0, 0, 0]);
  const original = trace(art);
  expect(original.paths.length).toBeGreaterThan(1);
  for (const src of [blank, art, { ...art, width: 48, height: 192 }, blank, art]) {
    expect(trace(src)).toEqual(traceImage(src));
  }
  expect(original).toEqual(traceImage(art));
  expect(() => trace({ ...art, width: 999 })).toThrow(RangeError);
});
