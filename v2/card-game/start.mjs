const KEY = "cosyworld.start-tries";
export const START_DELAYS_MS = [600, 2500, 7000];
export const START_STALL_MS = 60_000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function tries(value) {
  try {
    if (value === undefined)
      return Number(sessionStorage.getItem(KEY)) || 0;
    if (value) sessionStorage.setItem(KEY, String(value));
    else sessionStorage.removeItem(KEY);
    return value;
  } catch {
    return Infinity;
  }
}

function watchFiles() {
  let timer, observer;
  const files = new Set();
  const making = /^\/make\/?$/u.test(location.pathname);
  const failed = new Promise((_, reject) => {
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!making && !document.documentElement.dataset.tableLoaded)
          reject(new Error("The table files stopped arriving."));
      }, START_STALL_MS);
    };
    again();
    if (globalThis.PerformanceObserver) {
      observer = new PerformanceObserver((list) => {
        for (const { name } of list.getEntries())
          if (/\.(?:mjs|json)(?:\?|$)/u.test(name)) files.add(name);
        again();
      });
      observer.observe({ type: "resource", buffered: true });
    }
  });
  return {
    failed,
    files,
    stop() {
      clearTimeout(timer);
      observer?.disconnect();
    },
  };
}

const answers = (url, options) =>
  fetch(url, { ...options, signal: AbortSignal.timeout(8000) })
    .then((response) => response.arrayBuffer().then(() => response.ok))
    .catch(() => false);

async function fetchAgain(files) {
  for (const link of document.querySelectorAll('link[rel="modulepreload"]'))
    files.add(link.href);
  if (!(await answers(location.href, { cache: "no-store" }))) return false;
  await Promise.all([...files].map((file) => answers(file)));
  return true;
}

function showRetry() {
  const row = document.getElementById("speech-row");
  const retry = document.getElementById("dialogue-advance");
  if (!row || !retry) return;
  for (const button of document.querySelectorAll("button"))
    button.disabled = true;
  document.getElementById("speaker").textContent = "The table could not open.";
  document.getElementById("dialogue-text").textContent = "Try again";
  row.hidden = retry.hidden = false;
  if (row.parentElement) row.parentElement.hidden = false;
  retry.disabled = false;
  retry.setAttribute("aria-label", "Try again");
  document.body.inert = false;
  addEventListener("online", () => location.reload(), { once: true });
  retry.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      retry.disabled = true;
      location.reload();
    },
    { capture: true, once: true },
  );
}

export async function startTable(open) {
  let stall = false;
  const watch = watchFiles();
  try {
    watch.failed.catch(() => (stall = true));
    await Promise.race([open(), watch.failed]);
    tries(0);
  } catch (error) {
    console.error("Could not open the table", error);
    document.body.inert = true;
    for (let n = tries(); !(stall && n) && n < START_DELAYS_MS.length; n++) {
      await wait(START_DELAYS_MS[n]);
      if (await fetchAgain(watch.files)) {
        if (tries(n + 1) === n + 1) return location.reload();
        break;
      }
    }
    tries(0);
    showRetry();
  } finally {
    watch.stop();
  }
}

try {
  if (Object.keys(localStorage).some((key) => key.includes("reflected-shore")))
    for (const link of document.querySelectorAll('link[rel="cosy-later"]')) link.rel = "modulepreload";
} catch {}
await startTable(() => import("./entry.mjs"));
