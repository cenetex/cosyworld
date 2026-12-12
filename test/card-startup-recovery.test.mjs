import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  beginBrowserReset,
  clearBrowserAccountData,
  createAccountStorage,
  finishBrowserReset,
} from "../v2/card-game/account-reset-storage.mjs";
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
afterEach(() => vi.unstubAllGlobals());
it.each(["local service", "table import"])(
  "releases startup ownership after failed %s",
  async (stage) => {
    if (stage === "local service")
      mocks.local.mockRejectedValue(new Error("offline"));
    else
      mocks.app.mockImplementation(() => {
        throw new Error("table failed");
      });
    await import("../v2/card-game/entry.mjs");
    expect(document.body.inert).toBe(false);
    if (stage === "local service") expect(mocks.intro).not.toHaveBeenCalled();
    else expect(mocks.intro.mock.calls[0][0].signal.aborted).toBe(true);
    expect(elements.get("speech-row").hidden).toBe(false);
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
    expect(reload).toHaveBeenCalledOnce();
    expect(retry.disabled).toBe(true);
  },
);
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
