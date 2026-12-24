import { lightCast, waterGlints } from "./stage-light-cast.mjs";
import { imageUrl } from "./images.mjs";
import {
  EASE_MS,
  hourOf,
  isNeutral,
  lightAt,
  lightPath,
  lightStyle,
  scenePalette,
  tintShade,
} from "./stage-light.mjs";
import { rainPalette } from "./stage-palette.mjs";

// Eases the stage's time of day between committed turns. The grade is CSS
// custom properties on the stage (style.css "Time of day").
const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
const states = new WeakMap();
const noWindows = [];
// The stage shader (weather-view.mjs) follows the eased light each frame.
const listeners = new Set();
export const onStageLight = (listener) => listeners.add(listener);
export const stageLight = (stage) => states.get(stage)?.light;
export const stagePalette = (stage) => stageLight(stage)?.palette ?? scenePalette(lightAt(12));

const propPools = (stage, { lamp }) =>
  lamp ? [portableLampPool(stage)].filter(Boolean) : [];

function paintWindows(stage, windows) {
  if (!windows.length) {
    stage.style.setProperty("--outside-glass", "none");
    return;
  }
  const panes = windows
    .map((polygon) => `<polygon points="${polygon.replaceAll("%", "")}" />`)
    .join("");
  const glass = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" fill="#294975">${panes}</svg>`;
  stage.style.setProperty("--outside-glass", `url("data:image/svg+xml,${encodeURIComponent(glass)}")`);
}

function apply(stage, light) {
  const state = states.get(stage);
  const props = propPools(stage, state.options);
  state.geometry = JSON.stringify(props);
  stage.style.setProperty("--moonlight", light.dark.toFixed(3));
  light.pools = [
    ...props.map((pool) => ({
      ...pool,
      on: Math.max(0.15, light.dark),
    })),
    ...(state.ambientPools || []),
  ].slice(0, 4);
  for (const [name, value] of Object.entries(lightStyle(light)))
    stage.style.setProperty(name, value);
  if (state.options.windows.length)
    stage.style.setProperty("--outside-night", String(light.dark));
  stage.dataset.hour = String(Math.floor(light.hour));
  stage.dataset.period = light.period;
  stage.dataset.portableLight = String(props.length > 0);
  stage.dataset.graded = String(!isNeutral(light) || state.options.trailDarkness > 0);
  states.get(stage).light = light;
  for (const listener of listeners) listener(stage, light);
}

// Light follows the rendered prop, including the responsive floor and hand.
export function portableLampPool(stage) {
  if (stage.hasAttribute("data-blind") || stage.dataset.placeCovered === "true") return null;
  const lamp = [...stage.querySelectorAll('[data-item="lamp"]')].find(
    (el) =>
      el.dataset.lit === "true" &&
      el.dataset.covered !== "true" &&
      el.getBoundingClientRect().width > 0 &&
      getComputedStyle(el).visibility !== "hidden" &&
      !el.closest('[aria-hidden="true"].portrait'),
  );
  const art = stage.querySelector(".stage-figures")?.getBoundingClientRect();
  const box = lamp?.getBoundingClientRect();
  if (!art?.width || !art.height || !box?.width || !box.height) return null;
  let x = box.left + box.width / 2;
  let y = box.top + box.height / 2;
  if (lamp.dataset.inkFloor !== undefined) {
    const canvas = stage.querySelector(":scope > canvas[data-ink-place][data-ink-wick]");
    const frame = canvas?.getBoundingClientRect();
    if (frame?.width && frame.height) {
      const [u, v] = canvas.dataset.inkWick.split(",").map(Number);
      x = frame.left + u * frame.width;
      y = frame.top + v * frame.height;
    }
  }
  return {
    x: (100 * (x - art.left)) / art.width,
    y: (100 * (y - art.top)) / art.height,
    r: 0.38,
    tint: "lamp",
    on: true,
    portable: true,
  };
}

