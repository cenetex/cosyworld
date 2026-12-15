import { playable, pondRig } from "./shore-route.mjs";
import { greekCast, greekVariants } from "./greek-models.mjs";
import { modelFamily } from "./stage-cast.mjs";
import { voidSeed } from "./void-models.mjs";
import { storyPortrait } from "./greek-stage.mjs";

const sources = new WeakMap();
const tiles = new Map(), retryAt = new Map();
let subjects = [], active = new Map(), scheduled = false, busy = false, gl;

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
    const shade = Boolean(state.shade);
    const key = role + (asleep ? "/rest" : "") + (shade ? "/shade" : "") + (place === "greek-harbor" ? "/quay" : "");
    subjects.push({ figure, key, id, role, asleep, shade, place });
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

function display(host, subject, tile) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.castBust = subject.role;
  canvas.width = tile.width;
  canvas.height = tile.height;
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
    if (gl?.isContextLost() || source?.role !== subject.role || !host.hasAttribute("data-portrait-missing") || tiles.has(subject.key)) continue;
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

async function render({ role, asleep, shade, place }, bytes) {
  const { createPortrait } = await import("./shore-actor-render.mjs");
  if (!gl) {
    const scratch = document.createElement("canvas");
    scratch.width = 540;
    scratch.height = 810;
    gl = scratch.getContext("webgl2", { alpha: true, antialias: false });
    if (!gl) throw Error("Portrait rendering requires WebGL 2");
    scratch.addEventListener("webglcontextlost", event => event.preventDefault());
    scratch.addEventListener("webglcontextrestored", () => {
      retryAt.clear();
      refresh();
    });
  }
  if (gl.isContextLost()) throw Error("Portrait context lost");
  const draw = await createPortrait(gl, role, bytes);
  try {
    draw({ ...portraitPose(role, asleep), place, shade });
    if (gl.isContextLost() || gl.getError()) throw Error("Portrait unavailable");
    const tile = document.createElement("canvas");
    tile.width = 320;
    tile.height = 480;
    const ctx = tile.getContext("2d");
    const wash = ctx.createRadialGradient(140, 230, 24, 145, 240, 300);
    wash.addColorStop(0, "#26365d");
    wash.addColorStop(1, "#08112b");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, tile.width, tile.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(gl.canvas, 0, 0, tile.width, tile.height);
    return tile;
  } finally {
    draw.dispose();
  }
}

if (typeof document !== "undefined") document.addEventListener("visibilitychange", schedule);
