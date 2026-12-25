import variants from "./image-variants.json" with { type: "json" };
import {
  isBrokenImage,
  retryBrokenImage,
  sameImageSource,
} from "./image-retry.mjs";

// Presentation-only scene transitions. They read what the renderer already
// drew from the committed world and never touch rules, saves or the journal,
// so local and shared play look the same.

// A painting that changes while the place stays fades out over the new one:
// slowly as night falls or lifts, briefly for anything else (a lamp, a crossing
// opening). Travel keeps its veil and cuts. A card that joins the hand rises
// in (card-entry.mjs).
export const CROSSFADE_MS = 4000;
export const CHANGE_FADE_MS = 900;

const fading = new WeakMap();
function discardBackdrop(img, fade) {
  if (!fade) return;
  fading.delete(img);
  fade.motion?.cancel();
  // Release the decoded pixels before the image leaves the page.
  fade.ghost.removeAttribute("src");
  fade.ghost.remove();
}

export function crossfadeImage(img, source, { duration = CROSSFADE_MS } = {}) {
  const current = img.getAttribute("src");
  const outgoing = fading.get(img);
  if (!duration) {
    discardBackdrop(img, outgoing);
    if (isBrokenImage(img)) retryBrokenImage(img, source);
    else if (!sameImageSource(current, source)) img.src = source;
    return;
  }
  if (sameImageSource(current, source) && !isBrokenImage(img)) return;
  let ghost = outgoing?.ghost;
  if (current && img.complete && img.naturalWidth) {
    discardBackdrop(img, outgoing);
    ghost = img.cloneNode(false);
    const style = getComputedStyle(img);
    ghost.removeAttribute("id");
    ghost.removeAttribute("data-source");
    ghost.alt = "";
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("backdrop-fading");
    ghost.style.filter = style.filter;
    ghost.style.objectPosition = style.objectPosition;
    ghost.style.pointerEvents = "none";
    img.after(ghost);
  } else outgoing?.motion?.cancel();
  const transition = ghost && { ghost };
  if (transition) fading.set(img, transition);
  img.src = source;
  if (!transition) return;
  img
    .decode()
    .catch(() => {})
    .then(() => {
      if (fading.get(img) !== transition || !ghost.isConnected) return;
      transition.motion = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration,
        easing: "ease-in-out",
        fill: "forwards",
      });
      return transition.motion.finished;
    })
    .catch(() => {})
    .finally(() => {
      if (fading.get(img) === transition) discardBackdrop(img, transition);
    });
}

// A painted layer that comes and goes where the player stays (the ship
// drawing up at Black Pond) fades instead of jumping. It never takes clicks.
const showing = new WeakMap();
export function fadeLayer(el, show, { duration = CHANGE_FADE_MS } = {}) {
  const previous = showing.get(el);
  const wanted = previous?.show ?? !el.hidden;
  if (wanted === show && (duration || !previous)) return;
  showing.delete(el);
  previous?.motion?.cancel();
  el.style.opacity = "";
  if (!duration) {
    el.hidden = !show;
    return;
  }
  const transition = { show };
  showing.set(el, transition);
  el.hidden = false;
  const ready = show ? el.decode().catch(() => {}) : Promise.resolve();
  if (show) el.style.opacity = "0";
  ready.then(() => {
    if (showing.get(el) !== transition) return;
    el.style.opacity = "";
    transition.motion = el.animate(
      { opacity: show ? [0, 1] : [1, 0] },
      { duration, easing: "ease-in-out", fill: "forwards" },
    );
    transition.motion.finished
      .then(() => {
        if (showing.get(el) !== transition) return;
        if (!show) el.hidden = true;
        showing.delete(el);
        transition.motion.cancel();
      })
      .catch(() => {});
  });
}