// turn is the committed world turn; strength is the share of the grade the
// painting takes; pools are the place's lights, each on or off; sky is where
// its stars and moon come out; ease is false on arrival at a new place; tint
// cools the shade as the hour darkens (a place with no night painting).
// Pools glow as the hour darkens.
export function renderStageLight(
  stage,
  {
    turn,
    place = "",
    interior = false,
    underground = false,
    strength = 1,
    pools = [],
    sky = {},
    windows = noWindows,
    ease = true,
    tint = null,
    ambient = false,
    lamp = false,
    trailDarkness = 0,
  },
) {
  let state = states.get(stage);
  if (!state) {
    states.set(stage, (state = { frame: 0 }));
    state.resize = new ResizeObserver(() => {
      if (state.options)
        renderStageLight(stage, { ...state.options, ease: false });
    });
    state.resize.observe(stage);
    const figures = stage.querySelector(".stage-figures");
    if (figures) state.resize.observe(figures);
    const syncPool = () => {
      const props = propPools(stage, state.options);
      const hidden = stage.hasAttribute("data-blind") || stage.dataset.placeCovered === "true";
      lightCast(stage, hidden ? null : props[0] || state.keyLight);
      const geometry = JSON.stringify(props);
      if (geometry !== state.geometry && state.light)
        // Move only the pool. Do not cut an in-flight time-of-day ease.
        apply(stage, { ...state.light });
    };
    // Hand/dialogue height and figure visibility can change without resizing
    // the stage. Watch layout changes, never run a permanent polling loop.
    const followLayout = () => {
      if (state.layoutFrame || !(state.options?.lamp || state.keyLight)) return;
      state.layoutFrame = requestAnimationFrame(() => {
        state.layoutFrame = 0;
        syncPool();
        // CSS/WAAPI transforms do not mutate attributes on every frame.
        // Follow finite stage motions only; idle and repeating effects stop.
        if (
          !document.hidden &&
          stage
            .getAnimations?.({ subtree: true })
            .some(
              (a) =>
                a.playState === "running" &&
                Number.isFinite(a.effect?.getComputedTiming().endTime),
            )
        )
          followLayout();
      });
    };
    state.followLayout = followLayout;
    stage.addEventListener?.("load", followLayout, true);
    const quiet = /--(?:grip-[xy]|shore-ground):[^;]*;?\s*/g;
    const restyled = c => c.attributeName !== "style" ||
      c.oldValue?.replace(quiet, "") !== c.target.getAttribute("style")?.replace(quiet, "");
    state.layout = new MutationObserver((changes) => {
      if (state.options?.lamp && changes?.some(c => c.attributeName === "data-ink-wick"))
        syncPool();
      else if (!changes || changes.some(restyled)) followLayout();
    });
    state.layout.observe(stage, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: [
        "style",
        "class",
        "aria-hidden",
        "data-lit",
        "data-ink-floor",
        "data-ink-wick",
        "data-covered",
        "data-combat-art",
        "data-pose",
        "data-flip",
        "data-shade",
        "data-pip-frame",
        "data-pip-blending",
        "data-blind",
        "data-place-covered",
      ],
    });
    state.layout.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class"],
    });
  }
  if (windows !== (state.options?.windows ?? noWindows))
    paintWindows(stage, windows);
  if (sky.reeds && !stage.style.getPropertyValue("--bank-reeds")) {
    stage.style.setProperty("--water-glints", waterGlints());
    stage.style.setProperty("--bank-reeds", `url("${imageUrl(sky.reeds)}")`);
  }
  const source = stage.querySelector("#backdrop")?.dataset.source?.replace(/^\.\//, "");
  state.keyLight = sky.depth?.profiles?.[source] && sky.keyLight;
  if (!lamp && !state.keyLight && (state.options?.lamp || stage.hasAttribute("data-key-light")))
    lightCast(stage, null);
  stage.toggleAttribute("data-key-light", Boolean(state.keyLight));
  state.options = { turn, place, interior, underground, strength, pools, sky, windows, ease, tint, ambient, lamp, trailDarkness };
  stage.style.setProperty("--trail-darkness", String(trailDarkness));
  state.followLayout();
  const lit = pools.map((pool) => Number(Boolean(pool.on)));
  const key = JSON.stringify([place, interior, underground, pools, sky, windows, tint, ambient, lamp, trailDarkness, stage.dataset.weather]);
  if (state.turn === turn && state.strength === strength && state.key === key)
    return;
  const shown = state.shown ?? { turn, strength, lit };
  if (!ease || shown.lit.length !== lit.length) shown.lit = lit;
  const motion = ease && !reducedMotion?.matches;
  const path = motion
    ? lightPath(shown.turn, turn)
    : { from: turn, to: turn, duration: 0 };
  // A painting or lamp that changes its own light where the turn stays eases.
  if (motion && !path.duration && state.key !== key) path.duration = EASE_MS;
  Object.assign(state, {
    turn,
    strength,
    key,
    path,
    fromStrength: path.duration ? shown.strength : strength,
    fromLit: path.duration ? shown.lit : lit,
    since: performance.now(),
  });
  cancelAnimationFrame(state.frame);
  const step = () => {
    state.frame = 0;
    const progress =
      state.path.duration && !document.hidden
        ? Math.min(1, (performance.now() - state.since) / state.path.duration)
        : 1;
    const t =
      progress < 0.5 ? 2 * progress ** 2 : 1 - (2 - 2 * progress) ** 2 / 2;
    const now = {
      turn: state.path.from + (state.path.to - state.path.from) * t,
      strength: state.fromStrength + (state.strength - state.fromStrength) * t,
      lit: lit.map((on, i) => state.fromLit[i] + (on - state.fromLit[i]) * t),
    };
    state.shown = now;
    const hour = hourOf(now.turn);
    const light = tintShade(lightAt(hour, now.strength, ambient), tint, hour);
    light.sky = sky;
    light.palette = scenePalette(light, state.options);
    light.outside = interior ? scenePalette(light, { place }) : light.palette;
    if (stage.dataset.weather === "rain") light.outside = rainPalette(light.outside);
    stage.style.setProperty("--ink-figure", light.palette.figure);
    state.ambientPools = pools.map((pool, i) => ({
      ...pool,
      on: now.lit[i] * light.dark,
    }));
    const prior = state.light?.palette;
    apply(stage, light);
    const { sky: darkness, warmth, night } = light.palette;
    if (prior && (prior.sky !== darkness || prior.warmth !== warmth || prior.night !== night))
      stage.dispatchEvent?.(new Event("palettechange"));
    if (progress < 1) state.frame = requestAnimationFrame(step);
  };
  step();
}
