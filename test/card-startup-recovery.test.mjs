import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  beginBrowserReset,
  clearBrowserAccountData,
  createAccountStorage,
  finishBrowserReset,
} from "../v2/card-game/account-reset-storage.mjs";
import { openTableSession } from "../v2/card-game/table-session.mjs";
import { PLAYING_KEY } from "../v2/card-game/avatar-world.mjs";
const mocks = vi.hoisted(() => ({
  local: vi.fn(),
  intro: vi.fn(),
  logo: vi.fn(),
  app: vi.fn(),
  lock: vi.fn(),
  account: vi.fn(),
}));
vi.mock("../v2/card-game/local-service.mjs", () => ({
  setupLocalService: mocks.local,
}));
vi.mock("../v2/card-game/title-intro.mjs", () => ({
  titleIntroWanted: () => true,
  playTitleIntro: mocks.intro,
}));
vi.mock("../v2/card-game/title-logo.mjs", () => ({
  logoSite: () => true,
  worldLogo: mocks.logo,
  showToolbarLogo() {},
}));
vi.mock("../v2/card-game/page-fade.mjs", () => ({ arrivePage() {} }));
vi.mock("../v2/card-game/build-info.mjs", () => ({ showBuildInfo() {} }));
vi.mock("../v2/card-game/shared-auth.mjs", () => ({
  START_WAIT_MS: 6000,
  membersLock: mocks.lock,
  request: mocks.account,
}));
vi.mock("../v2/card-game/app.mjs", () => {
  mocks.app();
  return {};
});
let elements, reload, toolbar;
beforeEach(() => {
  vi.resetModules();
  elements = new Map(
    ["speech-row", "speaker", "dialogue-advance", "dialogue-text"].map((id) => [
      id,
      {
        hidden: true,
        textContent: "",
        disabled: false,
        focus: vi.fn(),
        setAttribute: vi.fn(),
        addEventListener: vi.fn(),
      },
    ]),
  );
  elements.get("speech-row").parentElement = { hidden: true };
  toolbar = { hidden: true };
  vi.stubGlobal("document", {
    body: { inert: true },
    querySelector: (selector) => selector === ".top-actions" ? toolbar : null,
    querySelectorAll: () => [],
    getElementById: (id) => elements.get(id),
  });
  reload = vi.fn();
  vi.stubGlobal("location", {
    href: "http://localhost/?table=test",
    pathname: "/",
    search: "?table=test",
    reload,
    replace: vi.fn(),
  });
  vi.stubGlobal("navigator", { webdriver: true });
  vi.stubGlobal("localStorage", { getItem: () => null });
  mocks.local.mockResolvedValue(false);
  mocks.lock.mockResolvedValue(false);
  mocks.account.mockResolvedValue({ authenticated: false });
  mocks.intro.mockResolvedValue();
  mocks.logo.mockReturnValue({});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mocks.app.mockReset();
  mocks.intro.mockReset();
});
function startStubs({ online = true, tries = new Map(), blocked = false } = {}) {
  const stopped = () => { throw new Error("blocked"); };
  vi.stubGlobal("sessionStorage", {
    getItem: blocked ? stopped : (key) => tries.get(key) ?? null,
    setItem: blocked ? stopped : (key, value) => tries.set(key, value),
    removeItem: blocked ? stopped : (key) => tries.delete(key),
  });
  const probe = vi.fn(async () => {
    if (!online) throw new Error("offline");
    return { ok: true, arrayBuffer: async () => {} };
  });
  vi.stubGlobal("fetch", probe);
  vi.stubGlobal("addEventListener", vi.fn());
  vi.stubGlobal("PerformanceObserver", undefined);
  document.documentElement = { dataset: {} };
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return { probe, tries };
}
const start = async () => {
  let done = false;
  const opened = import("../v2/card-game/start.mjs").finally(() => {
    done = true;
  });
  while (!done) {
    await new Promise((resolve) => setImmediate(resolve));
    if (console.error.mock.calls.length) await vi.advanceTimersByTimeAsync(500);
  }
  await opened;
};
const failTable = () =>
  mocks.app.mockImplementation(() => {
    throw new Error("table failed");
  });

it.each(["local service", "table import"])(
  "loads the page again by itself after failed %s, then offers Try again",
  async (stage) => {
    const { tries } = startStubs();
    if (stage === "local service")
      mocks.local.mockRejectedValue(new Error("offline"));
    else failTable();
    for (let loads = 1; loads <= 3; loads++) {
      vi.resetModules();
      console.error.mockClear();
      await start();
      expect(reload).toHaveBeenCalledTimes(loads);
      expect(elements.get("speech-row").hidden).toBe(true);
    }
    vi.resetModules();
    console.error.mockClear();
    await start();
    expect(reload).toHaveBeenCalledTimes(3);
    expect(tries.size).toBe(0);
    expect(document.body.inert).toBe(false);
    if (stage === "local service") expect(mocks.intro).not.toHaveBeenCalled();
    else expect(mocks.intro.mock.calls[0][0].signal.aborted).toBe(true);
    expect(elements.get("speech-row").parentElement.hidden).toBe(false);
    expect(toolbar.hidden).toBe(true);
    expect(elements.get("dialogue-text").textContent).toBe("Try again");
    const retry = elements.get("dialogue-advance");
    expect(retry.hidden).toBe(false);
    expect(retry.setAttribute).toHaveBeenCalledWith("aria-label", "Try again");
    const click = retry.addEventListener.mock.calls.find(
      ([name]) => name === "click",
    )[1];
    click({ preventDefault() {}, stopImmediatePropagation() {} });
    expect(reload).toHaveBeenCalledTimes(4);
    expect(retry.disabled).toBe(true);
  },
);

