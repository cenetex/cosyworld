export const RETRY_PARAM = "_r";
export const RETRY_DELAYS_MS = [400, 1200, 3000, 7000];

const DUMMY_ORIGIN = "https://cosyworld.local";

function parseSource(source) {
  if (typeof source !== "string" || !source || /^(?:data|blob):/iu.test(source)) return null;
  try {
    return { url: new URL(source, DUMMY_ORIGIN), absolute: /^[a-z][a-z0-9+.-]*:/iu.test(source) };
  } catch { return null; }
}
function formatSource(source, parsed) {
  if (parsed.absolute) return parsed.url.href;
  const tail = `${parsed.url.pathname}${parsed.url.search}${parsed.url.hash}`;
  return source.startsWith("./") ? `.${tail}` : source.startsWith("/") ? tail : tail.slice(1);
}
export function stripRetryParam(source) {
  const parsed = parseSource(source);
  if (!parsed || !parsed.url.searchParams.has(RETRY_PARAM)) return source;
  parsed.url.searchParams.delete(RETRY_PARAM);
  return formatSource(source, parsed);
}
export const sameImageSource = (a, b) => stripRetryParam(a) === stripRetryParam(b);
export function withRetryParam(source, attempt) {
  const parsed = parseSource(source);
  if (!parsed) return source;
  parsed.url.searchParams.set(RETRY_PARAM, String(attempt));
  return formatSource(source, parsed);
}
export const isBrokenImage = (img) =>
  Boolean(img?.getAttribute?.("src") && img.complete && img.naturalWidth === 0);
export function hasBrokenImage(root) {
  if (!root) return false;
  if (root.nodeName === "IMG") return isBrokenImage(root);
  if (typeof root.querySelectorAll !== "function") return false;
  for (const img of root.querySelectorAll("img")) if (isBrokenImage(img)) return true;
  return false;
}
function isRetryableImage(img, origin) {
  if (!img || (img.nodeName !== "IMG" && img.tagName !== "IMG") || !img.isConnected) return false;
  const src = img.getAttribute?.("src");
  if (!src || /^(?:data|blob):/iu.test(src)) return false;
  if (!origin) return true;
  try { return new URL(src, origin).origin === origin; } catch { return false; }
}

export function createImageRetry({
  doc = globalThis.document,
  win = globalThis.window,
  setTimer = globalThis.setTimeout,
  clearTimer = globalThis.clearTimeout,
  delays = RETRY_DELAYS_MS,
} = {}) {
  const state = new WeakMap();
  let installed = false;

  const cancel = (img) => {
    const entry = state.get(img);
    if (entry?.timer != null) {
      clearTimer(entry.timer);
      entry.timer = null;
    }
  };

  const retryNow = (img, overrideSrc = null) => {
    cancel(img);
    const base = stripRetryParam(overrideSrc || img.getAttribute?.("src") || "");
    if (!base) return false;
    const prev = state.get(img);
    const attempts = prev && prev.base === base ? prev.attempts + 1 : 1;
    state.set(img, { base, attempts, timer: null });
    const nextSrc = withRetryParam(base, attempts);
    if (typeof img.setAttribute === "function") img.setAttribute("src", nextSrc);
    else img.src = nextSrc;
    return true;
  };

  const schedule = (img) => {
    if (!isRetryableImage(img, win?.location?.origin)) return false;
    const base = stripRetryParam(img.getAttribute("src"));
    const prev = state.get(img);
    const entry =
      prev && prev.base === base ? prev : { base, attempts: 0, timer: null };
    if (entry.timer != null || entry.attempts >= delays.length) return false;
    entry.timer = setTimer(() => {
      entry.timer = null;
      if (
        img.isConnected &&
        isBrokenImage(img) &&
        sameImageSource(img.getAttribute("src"), base)
      )
        retryNow(img, base);
    }, delays[entry.attempts]);
    state.set(img, entry);
    return true;
  };

  const onError = (event) => schedule(event?.target);
  const onLoad = (event) => {
    const img = event?.target;
    if (!img || (img.nodeName !== "IMG" && img.tagName !== "IMG")) return;
    cancel(img);
    state.delete(img);
  };

  const healBroken = (root = doc) => {
    if (!root || typeof root.querySelectorAll !== "function") return 0;
    let count = 0;
    for (const img of root.querySelectorAll("img")) {
      if (!isBrokenImage(img) || !isRetryableImage(img, win?.location?.origin))
        continue;
      if (retryNow(img, stripRetryParam(img.getAttribute("src")))) count += 1;
    }
    return count;
  };

  const onOnline = () => healBroken(doc);
  const onVisibility = () => {
    if (doc?.visibilityState === "visible") healBroken(doc);
  };

  const install = () => {
    if (installed || !doc?.addEventListener) return;
    installed = true;
    doc.addEventListener("error", onError, true);
    doc.addEventListener("load", onLoad, true);
    win?.addEventListener?.("online", onOnline);
    doc.addEventListener("visibilitychange", onVisibility);
  };

  const uninstall = () => {
    if (!installed || !doc?.removeEventListener) return;
    installed = false;
    doc.removeEventListener("error", onError, true);
    doc.removeEventListener("load", onLoad, true);
    win?.removeEventListener?.("online", onOnline);
    doc.removeEventListener("visibilitychange", onVisibility);
  };

  return { install, uninstall, schedule, retryNow, healBroken };
}

let shared = null;

export function installImageRetry() {
  if (typeof document === "undefined" || typeof window === "undefined")
    return null;
  if (!shared) {
    shared = createImageRetry({ doc: document, win: window });
    shared.install();
  }
  return shared;
}

export function retryBrokenImage(img, source = null) {
  return (shared || createImageRetry({ doc: null, win: null })).retryNow(
    img,
    source,
  );
}
