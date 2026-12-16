import { shareModel, unshareModel } from "./cast-portraits.mjs";
import { sculpted, mountFigure } from "./black-pond/ink/stage-figures.mjs";
import { expressionTrack } from "./live-expression.mjs";
import { stagePalette } from "./stage-light-view.mjs";
import { inkStage } from "./black-pond/ink/pond-stage.mjs";
import { player } from "./black-pond/studio-stage.mjs";
import { setupInk, bindInk } from "./black-pond/ink/rig.mjs";
import { collections, guest } from "./black-pond/ink/cast.mjs";
import { loadCast, modelFamily, stageRecipe } from "./stage-cast.mjs";
import { voidModels, voidSeed } from "./void-models.mjs";
import { greekModels, greekCast } from "./greek-models.mjs";
import { liveCue } from "./greek-stage.mjs";
const recipes = new Map(
  [...collections.pond, ...collections.greek, ...collections.spirits].map(
    (recipe) => [recipe.id, recipe],
  ),
);

export function createGreekRenderer(stage, reduced, live = () => null) {
  const renderStage = inkStage(stage, reduced, () => stagePalette(stage));
  let actors;
  return {
    show(entries, place) {
      if (entries.length) actors ??= createCast(stage, reduced, live);
      actors?.show(entries);
      renderStage(place);
    },
  };
}

