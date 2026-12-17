import { openSky, nightTilt } from "../../night-camera.mjs";
import { fixedCamera, dolly, stillLife } from "./pond-camera.mjs";
import { floorMarks } from "./stage-floor.mjs";
import { pondRoom } from "./pond-scene.mjs";
import { realmCamera, realmDolly, realmFocus, liftHorizon } from "./realm-camera.mjs";
import { riverWorld } from "./river-world.mjs";
import { greekWorld } from "./greek-world.mjs";
import { voidWorld } from "./void-world.mjs";
import { roomsWorld } from "./rooms-world.mjs";
import { archiveWorld } from "./archive-world.mjs";
import { woodlandWorld } from "./woodland-world.mjs";
import { homeWorld } from "./home-world.mjs";
import { hasKeepsake } from "./keepsakes.mjs";
import { hasRelic } from "./relics.mjs";

export function sceneBuilder(id) {
  if (id === "pond") return null;
  if (id === "greek-underworld" || id === "greek-aether" || id === "greek-aether-bank" ||
      id === "greek-aether-asphodel" || id === "greek-aether-reeds") return riverWorld;
  if (id.startsWith("greek-")) return greekWorld;
  if (id.startsWith("elysium-")) return voidWorld;
  if (/^(hoppycat-|solar-|clearing$)/.test(id)) return archiveWorld;
  if (/^(wilderness-|forest-(?!cottage)|willows-|hill$)/.test(id)) return woodlandWorld;
  if (/^(ruby-high-|ratiradio-|boardyai-|theatre$|train$|pavilion$|loft$)/.test(id)) return roomsWorld;
  if (["attic", "forest-cottage", "station", "behind-station", "glasshouse", "belfry"].includes(id))
    return homeWorld;
  throw Error("Missing stage for " + id);
}

export function skyFor(build, night) {
  if (!build) return 0;
  if (build === voidWorld) return 3;
  if (build === riverWorld) return 2;
  if (build === greekWorld) return night ? 2 : 1;
  return night ? 5 : 4;
}

const openCourts = new Set([
  "clearing", "ruby-high-courtyard",
  "hoppycat-signal-jetty", "hoppycat-concordance-tidelands", "hoppycat-halfway-tea-garden",
  "solar-sun-gate", "solar-practice-court", "solar-cloud-landing", "solar-bell-court",
]);

export function distanceHaze(id, { exposure, weather }) {
  const build = sceneBuilder(id);
  if (id === "greek-aether-asphodel") return .78;
  if (exposure === "shelter" || exposure === "underground") return 0;
  if (build === greekWorld) {
    if (!["coast", "open", "grove", "court"].includes(exposure)) return 0;
    if (/palace|rooms|corinth|pherae|crag/.test(id)) return 0;
  } else if (build !== woodlandWorld && !openCourts.has(id)) return 0;
  if (/snow|frost/.test(id)) return 0.32;
  if (weather === "mist") return 1.22;
  if (weather === "rain") return 1.02;
  return weather === "cloud" ? 0.89 : 0.78;
}

