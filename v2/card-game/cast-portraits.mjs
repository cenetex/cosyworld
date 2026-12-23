import { playable, pondRig } from "./shore-route.mjs";
import { greekCast, greekVariants } from "./greek-models.mjs";
import { modelFamily } from "./stage-cast.mjs";
import { voidSeed } from "./void-models.mjs";
import { storyPortrait } from "./greek-stage.mjs";
import { wornAccessories } from "./shore-accessories.mjs";

const sources = new WeakMap();
const tiles = new Map(), retryAt = new Map();
const WIDTH = 540, HEIGHT = 810;
let subjects = [], active = new Map(), scheduled = false, busy = false;
let scratch, shared, target, release;

export function shareModel(figure, role, bytes) {
  if (figure && sources.get(figure)?.bytes !== bytes) {
    sources.set(figure, { role, bytes });
    retryAt.clear();
    refresh();
  }
}

export function unshareModel(figure) {
  if (figure && sources.delete(figure)) refresh();
}

export function portraitPose(role, asleep) {
  const turn = asleep ? -.12 : playable(role) ? .42 :
    role === "fate-death" ? -1.6 : role === "greek-rhapsode" ? -1.38 :
    role === "fate-blind" ? -1.17 : -.09;
  return {
    name: asleep ? "Sleep" : "Ground Idle", time: 0, now: 0, reduced: true,
    framing: "portrait", turn, lamp: false, lit: false, night: false,
  };
}

export function castPortraits(models, hidden, place) {
  subjects = [];
  if (!hidden) for (const { actor, figure, state } of models) {
    const { id, role = id, rest } = actor;
    if (state.drawn || state.combat || actor.anchored || rest === "Repose" ||
        actor.presence !== "present" || actor.movement?.kind === "leave" || storyPortrait(actor)) continue;
    if (!pondRig(role) && !Object.hasOwn(greekCast, role) && !Object.hasOwn(greekVariants, role) && !modelFamily(role) && voidSeed(role) == null) continue;
    const asleep = rest === "Sleep";
    const shade = Boolean(state.shade), { fates } = state;
    const worn = wornAccessories(role, fates, true);
    const key = role + (asleep ? "/rest" : "") + (shade ? "/shade" : "") + (place === "greek-harbor" ? "/quay" : "") + worn.map(name => "/" + name).join("");
    subjects.push({ figure, key, id, role, asleep, shade, place, fates });
  }
  refresh();
}

function refresh() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    const hand = document.getElementById("hand");
    const speaker = document.getElementById("speaker-portrait");
    const next = new Map();
    for (const subject of subjects) {
      const { id, figure, role, asleep } = subject;
      if (!figure.isConnected || figure.getAttribute("aria-hidden") === "true") continue;
      if (sources.get(figure)?.role !== role) continue;
      if (speaker?.dataset.entity === id && speaker.dataset.kind === "avatar")
        next.set(speaker, subject);
      const card = hand?.querySelector('.card.avatar[data-card="' + id + '"][data-unrevealed="false"][data-locked="false"]:not([data-sight])');
      if (!card || card.hidden || card.dataset.sleeping !== String(asleep)) continue;
      const art = card.querySelector(".art");
      if (!art) continue;
      next.set(art, subject);
    }
    for (const [host, old] of active) if (next.get(host)?.key !== old.key) {
      host.querySelector("canvas[data-cast-bust]")?.remove();
      host.removeAttribute("data-portrait-missing");
      host.removeAttribute("data-portrait-ready");
    }
    active = next;
    for (const [host, subject] of active) {
      if (host.querySelector("canvas[data-cast-bust]")) continue;
      const tile = tiles.get(subject.key);
      if (tile) display(host, subject, tile);
      else if (!(retryAt.get(subject.key)?.at > performance.now())) host.setAttribute("data-portrait-missing", "");
    }
    schedule();
  });
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function display(host, subject, tile) {
  const canvas = makeCanvas(tile.width, tile.height);
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.castBust = subject.role;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(tile, 0, 0);
  host.append(canvas);
  host.removeAttribute("data-portrait-missing");
  host.setAttribute("data-portrait-ready", "");
}

function schedule() {
  if (busy || document.hidden) return;
  for (const [host, subject] of active) {
    const source = sources.get(subject.figure);
    if ((shared ?? scratch)?.isContextLost() || source?.role !== subject.role || !host.hasAttribute("data-portrait-missing") || tiles.has(subject.key)) continue;
    busy = true;
    requestAnimationFrame(async () => {
      try {
        if (document.hidden || active.get(host)?.key !== subject.key) return;
        const tile = await render(subject, source.bytes);
        tiles.set(subject.key, tile);
        retryAt.delete(subject.key);
        for (const [target, current] of active)
          if (current.key === subject.key && target.isConnected && target.hasAttribute("data-portrait-missing"))
            display(target, current, tile);
      } catch {
        const tries = (retryAt.get(subject.key)?.tries ?? 0) + 1, wait = 1000 * 2 ** Math.min(tries, 6);
        retryAt.set(subject.key, { tries, at: performance.now() + wait });
        setTimeout(refresh, wait);
        for (const [target, current] of active)
          if (current.key === subject.key) target.removeAttribute("data-portrait-missing");
      } finally {
        busy = false;
        if (tiles.size > 16) tiles.delete(tiles.keys().next().value);
        schedule();
      }
    });
    return;
  }
}