function createCast(stage, reduced, live) {
  const scratch = document.createElement("canvas");
  let height = 600, width = 400;
  let device = setupInk(scratch);
  const { gl } = device;
  let frame = 0,
    last = 0,
    ready = true,
    latest = [];
  const active = new Map();
  const load = greekModels();
  const loadVoid = voidModels();
  const remove = (figure) => {
    const slot = active.get(figure);
    if (!slot) return;
    slot.request.abort();
    const still = figure.dataset.removing && figure.hasAttribute("data-shore-extra");
    if (still) slot.canvas.dataset.shoreStill = "";
    else slot.canvas.remove();
    slot.actor3d?.dispose();
    if (!still) {
      unshareModel(figure);
      figure.style.removeProperty("--ink-x");
      figure.style.removeProperty("--ink-y");
      figure.style.removeProperty("--sculpture-floor");
    }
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
    device = setupInk(scratch);
    ready = true;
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
      (actor.anchored ? image.dataset.resident : figure.dataset.avatar) === actor.id &&
      !figure.dataset.combatArt &&
      figure.getAttribute("aria-hidden") !== "true" &&
      (!stage.hasAttribute("data-sleep") || (actor.rest && figure.hasAttribute("data-dreamer")) ||
        stage.matches('[data-shore]:is([data-sleep="dim"], [data-sleep="lift"])')) &&
      !stage.hasAttribute("data-blind") &&
      stage.dataset.placeCovered !== "true" &&
      stage.dataset.combat !== "true"
    );
  }
  function draw(now) {
    frame = 0;
    if (settings?.open || document.hidden || !ready || stage.hasAttribute("data-transforming")) return;
    if (last && now - last < 1000 / 24 && !reduced.matches) {
      tick();
      return;
    }
    const dt =
      last && now - last < 300 && !reduced.matches ? (now - last) / 1000 : 0;
    last = now;
    const palette = stagePalette(stage);
    height = stage.matches('[data-card-shot]:not([data-shore]):has([data-card-subject])') ? 1020 : 600;
    width = height * 2 / 3;
    for (const [figure, slot] of active) {
      if (!valid(slot)) {
        remove(figure);
        continue;
      }
      if (
        !slot.actor3d ||
        (slot.canvas.isConnected && figure.dataset.shoreModel)
      )
        continue;
      try {
        const { actor3d, actor, canvas, ctx } = slot;
        if (canvas.height !== height) {
          canvas.width = Math.round(width * slot.aspect);
          canvas.height = height;
          ctx.globalCompositeOperation = "copy";
        }
        const perf = live();
        const cue = perf ? liveCue(perf, actor.id, false, actor.pose === "listen" && !!actor.gazeTargetId)
          : { expression: actor.pose === "speak" ? "speak" : actor.pose === "listen" && actor.gazeTargetId ? "listen" : null };
        const speaking = cue.expression === "speak";
        slot.time += dt;
        const moving =
          !reduced.matches && actor.pose === "walk" && slot.time < 0.89;
        const { prop, lit } = slot.state;
        const spirit = canvas.dataset.kind === "spirit";
        const lamp =
          prop === "lamp" &&
          !spirit && canvas.dataset.kind !== "sculpture" &&
          (canvas.hasAttribute("data-lamp") ||
            !figure.querySelector(".portrait-held-item")?.getAnimations()
              .some((a) => a.id === "stage-give"));
        const grip = actor3d.draw({
          time: slot.time,
          dt,
          moving,
          speaking,
          listening: actor.pose === "listen" && !!actor.gazeTargetId,
          expression: cue.expression,
          mood: cue.mood,
          palette,
          night: palette.night,
          walk: moving ? slot.time : null,
          motion: !reduced.matches,
          facing: actor.facing,
          pitch: (slot.state.mood === "happy" ? 0.08 : slot.state.mood === "sad" ? -0.15 : 0)
            - (actor.id === "ada" ? 0 : 0.11),
          prop,
          lit,
          lamp,
          width: canvas.width,
          height,
          weight: 1.12,
          finish: "trace",
          pencil: false,
          shot: "wide",
        });
        canvas.toggleAttribute("data-lamp", lamp);
        if (grip && (prop || spirit)) {
          figure.style.setProperty("--ink-x", (50 + (grip[0] - .5) * 100 * canvas.width / width) + "%");
          figure.style.setProperty("--ink-y", grip[1] * 100 + "%");
        }
        if (gl.isContextLost()) return;
        ctx.drawImage(scratch, 0, 0);
        canvas.style.opacity = slot.state.shade ? ".62" : "";
        if (!canvas.isConnected) slot.image.parentElement.append(canvas);
      } catch {
        remove(figure);
      }
    }
    if (!reduced.matches) tick();
  }
  function human(actor, recipe, buffer) {
    const { rig, ink } = bindInk(device, recipe, (inspect) =>
      player(gl, actor, buffer, inspect),
    );
    const { u, brush } = device;
    const expressionAt = expressionTrack(actor.id);
    return {
      count: ink.count,
      dispose() {
        ink.dispose();
        rig.model.dispose();
      },
      draw(s) {
        const width = s.width;
        const angle = s.facing === "right" ? 0.16 : -1.14;
        const { offset, model, light } = rig.pose({
          ...s,
          angle,
          moving: s.motion,
          ensemble: true,
          anime: true,
          reaction: s.motion && !s.moving
            ? expressionAt(s.time, s.expression, s.facing, undefined, s.mood)
            : null,
          walk: s.walk !== null,
          perform: s.speaking && s.motion,
          lamp: Boolean(s.prop),
          wind: true,
          detail: true,
        });
        const scale = 0.957 / Math.max(model.framing.height, 1.9);
        const center = s.facing === "right" && recipe.details.includes("hood") ? 0.55 : 0.5;
        const floor = 0.982;
        brush.begin(width, height);
        gl.uniform1f(u.time, s.time);
        gl.uniform1i(u.quality, 2);
        gl.uniform1f(u.dusk, s.palette.dusk);
        gl.uniform4f(u.view, scale, width / height, center, floor);
        gl.uniform4f(u.propView, scale, angle, center, floor);
        gl.uniform1f(u.turn, angle);
        gl.uniform3fv(u.lamp, light);
        gl.uniform1f(u.lit, s.lamp && s.lit ? 1 : 0);
        gl.uniform4fv(u.hem, offset);
        gl.uniformMatrix4fv(u.bones, false, model.skin);
        model.draw(u.part, s.lamp);
        ink.capture(u.part);
        const footprint = [center, 1 - floor, (0.15 * height) / width, 0.045];
        brush.finish(1, s.weight, footprint);
        ink.draw(
          { ...s, here: s.lamp, glow: s.palette.glow, blink: model.blink },
          scale * height,
          height,
        );
        return [
          center + (light[0] * scale * height) / width,
          floor -
            (light[1] + (s.lamp ? 0.082 : 0.273) - 0.058 * light[2]) * scale,
        ];
      },
    };
  }
  async function mount(slot) {
    const { actor, request, figure } = slot;
    try {
      const { id } = actor;
      const seed = voidSeed(id);
      const role = actor.role ?? id;
      const family = modelFamily(role);
      const recipe = recipes.get(id) ?? stageRecipe(role);
      const special = recipe?.spirit;
      if (sculpted(role)) {
        if (!valid(slot)) return remove(figure);
        slot.actor3d = mountFigure(device, actor);
        figure.style.setProperty("--sculpture-floor", slot.actor3d.floor * 100 + "%");
        slot.canvas.dataset.kind = "sculpture";
        slot.canvas.dataset.paths = String(slot.actor3d.count);
        if (actor.rest) slot.canvas.dataset.rest = actor.rest;
        tick();
        return;
      }
      if (!recipe && seed == null) {
        remove(figure);
        return;
      }
      const kind = family ? family.toLowerCase() : special
        ? "spirit"
        : seed != null
          ? "void"
          : greekCast[id]
            ? "greek"
            : "traveller";
      const data =
        family ? await loadCast(role, request.signal) : kind === "void"
          ? await loadVoid(id, request.signal)
          : kind === "greek"
            ? await load(role, request.signal)
            : await traveller(special ? "cast/" + special : id, request.signal);
      if (request.signal.aborted) return;
      if (!valid(slot)) {
        remove(figure);
        return;
      }
      let drawable;
      if (actor.rest) {
        const { createPortrait } = await import("./shore-actor-render.mjs");
        if (request.signal.aborted) return;
        const render = await createPortrait(gl, role, data);
        drawable = {
          count: render.count, dispose: render.dispose,
          draw({ time, motion, facing, palette, width }) {
            const angle = actor.rest === "Repose" ? .15 : .4;
            if (scratch.width !== width) scratch.width = width;
            if (scratch.height !== height) scratch.height = height;
            render({ name: actor.rest, time, now: time * 1000, reduced: !motion,
              turn: facing === "left" ? -angle : angle, getPalette: () => palette, lamp: false, lit: false });
          },
        };
      } else if (special) {
        const { spirit } = await import("./black-pond/ink/spirits.mjs");
        if (request.signal.aborted) return;
        drawable = await spirit(gl, id, data, device.bind);
      } else drawable = human(actor, seed == null ? recipe : guest(seed), data);
      if (request.signal.aborted || !valid(slot)) {
        drawable.dispose();
        if (!request.signal.aborted) remove(figure);
        return;
      }
      if (!special) shareModel(figure, role, data);
      slot.actor3d = drawable;
      slot.canvas.dataset.kind = kind;
      if (actor.rest) slot.canvas.dataset.rest = actor.rest;
      slot.canvas.dataset.paths = String(drawable.count);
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
        slot.actor.role === entry.actor.role && slot.actor.rest === entry.actor.rest &&
        slot.image === entry.image
      ) {
        if (slot.actor.pose !== entry.actor.pose && entry.actor.pose === "walk")
          slot.time = 0;
        if (slot.state.prop !== entry.state.prop) last = 0;
        slot.actor = entry.actor;
        slot.state = entry.state;
        continue;
      }
      if (slot) remove(entry.figure);
      const canvas = document.createElement("canvas");
      canvas.className = "greek-model";
      const { id, rest, role } = entry.actor;
      const wide = rest || sculpted(id) || id === "hoppycat-penny-vellum" ||
        ["Fate", "Solar"].includes(modelFamily(role ?? id));
      const aspect = wide ? 1.6 : 1;
      canvas.width = Math.round(width * aspect);
      if (entry.actor.anchored) {
        canvas.dataset.anchored = entry.actor.id;
        canvas.style.setProperty("--sprite-left",entry.image.style.getPropertyValue("--sprite-left"));
        canvas.style.setProperty("--sprite-top",entry.image.style.getPropertyValue("--sprite-top"));
      } else if (canvas.width !== width) {
        canvas.style.width = (canvas.width / width * 100) + "%";
        canvas.style.left = (50 - canvas.width / width * 50) + "%";
      }
      canvas.height = height;
      canvas.setAttribute("aria-hidden", "true");
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.globalCompositeOperation = "copy";
      const next = {
        ...entry,
        aspect,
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
