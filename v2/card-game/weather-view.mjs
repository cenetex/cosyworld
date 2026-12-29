import {
  createWeatherRenderer,
  weatherStill,
  weatherUniforms,
} from "./weather-shader.mjs";
import { blendUniforms, scaresEnabled, SCARES_CHANGE, WEATHER_EASE_MS } from "./transitions.mjs";
import { onStageLight, stageLight } from "./stage-light-view.mjs";
import { groundPools, isNeutral, LIGHT_TINTS } from "./stage-light.mjs";
import { imageUrl } from "./images.mjs";

const live = new Map();
const ambient = new WeakMap();
const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
function wake() {
  for (const state of live.values()) {
    cancelAnimationFrame(state.frame);
    state.draw();
  }
  wakeAmbience();
}
globalThis.document?.addEventListener?.("visibilitychange", wake);
reducedMotion?.addEventListener?.("change", wake);
globalThis.document?.addEventListener?.(SCARES_CHANGE, wakeAmbience);
globalThis.window?.addEventListener?.("storage", ({ key }) => {
  if (key === "cosyworld.scares" || key === null) wakeAmbience();
});

function wakeAmbience() {
  for (const stage of document.querySelectorAll(".stage[data-ambience]"))
    syncAmbience(stage, ambient.get(stage));
}

function syncAmbience(stage, state) {
  if (!state) return;
  const { impact } = state.cue;
  const moving = !document.hidden && !reducedMotion.matches &&
    stage.dataset.placeCovered !== "true" && (!impact || scaresEnabled());
  if (moving && !stage.dataset.ambientMotion) stage.dataset.ambientMotion = "true";
  if (!moving && stage.dataset.ambientMotion) delete stage.dataset.ambientMotion;
  if (!moving || !impact || state.requested) return;
  state.requested = true;
  const source = imageUrl(`./${impact}`);
  const image = new Image();
  image.src = source;
  image.decode().then(() => {
    if (ambient.get(stage) !== state || !stage.isConnected) return;
    stage.style.setProperty("--ambient-impact", `url(${JSON.stringify(source)})`);
    stage.dataset.ambientReady = "true";
  }).catch(() => { /* The quiet painting remains visible. */ });
}

function renderAmbience(stage, cue) {
  let state = ambient.get(stage);
  if (state && state.cue !== cue) {
    ambient.delete(stage);
    delete stage.dataset.ambience;
    delete stage.dataset.ambientMotion;
    delete stage.dataset.ambientReady;
    stage.style.removeProperty("--ambient-impact");
    state = null;
  }
  if (!cue) return;
  if (!state) {
    state = { cue, requested: false };
    ambient.set(stage, state);
    stage.dataset.ambience = cue.kind;
  }
  syncAmbience(stage, state);
}

// The painting's frame and the stage's box, read once and kept until
// something can move them: a new size, the stage's or the page's own styles
// (focus, art ratio, dock height). A fight pushes in on the painting
// (combat-view.mjs), so it is followed frame by frame while the fight is on.
// Reading them on every frame laid the page out again on every frame.
const frames = new WeakMap();
// The stage's light eases its own styles every frame; only these move it.
const FRAMING = `--art-ratio --focus-x --focus-y --figure-left --figure-right
  --figure-top --figure-width`.split(/\s+/);
const framing = (stage) => {
  const root = document.documentElement;
  return [
    ...FRAMING.map((name) => stage.style.getPropertyValue(name)),
    root.style.getPropertyValue("--dock-height"),
    stage.className,
    root.className,
    stage.dataset.combat,
  ].join();
};
function paintingFrame(stage) {
  const art = stage.querySelector(".stage-figures");
  let kept = frames.get(stage);
  if (!kept || kept.art !== art) {
    kept?.watch.forEach((watcher) => watcher.disconnect());
    const stale = () => (kept.boxes = null);
    const sizes = new ResizeObserver(stale);
    const styles = new MutationObserver(() => {
      if (kept.framing !== framing(stage)) stale();
    });
    kept = { art, boxes: null, watch: [sizes, styles] };
    for (const element of [stage, art].filter(Boolean)) sizes.observe(element);
    for (const element of [stage, document.documentElement])
      styles.observe(element, {
        attributeFilter: ["style", "class", "data-combat"],
      });
    frames.set(stage, kept);
  }
  if (!kept.boxes || stage.dataset.combat) {
    kept.framing = framing(stage);
    kept.boxes = {
      art: art?.getBoundingClientRect(),
      box: stage.getBoundingClientRect(),
    };
  }
  return kept.boxes;
}
function forgetFrame(stage) {
  const kept = frames.get(stage);
  if (kept) kept.boxes = null;
}