// Halloween: on some entries to a place, one figure or the painting itself is
// briefly something else. Change the window here; months count from 1.
export const HALLOWEEN_DAYS = ["10-31"];
// Places that stay uncanny all year. Presentation data only; the rules,
// saves and the shared engine never read it.
export const UNCANNY_PLACES = [
  "willows-landing",
  "willows-camp",
  "willows-thicket",
  "willows-bank",
];
// Each image has its own uncanny copy beside it: swede-seated.webp shows
// swede-seated-uncanny.webp, riverbank.webp shows riverbank-uncanny.webp. An
// image without a published copy never flickers, so art can arrive later
// without code changes.
export function uncannyVariant(source, published = variants.images) {
  const path = String(source || "").replace(/^\.?\//, "");
  const match = /^(assets\/.+?)(?:-uncanny)?\.(?:webp|png|jpg)$/.exec(path);
  const candidate = match && `${match[1]}-uncanny.webp`;
  return candidate && candidate !== path && published[candidate]
    ? candidate
    : null;
}
// One cut of at most 150 ms per entry, and none for 30 s after, stays far
// below three flashes a second (WCAG 2.3.1). The copy keeps the original's
// box and light filter, so nothing moves and the scene does not brighten.
export const FLASH_MS = 140;
export const QUIET_MS = 30_000;
export const FLASH_CHANCE = 0.4;
const SCARES_KEY = "cosyworld.scares";
export const SCARES_CHANGE = "cosyworld:scares-change";
let sessionScares;

export function isHalloween(
  date = new Date(),
  search = globalThis.location?.search,
) {
  const forced = new URLSearchParams(search || "").get("halloween");
  if (forced === "1" || forced === "0") return forced === "1";
  return HALLOWEEN_DAYS.includes(`${date.getMonth() + 1}-${date.getDate()}`);
}

// The flicker may run at this place now: always at an uncanny place, else on
// Halloween. `?halloween=1` or `?halloween=0` forces it everywhere.
export function uncannyAt(
  place,
  date = new Date(),
  search = globalThis.location?.search,
) {
  const forced = new URLSearchParams(search || "").get("halloween");
  if (forced === "1" || forced === "0") return forced === "1";
  return UNCANNY_PLACES.includes(place) || isHalloween(date, search);
}

export function scaresEnabled() {
  if (sessionScares !== undefined) return sessionScares;
  try {
    return localStorage.getItem(SCARES_KEY) !== "off";
  } catch {
    return true;
  }
}

export function installScaresToggle(button) {
  if (!button) return;
  const show = () => {
    const on = scaresEnabled();
    button.textContent = `Flashes and scares: ${on ? "on" : "off"}`;
    button.setAttribute("aria-pressed", String(on));
  };
  button.onclick = () => {
    const on = !scaresEnabled();
    try {
      localStorage.setItem(SCARES_KEY, on ? "on" : "off");
      sessionScares = undefined;
    } catch {
      sessionScares = on;
    }
    show();
    document.dispatchEvent(new Event(SCARES_CHANGE));
  };
  show();
}

// Decides one entry: which single image, if any, flickers. Sprites and the
// backdrop are candidates together, so they never cut at the same moment.
// Pure, so the gates are tested without a browser.
export function apparitionFor({
  sources = [],
  published = variants.images,
  entered,
  halloween,
  reduced,
  scares = true,
  now,
  last = -Infinity,
  random = Math.random,
}) {
  if (!entered || !halloween || reduced || !scares) return null;
  if (now - last < QUIET_MS) return null;
  const choices = sources
    .map((source, index) => ({
      index,
      variant: uncannyVariant(source, published),
    }))
    .filter(({ variant }) => variant);
  if (!choices.length || random() >= FLASH_CHANCE) return null;
  return choices[Math.floor(random() * choices.length) % choices.length];
}

const haunt = { place: null, last: -Infinity, timer: 0, ghost: null };

// The visible images on the stage that name their source: the painting and
// each figure.
function stageImages(stage) {
  return [
    ...(stage?.querySelectorAll("img[data-source]:not(.apparition)") || []),
  ].filter(
    (img) =>
      img.isConnected &&
      !img.closest("[hidden]") &&
      img.getClientRects().length,
  );
}

// Called after the scene is drawn. The uncanny copy is stacked on its image
// with the same classes and filter, and decodes before it is shown.
export function hauntScene(stage, place, { reduced, url = (s) => s }) {
  const entered = place !== haunt.place;
  haunt.place = place;
  if (!entered) return;
  clearTimeout(haunt.timer);
  haunt.ghost?.remove();
  haunt.ghost = null;
  if (reduced || !uncannyAt(place) || !scaresEnabled()) return;
  const images = stageImages(stage);
  const choice = apparitionFor({
    sources: images.map((img) => img.dataset.source),
    entered,
    halloween: uncannyAt(place),
    reduced,
    scares: scaresEnabled(),
    now: performance.now(),
    last: haunt.last,
  });
  if (!choice) return;
  const original = images[choice.index];
  const ghost = original.cloneNode(false);
  const style = getComputedStyle(original);
  ghost.removeAttribute("id");
  ghost.removeAttribute("data-source");
  ghost.alt = "";
  ghost.setAttribute("aria-hidden", "true");
  ghost.classList.add("apparition");
  ghost.style.filter = style.filter;
  ghost.style.objectPosition = style.objectPosition;
  // A cast portrait sits in flow; its copy covers the same box.
  if (style.position === "static")
    Object.assign(ghost.style, { position: "absolute", inset: "0" });
  ghost.src = url(choice.variant);
  original.after(ghost);
  haunt.ghost = ghost;
  const settle = 900 + Math.random() * 1600;
  haunt.timer = setTimeout(async () => {
    try {
      await Promise.all([ghost.decode(), original.decode()]);
      // Wait for the travel veil to lift so the cut is seen, not wasted.
      for (let wait = 0; document.querySelector("#travel.travelling"); wait++) {
        if (wait > 30) throw new Error("still travelling");
        await new Promise((done) => setTimeout(done, 200));
      }
    } catch {
      ghost.remove();
      return;
    }
    if (
      !ghost.isConnected ||
      !original.isConnected ||
      document.hidden ||
      haunt.place !== place ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !scaresEnabled()
    ) {
      ghost.remove();
      return;
    }
    haunt.last = performance.now();
    ghost.style.filter = getComputedStyle(original).filter;
    ghost.dataset.flip = original.dataset.flip || "";
    ghost.dataset.showing = "true";
    setTimeout(() => {
      ghost.remove();
      if (haunt.ghost === ghost) haunt.ghost = null;
    }, FLASH_MS);
  }, settle);
}

// Weather turning while the player stays (a storm arriving, mist lifting,
// night falling) eases the stage shader's numbers instead of snapping.
export const WEATHER_EASE_MS = 6000;
export function blendUniforms(from, to, t) {
  if (!from || t >= 1) return to;
  const k = t <= 0 ? 0 : t * t * (3 - 2 * t);
  const mix = (a, b) => a + (b - a) * k;
  return Object.fromEntries(
    Object.entries(to).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.map((v, i) => mix(from[key]?.[i] ?? v, v))
        : typeof value === "number"
          ? mix(from[key] ?? value, value)
          : value,
    ]),
  );
}
