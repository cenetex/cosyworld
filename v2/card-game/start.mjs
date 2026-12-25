const KEY = "cosyworld.start-tries";
export const START_DELAYS_MS = [600, 2500, 7000];
export const START_STALL_MS = 35_000;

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

function stalled() {
  let timer, observer;
  const failed = new Promise((_, reject) => {
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!document.documentElement.dataset.tableLoaded)
          reject(new Error("The table files stopped arriving."));
      }, START_STALL_MS);
    };
    again();
    if (globalThis.PerformanceObserver) {
      observer = new PerformanceObserver(again);
      observer.observe({ type: "resource" });
    }
  });
  return {
    failed,
    stop() {
      clearTimeout(timer);
      observer?.disconnect();
    },
  };
}

const reachable = () =>
  fetch(location.href, { cache: "no-store", signal: AbortSignal.timeout(8000) })
    .then((response) => response.ok, () => false);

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
  const watch = /^\/make\/?$/u.test(location.pathname) ? null : stalled();
  try {
    watch?.failed.catch(() => (stall = true));
    await Promise.race([open(), watch?.failed].filter(Boolean));
    tries(0);
  } catch (error) {
    console.error("Could not open the table", error);
    document.body.inert = true;
    for (let n = tries(); !(stall && n) && n < START_DELAYS_MS.length; n++) {
      await wait(START_DELAYS_MS[n]);
      if (await reachable()) {
        if (tries(n + 1) === n + 1) return location.reload();
        break;
      }
    }
    tries(0);
    showRetry();
  } finally {
    watch?.stop();
  }
}

await startTable(() => import("./entry.mjs"));