it("keeps the page while the server is out of reach, and loads when online", async () => {
  const { probe } = startStubs({ online: false });
  failTable();
  await start();
  expect(probe.mock.calls.filter(([url]) => url === location.href)).toHaveLength(3);
  expect(reload).not.toHaveBeenCalled();
  expect(elements.get("dialogue-text").textContent).toBe("Try again");
  const [name, online] = globalThis.addEventListener.mock.calls[0];
  expect(name).toBe("online");
  online();
  expect(reload).toHaveBeenCalledOnce();
});

it("asks for each file again before it loads, so a kept bad answer is replaced", async () => {
  const { probe } = startStubs();
  document.querySelectorAll = (selector) =>
    selector.startsWith("link") ? [{ href: "http://localhost/a.mjs", sheet: { cssRules: [1] } }] : [];
  failTable();
  await start();
  expect(probe.mock.calls.map(([url]) => url)).toContain("http://localhost/a.mjs");
  expect(reload).toHaveBeenCalledOnce();
});

it("never loops when the browser cannot count its tries", async () => {
  startStubs({ blocked: true });
  failTable();
  await start();
  expect(reload).not.toHaveBeenCalled();
  expect(elements.get("dialogue-text").textContent).toBe("Try again");
});

it("counts a lost or hanging style sheet as a lost file, and never opens an unstyled table", async () => {
  const { startTable } = await (startStubs(), import("../v2/card-game/start.mjs"));
  const link = {
    href: "http://localhost/style.css",
    sheet: null,
    addEventListener: vi.fn(),
    remove: vi.fn(),
  };
  document.querySelectorAll = (selector) =>
    selector.includes('"stylesheet"') ? [link] : [];
  const open = vi.fn();
  void startTable(open);
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
  void startTable(open);
  await vi.advanceTimersByTimeAsync(0);
  link.addEventListener.mock.calls.findLast(([name]) => name === "error")[1]();
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledTimes(2);
  expect(link.remove).not.toHaveBeenCalled();
  sessionStorage.setItem("cosyworld.start-tries", "3");
  void startTable(open);
  await vi.advanceTimersByTimeAsync(0);
  link.addEventListener.mock.calls.findLast(([name]) => name === "load")[1]();
  await vi.runAllTimersAsync();
  expect(link.remove).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  expect(elements.get("dialogue-text").textContent).toBe("Try again");
});

it("loads again once when the files stop arriving, but never once the table has them", async () => {
  startStubs();
  const { startTable } = await import("../v2/card-game/start.mjs");
  void startTable(() => new Promise(() => {}));
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
  void startTable(() => new Promise(() => {}));
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
  expect(elements.get("dialogue-text").textContent).toBe("Try again");
  await openTableSession("http://localhost/?table=test");
  console.error.mockClear();
  void startTable(() => new Promise(() => {}));
  await vi.runAllTimersAsync();
  expect(reload).toHaveBeenCalledOnce();
  expect(console.error).not.toHaveBeenCalled();
});

it("loads again when the start file itself never runs, at most three times", async () => {
  const kept = new Map(), root = { dataset: {} }, again = vi.fn();
  vi.useFakeTimers();
  vi.stubGlobal("document", { documentElement: root });
  vi.stubGlobal("location", { reload: again });
  vi.stubGlobal("sessionStorage", {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value),
    removeItem: (key) => kept.delete(key),
  });
  const load = async () => {
    vi.resetModules();
    await import("../v2/card-game/start-guard.mjs");
    vi.advanceTimersByTime(15_000);
  };
  for (let i = 0; i < 5; i++) await load();
  expect(again).toHaveBeenCalledTimes(3);
  root.dataset.starting = "true";
  await load();
  expect(again).toHaveBeenCalledTimes(3);
  expect(kept.size).toBe(0);
  vi.useRealTimers();
});
it("releases a successful boot without cancelling its title", async () => {
  await import("../v2/card-game/entry.mjs");
  expect(document.body.inert).toBe(false);
  expect(mocks.intro.mock.calls[0][0].signal.aborted).toBe(false);
  expect(elements.get("speech-row").hidden).toBe(true);
  expect(toolbar.hidden).toBe(false);
});

async function lastWorldAfterReset() {
  const values = new Map();
  const storage = {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index],
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const reset = "reset-1";
  beginBrowserReset({ id: reset }, storage);
  await clearBrowserAccountData(reset, storage, { databases: async () => [] });
  finishBrowserReset(reset, storage);
  createAccountStorage(storage).setItem(
    PLAYING_KEY,
    JSON.stringify({ world: "current-world" }),
  );
  storage.setItem(PLAYING_KEY, JSON.stringify({ world: "old-world" }));
  vi.stubGlobal("localStorage", storage);
  Object.assign(location, { href: "http://localhost/", search: "" });

  await import("../v2/card-game/entry.mjs");
}

it("stays at the local table when signed out with a remembered world", async () => {
  await lastWorldAfterReset();
  expect(location.replace).not.toHaveBeenCalled();
  expect(toolbar.hidden).toBe(false);
  expect(document.body.inert).toBe(false);
  expect(elements.get("speech-row").hidden).toBe(true);
});

it("resumes the last shared world from the current account reset epoch when signed in", async () => {
  mocks.account.mockResolvedValue({ authenticated: true });
  await lastWorldAfterReset();
  expect(location.replace).toHaveBeenCalledExactlyOnceWith(
    "/?world=current-world",
  );
  expect(mocks.app).not.toHaveBeenCalled();
  expect(mocks.logo).not.toHaveBeenCalled();
  expect(mocks.intro).not.toHaveBeenCalled();
  expect(document.body.inert).toBe(true);
  expect(toolbar.hidden).toBe(true);
});
