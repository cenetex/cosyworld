import { fixedCamera, dolly, stillLife } from "./pond-camera.mjs";
import { pondRoom } from "./pond-scene.mjs";

import { realmCamera } from "./realm-camera.mjs";
import { greekWorld } from "./greek-world.mjs";
import { voidWorld } from "./void-world.mjs";
import { hasRelic } from "./relics.mjs";

export function inkStage(stage, reduced) {
  const canvas = document.createElement("canvas");
  const previous = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d", { alpha: false });
  let room,
    state,
    identity,
    shot,
    frame = 0,
    start = 0,
    last = 0,
    failed = false,
    move;
  const observer = new ResizeObserver(schedule);
  const veil = stage.querySelector("#travel");
  if (veil)
    new MutationObserver(schedule).observe(veil, {
      attributeFilter: ["class"],
    });
  function clean() {
    canvas.remove();
    observer.disconnect();
    stage.querySelectorAll("[data-ink-prop]").forEach((el) => el.remove());
    cancelAnimationFrame(frame);
    frame = start = last = 0;
    shot = state = null;
    previous.width = 0;
  }
  function lost() {
    clean();
    room?.dispose();
    room = null;
    failed = true;
  }
  function props() {
    for (const el of stage.querySelectorAll("#floor-items .floor-item, #cast .portrait-held-item")) {
      const id = el.dataset.item;
      let icon = el.querySelector("[data-ink-prop]");
      const integrated = state.travel && id === "lamp" && el.closest("#cast");
      if (
        integrated ||
        el.querySelector("img")?.src.includes("/card-game/art/") ||
        (!Object.hasOwn(stillLife, id) && id !== "bell" && !hasRelic(id)) ||
        el.dataset.covered !== "false"
      ) {
        icon?.remove();
        continue;
      }
      const glow = Number(el.dataset.lit !== "false");
      const key = id + glow;
      if (icon?.dataset.inkProp === key) continue;
      if (!icon) {
        icon = document.createElement("canvas");
        icon.setAttribute("aria-hidden", "true");
        icon.width = icon.height = 256;
        el.append(icon);
      }
      icon.dataset.inkProp = key;
      const ink = icon.getContext("2d");
      ink.globalCompositeOperation = "copy";
      const preview = room.item(id, { glow });
      const [x, y] = preview.grip;
      el.style.setProperty("--ink-grip", `${-100 * x}%, ${-100 * y}%`);
      ink.drawImage(preview, 0, 0);
    }
  }
  function draw(now) {
    frame = 0;
    if (!state || document.hidden) return;
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    try {
      const { id, region, night, painting, seed, scenery } = state;
      const identityNow = region ? "realms" : [seed, state.station, state.back].join("/");
      if (identity !== identityNow) {
        room?.dispose();
        room = pondRoom(state, lost);
        identity = identityNow;
      }
      props();
      if (state.itemsOnly || stage.hasAttribute("data-shore")) {
        canvas.remove();
        start = last = previous.width = 0;
        shot = null;
        return;
      }
      if (region && !reduced.matches && veil?.classList.contains("travelling")) return;
      const ratio = Math.min(devicePixelRatio, 1.6, 1640 / Math.max(w, h));
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const aspect = w / h;
      const key = region ? [id, seed, painting, night, scenery].join("/") : identityNow;
      const view = (arrival) =>
        region ? realmCamera(id, aspect, arrival) : fixedCamera(arrival ? "vista" : "stage", aspect);
      if (shot !== key) {
        previous.width = 0;
        if (!reduced.matches && canvas.isConnected && shot) {
          previous.width = width;
          previous.height = height;
          previous.getContext("2d").drawImage(canvas, 0, 0);
        }
        shot = key;
        start = last = now;
        move = dolly();
        move("vista", view(true), 0);
      }
      const target = view(false);
      const camera = move("stage", target, (now - last) * 0.001, !reduced.matches);
      last = now;
      room.draw(ctx, camera, {
        set: state,
        key,
        build: region === "void" ? voidWorld : region === "greek" ? greekWorld : null,
        realm: region === "void" ? 3 : region ? (night ? 2 : 1) : 0,
        mirror: !region && state.mirror,
        glow: region ? 1 : Number(state.lit),
        wick: null,
        time: (now - start) / 1000,
      });
      if (previous.width) {
        const fade = 1 - (now - start) / 330;
        if (!reduced.matches && fade > 0) {
          ctx.globalAlpha = fade;
          ctx.drawImage(previous, 0, 0, width, height);
          ctx.globalAlpha = 1;
        } else previous.width = 0;
      }
      canvas.toggleAttribute("data-ink-pond", !region);
      canvas.dataset.inkPlace = id ?? "pond";
      canvas.dataset.camera = camera.map((n) => n.toFixed(4)).join(",");
      if (!canvas.isConnected) stage.querySelector("#backdrop").after(canvas);
      if (camera !== target && !reduced.matches) schedule();
    } catch (error) {
      lost();
      console.warn(error.message);
    }
  }
  function schedule() {
    if (state && !frame) frame = requestAnimationFrame(draw);
  }
  reduced.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  new MutationObserver(schedule).observe(stage, {
    attributes: true,
    attributeFilter: ["data-shore"],
  });
  return (scene) => {
    if (failed) return;
    if (!scene) {
      if (state) clean();
      return;
    }
    if (!state) observer.observe(stage);
    state = scene;
    schedule();
  };
}