// Pools, stars and moon sit on the painting, so they follow its frame on the
// stage: painting percent becomes the canvas's 0..1, bottom up.
function onPainting(stage, light) {
  if (!light) return {};
  const { art, box } = paintingFrame(stage);
  if (!art?.height || !box.height) return {};
  const x = (v) => (art.left - box.left + (art.width * v) / 100) / box.width;
  const y = (v) =>
    1 - (art.top - box.top + (art.height * v) / 100) / box.height;
  const r = (v) => (art.height * v) / box.height;
  const [x0, y0, x1, y1] = light.sky?.stars || [];
  const moon = light.sky?.moon;
  return {
    lights: groundPools(light.pools, stage.dataset.shore).map((pool) => ({
      at: [x(pool.x), y(pool.y), r(pool.r), pool.on],
      tint: LIGHT_TINTS[pool.tint] || LIGHT_TINTS.lamp,
    })),
    stars: x1 === undefined ? 0 : light.stars,
    starBox: x1 === undefined ? undefined : [x(x0), y(y1), x(x1), y(y0)],
    moon: moon && [x(moon[0]), y(moon[1]), r(moon[2] / 100)],
  };
}
// The time of day eases on its own clock; each eased frame redraws.
onStageLight((stage) => {
  const state = live.get(stage);
  if (state && !state.frame) state.draw();
});

export function stageWeather(stage) {
  const state = live.get(stage);
  if (state) return state.from && state.shown ? state.shown : state.uniforms;
  return weatherUniforms({ condition: stage.dataset.weather, exposure: stage.dataset.exposure }, 0);
}

