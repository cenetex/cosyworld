import { createCast } from "./anime-cast.mjs";
import { createSets } from "./anime-sets.mjs";
import { atmosphere, grade, caption } from "./anime-effects.mjs";
import { project, direct } from "./anime-story.mjs";
import {
  createTracer,
  traceImage,
  drawTrace,
  traceSvg,
} from "./anime-trace.mjs";
export { generate, project, direct, frameCount, fps } from "./anime-story.mjs";
export { createTracer, traceImage, drawTrace, traceSvg };

function capture(source, resolution, buffer) {
  const w = Math.max(1, Math.min(source.width, Math.round(resolution)));
  const h = Math.max(1, Math.round((source.height * w) / source.width));
  if (buffer.width !== w) buffer.width = w;
  if (buffer.height !== h) buffer.height = h;
  const ctx = buffer.getContext("2d", { willReadFrequently: true });
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(source, 0, 0, w, h);
}

function contours(buffer, detail, trace) {
  const ctx = buffer.getContext("2d", { willReadFrequently: true });
  const pixels = ctx.getImageData(0, 0, buffer.width, buffer.height);
  return trace(pixels, { detail });
}

export function scan(source, detail = 0.52, resolution = 1280) {
  const buffer = document.createElement("canvas");
  capture(source, resolution, buffer);
  return contours(buffer, detail, traceImage);
}

export function drawLines(
  ctx,
  paths,
  { weight = 1, progress = 1, overlay = false, color = "#281932" } = {},
) {
  const { width, height } = ctx.canvas;
  ctx.save();
  if (!overlay) {
    ctx.fillStyle = "#fcf6e8";
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.47;
  }
  ctx.scale(width / paths.width, height / paths.height);
  drawTrace(ctx, paths, { weight, progress, color });
  ctx.restore();
}

export function createEngine(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const cast = createCast(),
    backdrop = createSets();
  const buffer = document.createElement("canvas");
  let trace = createTracer();
  let film,
    revision = 0,
    closed = false;
  async function prepare(data) {
    if (closed) throw Error("Engine closed");
    const next = project(data);
    const id = ++revision;
    await cast.prepare([next.lead, next.partner]);
    if (id !== revision || closed) return false;
    film = next;
    return true;
  }

  function render(
    frame,
    { style = "anime", weight = 1, detail = 0.47, captions = true } = {},
  ) {
    if (!film || closed) throw Error("Prepare a film first");
    const s = direct(film, frame);
    const { width, height } = canvas;
    ctx.save();
    try {
      backdrop(ctx, { ...s, width, height });
      atmosphere(ctx, s, width, height, false);
      const backends = s.actors.map((a) =>
        cast.draw(ctx, {
          ...a,
          width,
          height,
          weight,
          finish: style === "color" ? "drawn" : "trace",
        }),
      );
      atmosphere(ctx, s, width, height, true);
      grade(ctx, s, width, height);
      capture(canvas, 1280, buffer);
      let paths;
      if (style === "ink" || style === "anime") {
        paths = contours(buffer, detail, trace);
        const overlay = style === "anime";
        drawLines(ctx, paths, {
          weight: overlay ? weight * 0.67 : weight,
          overlay,
        });
      }
      if (captions) caption(ctx, s.subtitle, width, height);
      return { ...s, backends, paths, strokes: paths?.paths.length ?? 0 };
    } finally {
      ctx.restore();
    }
  }
  function dispose() {
    if (closed) return;
    closed = true;
    revision++;
    film = null;
    trace = null;
    cast.dispose();
    buffer.width = buffer.height = 1;
  }
  function snapshot() {
    if (closed || !film) throw Error("Prepare a film first");
    const copy = document.createElement("canvas");
    capture(buffer, buffer.width, copy);
    return copy;
  }
  return { prepare, render, snapshot, dispose };
}