export function inkStage(stage, reduced, getPalette) {
  const canvas = document.createElement("canvas");
  const previous = document.createElement("canvas");
  const tilt = nightTilt();
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d", { alpha: false });
  let room,
    state,
    shot,
    frame = 0,
    idle = 0,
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
    stage.querySelectorAll("[data-ink-floor]").forEach((el) => el.removeAttribute("data-ink-floor"));
    observer.disconnect();
    stage.querySelectorAll("[data-ink-prop]").forEach((el) => el.remove());
    cancelAnimationFrame(frame);
    clearTimeout(idle);
    frame = idle = start = last = 0;
    shot = state = null;
    previous.width = 0;
  }
  function lost() {
    clean();
    room?.dispose();
    room = null;
    failed = true;
  }
  function props(fixed) {
    const floor = [];
    for (const el of stage.querySelectorAll(
      "#floor-items .floor-item, #cast .portrait-held-item, .stage-figures .portrait-held-item",
    )) {
      const id = el.dataset.item;
      let icon = el.querySelector("[data-ink-prop]");
      const skip =
        el.querySelector("img")?.src.includes("/card-game/art/") ||
        (!Object.hasOwn(stillLife, id) && id !== "bell" && !hasRelic(id) && !hasKeepsake(id)) ||
        el.dataset.covered !== "false";
      const place = fixed && !skip && el.classList.contains("floor-item");
      el.toggleAttribute("data-ink-floor", place);
      if (place) floor.push(el);
      if (skip || place) {
        icon?.remove();
        continue;
      }
      const glow = Number(el.dataset.lit !== "false");
      const variant = el.dataset.variant || "";
      const key = id + glow + variant;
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
      const preview = room.item(id, { glow, variant });
      const [x, y] = preview.grip;
      el.style.setProperty("--ink-grip", `${-100 * x}%, ${-100 * y}%`);
      ink.drawImage(preview, 0, 0);
    }
    return floor;
  }
  function draw(now) {
    frame = 0;
    if (!state || document.hidden) return;
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    try {
      const { id, night, painting, seed, scenery } = state;
      const build = sceneBuilder(id);
      room ??= pondRoom({}, lost);
      const fixed = !state.itemsOnly && !stage.hasAttribute("data-shore");
      const floor = props(fixed);
      if (!fixed) {
        canvas.remove();
        start = last = previous.width = 0;
        shot = null;
        return;
      }
      if (build && !reduced.matches && veil?.classList.contains("travelling")) return;
      const ratio = Math.min(devicePixelRatio, 1.6, 1640 / Math.max(w, h));
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const aspect = w / h;
      const key = build
        ? [id, seed, painting, night, scenery, state.oak, state.doors?.kitchen, state.doors?.parlour].join("/")
        : [seed, state.station, state.back].join("/");
      const view = (arrival) =>
        build ? realmCamera(id, aspect, arrival) : fixedCamera(arrival ? "vista" : "stage", aspect);
      if (shot !== id) {
        previous.width = 0;
        tilt(false, now, true);
        if (!reduced.matches && canvas.isConnected && shot) {
          previous.width = width;
          previous.height = height;
          previous.getContext("2d").drawImage(canvas, 0, 0);
        }
        shot = id;
        start = last = now;
        move = build ? realmDolly() : dolly();
        if (previous.width) move("vista", view(true), 0);
      }
      const focus = state.frame;
      const wide = view(false);
      const gaze = tilt(night && !focus && openSky(id, stage.dataset.exposure), now, reduced.matches);
      const target = realmFocus(gaze ? liftHorizon(wide, gaze, !build) : wide, focus, aspect, !build);
      const camera = move(focus ?? "stage", target, Math.min(.08, (now - last) * .001), !reduced.matches);
      last = now;
      const realm = skyFor(build, night || (id === "attic" && !state.lit));
      canvas.toggleAttribute("data-ink-pond", !build);
      canvas.toggleAttribute("data-ink-world", realm >= 4);
      canvas.dataset.inkPlace = id;
      if (!canvas.isConnected) stage.querySelector("#backdrop").after(canvas);
      room.draw(ctx, camera, {
        marks: focus?.subject ? [] : floorMarks(stage, floor),
        targetCamera: wide,
        aspect,
        set: state,
        key,
        build,
        realm,
        palette: getPalette(),
        haze: distanceHaze(id, stage.dataset),
        mirror: !build && state.mirror,
        glow: build ? 1 : Number(state.lit),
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
      canvas.dataset.camera = camera.map((n) => n.toFixed(4)).join(",");
      if ((camera !== target || (gaze > 0 && gaze < 1)) && !reduced.matches) schedule();
      else if (!reduced.matches && !document.hidden && canvas.isConnected) idle = setTimeout(schedule, 75);
    } catch (error) {
      lost();
      console.warn(error.message);
    }
  }
  function schedule() {
    clearTimeout(idle);
    idle = 0;
    if (state && !frame) frame = requestAnimationFrame(draw);
  }
  stage.addEventListener("palettechange", () => {
    if (state && !state.itemsOnly && !stage.hasAttribute("data-shore")) schedule();
  });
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