async function render({ role, asleep, shade, place, fates }, bytes) {
  const { createPortrait } = await import("./shore-actor-render.mjs");
  const gl = shared ?? scratchContext();
  if (gl.isContextLost()) throw Error("Portrait context lost");
  const frame = shared && offscreen(gl);
  const draw = await createPortrait(gl, role, bytes, undefined, frame);
  if (frame && (shared !== gl || target !== frame)) {
    draw.dispose();
    throw Error("Portrait context changed");
  }
  const restore = frame && bindFrame(gl, frame);
  try {
    draw({ ...portraitPose(role, asleep), place, shade, fates });
    if (gl.isContextLost() || gl.getError()) throw Error("Portrait unavailable");
    const tile = makeCanvas(320, 480);
    const ctx = tile.getContext("2d");
    const wash = ctx.createRadialGradient(140, 230, 24, 145, 240, 300);
    wash.addColorStop(0, "#26365d");
    wash.addColorStop(1, "#08112b");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, tile.width, tile.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(frame ? readBack(gl, frame) : gl.canvas, 0, 0, tile.width, tile.height);
    return tile;
  } finally {
    restore?.();
    draw.dispose();
  }
}

function scratchContext() {
  if (scratch) return scratch;
  const canvas = makeCanvas(WIDTH, HEIGHT);
  scratch = canvas.getContext("webgl2", { alpha: true, antialias: false });
  if (!scratch) throw Error("Portrait rendering requires WebGL 2");
  canvas.addEventListener("webglcontextlost", event => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    retryAt.clear();
    refresh();
  });
  return scratch;
}

export function shareContext(next = null) {
  if (next === shared) return;
  release?.abort();
  dropTarget();
  shared = next;
  release = shared && new AbortController();
  const signal = release?.signal;
  shared?.canvas?.addEventListener?.("webglcontextlost", () => { target = null; }, { signal });
  shared?.canvas?.addEventListener?.("webglcontextrestored", () => {
    retryAt.clear();
    refresh();
  }, { signal });
  retryAt.clear();
  if (subjects.length) refresh();
}

function dropTarget() {
  if (target && shared && !shared.isContextLost()) {
    shared.deleteFramebuffer(target.framebuffer);
    shared.deleteTexture(target.color);
    shared.deleteRenderbuffer(target.depth);
  }
  target = null;
}

function offscreen(gl) {
  if (target && gl.isFramebuffer(target.framebuffer)) return target;
  target = {
    width: WIDTH, height: HEIGHT, framebuffer: gl.createFramebuffer(),
    color: gl.createTexture(), depth: gl.createRenderbuffer(),
  };
  const texture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const renderbuffer = gl.getParameter(gl.RENDERBUFFER_BINDING);
  const restore = bindFrame(gl, null);
  try {
    gl.bindTexture(gl.TEXTURE_2D, target.color);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDTH, HEIGHT);
    gl.bindRenderbuffer(gl.RENDERBUFFER, target.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, WIDTH, HEIGHT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.color, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, target.depth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      dropTarget();
      throw Error("Portrait framebuffer incomplete");
    }
    return target;
  } finally {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
    restore();
  }
}

function bindFrame(gl, frame) {
  const draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  const viewport = gl.getParameter(gl.VIEWPORT), scissor = gl.getParameter(gl.SCISSOR_BOX);
  const depthMask = gl.getParameter(gl.DEPTH_WRITEMASK), depthFunc = gl.getParameter(gl.DEPTH_FUNC);
  const clearDepth = gl.getParameter(gl.DEPTH_CLEAR_VALUE), colorMask = gl.getParameter(gl.COLOR_WRITEMASK);
  const activeUnit = gl.getParameter(gl.ACTIVE_TEXTURE), clearColor = gl.getParameter(gl.COLOR_CLEAR_VALUE);
  const blend = [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map(p => gl.getParameter(p));
  const flags = [gl.SCISSOR_TEST, gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.STENCIL_TEST].map(flag => [flag, gl.isEnabled(flag)]);
  const vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING), unpack = gl.getParameter(gl.UNPACK_ALIGNMENT);
  gl.bindVertexArray(null);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  if (frame) {
    for (const flag of [gl.SCISSOR_TEST, gl.CULL_FACE, gl.BLEND, gl.STENCIL_TEST]) gl.disable(flag);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    gl.colorMask(true, true, true, true);
    for (const unit of [0, 4, 5, 6, 7]) gl.bindSampler(unit, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame.framebuffer);
    gl.viewport(0, 0, frame.width, frame.height);
  }
  return () => {
    if (gl.isContextLost()) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
    gl.viewport(...viewport);
    gl.scissor(...scissor);
    if (depthMask !== null) gl.depthMask(depthMask);
    if (depthFunc !== null) gl.depthFunc(depthFunc);
    if (clearDepth !== null) gl.clearDepth(clearDepth);
    if (colorMask) gl.colorMask(...colorMask);
    if (clearColor) gl.clearColor(...clearColor);
    if (blend.every(v => v !== null && v !== undefined)) gl.blendFuncSeparate(...blend);
    if (activeUnit !== null) gl.activeTexture(activeUnit);
    for (const [flag, on] of flags) on ? gl.enable(flag) : gl.disable(flag);
    gl.bindVertexArray(vao && gl.isVertexArray(vao) ? vao : null);
    if (unpack !== null) gl.pixelStorei(gl.UNPACK_ALIGNMENT, unpack);
    gl.useProgram(null);
  };
}

function readBack(gl, { framebuffer, width, height }) {
  const pixels = new Uint8Array(width * height * 4);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext("2d"), image = ctx.createImageData(width, height), row = width * 4;
  for (let y = 0; y < height; y++) for (let x = 0; x < row; x += 4) {
    const from = (height - 1 - y) * row + x, to = y * row + x, alpha = pixels[from + 3];
    for (let c = 0; c < 3; c++) image.data[to + c] = alpha && pixels[from + c] * 255 / alpha;
    image.data[to + 3] = alpha;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

if (typeof document !== "undefined") document.addEventListener("visibilitychange", schedule);
