import { fixedCamera, dolly, stillLife } from "./pond-camera.mjs";
import { pondRoom } from "./pond-scene.mjs";

export function stagePond(stage, reduced) {
  const canvas = document.createElement("canvas");
  canvas.dataset.inkPond = "";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d", { alpha: false });
  let room,
    state,
    identity,
    frame = 0,
    start = 0,
    last = 0,
    failed = false,
    move;
  const observer = new ResizeObserver(schedule);
  function clean() {
    canvas.remove();
    observer.disconnect();
    stage.querySelectorAll("[data-ink-prop]").forEach((el) => el.remove());
    cancelAnimationFrame(frame);
    frame = start = last = 0;
    state = null;
  }
  function lost() {
    clean();
    room?.dispose();
    room = null;
    failed = true;
  }
  function props() {
    for (const el of stage.querySelectorAll(
      "#floor-items .floor-item, #cast .portrait-held-item",
    )) {
      const id = el.dataset.item;
      let icon = el.querySelector("[data-ink-prop]");
      const integrated = state.travel && id === "lamp" && el.closest("#cast");
      if (
        integrated ||
        (!Object.hasOwn(stillLife, id) && id !== "bell") ||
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
      const identityNow = [state.seed, state.station, state.back].join("/");
      if (identity !== identityNow) {
        room?.dispose();
        room = pondRoom(state, lost);
        identity = identityNow;
      }
      props();
      if (state.itemsOnly || stage.hasAttribute("data-shore")) {
        canvas.remove();
        start = last = 0;
        return;
      }
      const ratio = Math.min(devicePixelRatio, 1.6, 1640 / Math.max(w, h));
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const aspect = w / h;
      if (!start) {
        start = last = now;
        move = dolly();
        move("vista", fixedCamera("vista", aspect), 0);
      }
      const target = fixedCamera("stage", aspect);
      const camera = move(
        "stage",
        target,
        (now - last) * 0.001,
        !reduced.matches,
      );
      last = now;
      room.draw(ctx, camera, {
        mirror: state.mirror,
        glow: Number(state.lit),
        wick: null,
        time: (now - start) / 1000,
      });
      if (!canvas.isConnected) stage.querySelector("#backdrop").after(canvas);
      if (camera !== target && !reduced.matches && now - start < 610)
        schedule();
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