// The stage keeps one canvas, present with clear skies too, for weather and
// the hour's grade. It animates only while weather falls or a change eases
// in, draws one frame otherwise, hides when there is nothing to draw and
// stops for hidden tabs. Clear skies draw at half resolution. Reduced motion
// holds a single frame.
function animate(layer, weather, ease) {
  const stage = layer.parentElement;
  let state = live.get(stage);
  if (!state) {
    const canvas = document.createElement("canvas");
    const renderer = createWeatherRenderer(canvas);
    if (!renderer) return;
    state = { renderer, frame: 0, start: performance.now(), since: 0 };
    const resize = () => {
      const scale = state.weather
        ? Math.min(devicePixelRatio || 1, state.mode !== "shore" && state.weather.condition === "rain" ? 1.5 : 1)
        : 0.5;
      canvas.width = Math.max(1, Math.round(layer.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(layer.clientHeight * scale));
    };
    const draw = tick => {
      state.frame = 0;
      if (!layer.isConnected || document.hidden) return;
      if (tick - state.tick < state.pace) {
        state.frame = requestAnimationFrame(draw);
        return;
      }
      state.tick = tick;
      const light = stageLight(stage);
      const now = performance.now();
      const flash = state.flash ? (now - state.flash.at) / state.flash.ms : 1;
      const flashing = flash < 1;
      const idle = !state.weather && !flashing && (!light || isNeutral(light));
      canvas.style.visibility = idle ? "hidden" : "";
      if (idle) return;
      if (state.scaled !== state.weather?.condition) {
        state.scaled = state.weather?.condition;
        resize();
      }
      const time = reducedMotion.matches ? 17.3 : (now - state.start) / 1000;
      const progress = reducedMotion.matches
        ? 1
        : (now - state.since) / WEATHER_EASE_MS;
      const uniforms = {
        ...blendUniforms(state.from, state.uniforms, progress),
        dark: light?.dark ?? 0,
        ...onPainting(stage, light),
        ...(state.mode === "fixed" ? { stars: 0 } : {}),
        shade: state.mode ? [1, 1, 1] : light?.shade ?? [1, 1, 1],
        vignette: light?.vignette ?? 0,
        // A hit's flash rises fast and fades.
        flash:
          flashing && flash > 0
            ? state.flash.strength *
              (flash < 0.3 ? flash / 0.3 : (1 - flash) / 0.7)
            : 0,
      };
      state.shown = uniforms;
      const shore = state.mode === "shore";
      const shown = state.dry ? { ...uniforms, rain: 0, cloud: 0, mist: 0 } : uniforms;
      if (!renderer.draw(shown, time, true, shore)) return lost();
      const { rain, cloud, mist } = shown;
      const falling = !shore && rain > 0;
      const moving = falling || mist > 0 || (rain < 1 / 3 && cloud > 0);
      const easing = state.from && progress < 1;
      if (!reducedMotion.matches && (easing || moving || flashing)) {
        state.pace = easing || falling || flashing ? 14 : 31;
        state.frame = requestAnimationFrame(draw);
      }
    };
    state.draw = draw;
    const mode = () => stage.hasAttribute("data-shore") ? "shore"
      : stage.querySelector(":scope > [data-ink-place]") ? "fixed" : null;
    state.mode = mode();
    state.dry = stage.hasAttribute("data-shore-dry");
    state.camera = new MutationObserver(() => {
      const next = mode(), dry = stage.hasAttribute("data-shore-dry");
      if (state.mode === next && state.dry === dry) return;
      state.mode = next;
      state.dry = dry;
      cancelAnimationFrame(state.frame);
      resize();
      draw();
    });
    state.camera.observe(stage, { childList: true, attributeFilter: ["data-shore", "data-shore-dry"] });
    state.resize = new ResizeObserver(() => {
      forgetFrame(stage);
      resize();
      if (!state.frame) draw();
    });
    state.resize.observe(layer);
    // A lost context falls back to the CSS grade and weather.css.
    const lost = () => {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      state.resize?.disconnect();
      state.camera.disconnect();
      live.delete(stage);
      canvas.remove();
      delete layer.dataset.shader;
      delete stage.dataset.stageShader;
    };
    canvas.addEventListener("webglcontextlost", lost);
    layer.append(canvas);
    live.set(stage, state);
  }
  // A change of weather eases from what is on screen now.
  const uniforms = weatherUniforms(weather, 0);
  if (!ease) state.from = null;
  else if (JSON.stringify(state.uniforms) !== JSON.stringify(uniforms)) {
    state.from = state.shown || state.uniforms;
    state.since = performance.now();
  }
  state.uniforms = uniforms;
  state.weather = weather;
  forgetFrame(stage);
  layer.dataset.shader = "webgl";
  stage.dataset.stageShader = "webgl";
  if (!state.frame) state.draw();
}

// A combat hit brightens the whole stage once (never red) after delay ms.
// Returns false without the stage shader, so the caller can fall back.
export function flashStage(stage, strength, ms, delay = 0) {
  const state = live.get(stage);
  if (!state || !stage.dataset.stageShader || reducedMotion.matches)
    return false;
  state.flash = { at: performance.now() + delay, ms, strength };
  if (!state.frame) state.draw();
  return true;
}

// Stage scenery and place cards use the same resolved location weather.
// Set the element's data-time-of-day first so night tones apply on cards. A
// change at the same place eases in; a new place starts on its own sky.
export function renderWeather(element, weather, { ease = false, ambience = null, indoors = false } = {}) {
  let layer = element.querySelector(":scope > .weather-layer");
  const stage = element.classList.contains("stage");
  for (const [key, value] of [
    ["weather", weather?.condition],
    ["weatherRegion", weather?.region],
    ["weatherVariant", weather?.variant],
    ["exposure", weather?.exposure],
    ["indoors", indoors && "true"],
  ])
    if (value) element.dataset[key] = value;
    else delete element.dataset[key];
  if (!weather && !stage) {
    layer?.remove();
    return;
  }
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "weather-layer";
    layer.setAttribute("aria-hidden", "true");
    element.append(layer);
  }
  if (stage) {
    renderAmbience(element, ambience);
    animate(layer, indoors ? null : weather, ease);
    return;
  }
  const night = element.dataset.timeOfDay === "night";
  const still = !indoors && weatherStill(weather, night);
  if (still) {
    layer.dataset.shader = "webgl";
    layer.style.backgroundImage = `url("${still}")`;
  } else {
    delete layer.dataset.shader;
    layer.style.removeProperty("background-image");
  }
}
