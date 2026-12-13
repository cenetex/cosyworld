import { player } from "./black-pond/studio-stage.mjs";
import { program } from "./black-pond/light.mjs";
import { greekModels, greekCast } from "./greek-models.mjs";

export function createGreekRenderer(stage, reduced) {
  const scratch = document.createElement("canvas");
  const height = 600,
    width = 400;
  scratch.width = width;
  scratch.height = height;
  const gl = scratch.getContext("webgl2", {
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!gl) throw Error("WebGL 2 unavailable");
  let u,
    frame = 0,
    last = 0,
    ready = false,
    latest = [];
  const active = new Map();
  const load = greekModels();
  function setup() {
    u = program(gl);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1i(u.room, 2);
    gl.uniform4f(u.effect, 0, -1, 1, 1);
    gl.uniform3f(u.lamp, 0, 1, 1);
    gl.uniform1f(u.lit, 0);
    gl.uniform1f(u.anime, 1);

    ready = true;
  }
  setup();
  const remove = (figure) => {
    const slot = active.get(figure);
    if (!slot) return;
    slot.request.abort();
    slot.canvas.remove();
    slot.actor3d?.model.dispose();
    active.delete(figure);
  };
  const clear = () => {
    cancelAnimationFrame(frame);
    frame = last = 0;
    for (const figure of active.keys()) remove(figure);
  };
  scratch.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ready = false;
    clear();
  });
  scratch.addEventListener("webglcontextrestored", () => {
    setup();
    show(latest);
  });
  const settings = document.getElementById("settings-screen");
  if (settings) {
    new MutationObserver(tick).observe(settings, {
      attributes: true,
      attributeFilter: ["open"],
    });
  }
  function tick() {
    if (!settings?.open && !frame && ready && active.size && !document.hidden)
      frame = requestAnimationFrame(draw);
  }
  function valid({ figure, actor, image }) {
    return (
      figure.isConnected &&
      image.dataset.source === actor.cutout &&
      figure.dataset.avatar === actor.id &&
      !figure.dataset.combatArt &&
      figure.getAttribute("aria-hidden") !== "true" &&
      !image.dataset.shade &&
      !stage.hasAttribute("data-blind") &&
      stage.dataset.placeCovered !== "true" &&
      stage.dataset.combat !== "true"
    );
  }
  function draw(now) {
    frame = 0;
    if (settings?.open || document.hidden || !ready) return;
    if (last && now - last < 1000 / 24 && !reduced.matches) {
      tick();
      return;
    }
    const dt =
      last && now - last < 300 && !reduced.matches ? (now - last) / 1000 : 0;
    last = now;
    gl.uniform1f(u.dusk, stage.dataset.timeOfDay === "night" ? 0.83 : 0.18);
    for (const [figure, slot] of active) {
      if (!valid(slot)) {
        remove(figure);
        continue;
      }
      if (!slot.actor3d || (slot.canvas.isConnected && figure.dataset.shoreModel)) continue;
      try {
        const { actor3d, actor, canvas, ctx } = slot;
        const speaking = actor.pose === "speak";
        const detail = speaking || actor.depth === "foreground";
        slot.time += dt;
        const moving = !reduced.matches;
        const angle = actor.facing === "right" ? 0.16 : -1.14;
        const walk = moving && actor.pose === "walk" && slot.time < 0.89;
        const { offset, model } = actor3d.pose({
          time: slot.time,
          ensemble: true,
          anime: detail,
          dt,
          angle,
          walk,
          perform: speaking && moving,
          lamp: false,
          moving,
          wind: detail,
          detail,
        });
        const scale = 0.957 / Math.max(model.framing.height, 1.9);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform4f(u.view, scale, width / height, 0.5, 0.995);
        gl.uniform1f(u.turn, angle);
        gl.uniform1i(u.quality, detail ? 2 : 1);
        gl.uniform4fv(u.hem, offset);
        gl.uniformMatrix4fv(u.bones, false, model.skin);
        model.draw(u.part, false);
        if (gl.isContextLost()) return;
        ctx.drawImage(scratch, 0, 0);
        if (!canvas.isConnected) slot.image.parentElement.append(canvas);
      } catch {
        remove(figure);
      }
    }
    if (!reduced.matches) tick();
  }
  async function mount(slot) {
    const { actor, request, figure } = slot;
    try {
      const data = greekCast[actor.id]
        ? await load(actor.id, request.signal)
        : await traveller(actor.id, request.signal);
      if (request.signal.aborted) return;
      if (!valid(slot)) {
        remove(figure);
        return;
      }
      slot.actor3d = player(gl, actor, data);
      tick();
    } catch {
      if (!request.signal.aborted) remove(figure);
    }
  }
  async function traveller(id, signal) {
    const response = await fetch(
      new URL("./assets/black-pond/" + id + ".glb", import.meta.url),
      { signal },
    );
    if (!response.ok) throw Error("Missing traveller");
    return response.arrayBuffer();
  }
  function show(entries) {
    latest = entries;
    if (!ready) return;
    if (!entries.length) {
      clear();
      return;
    }
    for (const figure of active.keys())
      if (!entries.some((e) => e.figure === figure)) remove(figure);
    for (const entry of entries) {
      const slot = active.get(entry.figure);
      if (
        slot &&
        slot.actor.id === entry.actor.id &&
        slot.image === entry.image
      ) {
        if (slot.actor.pose !== entry.actor.pose && entry.actor.pose === "walk")
          slot.time = 0;
        slot.actor = entry.actor;
        continue;
      }
      if (slot) remove(entry.figure);
      const canvas = document.createElement("canvas");
      canvas.className = "greek-model";
      canvas.width = width;
      canvas.height = height;
      canvas.setAttribute("aria-hidden", "true");
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.globalCompositeOperation = "copy";
      const next = {
        ...entry,
        request: new AbortController(),
        time: 0,
        canvas,
        ctx,
      };
      active.set(entry.figure, next);
      void mount(next);
    }
    tick();
  }
  reduced.addEventListener("change", tick);
  document.addEventListener("visibilitychange", () => {
    last = 0;
    tick();
  });
  return { show };
}
