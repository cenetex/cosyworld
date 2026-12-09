import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { orchestratorBinary } from "./cargo-target.mjs";

const dir = await mkdtemp(join(tmpdir(), "invite-link-smoke-"));
const port = Number(process.env.COSYWORLD_INVITE_SMOKE_PORT || 4187);
const origin = `http://localhost:${port}`;
const env = {
  ...process.env,
  COSYWORLD_PRIMARY_GAME: "cards",
  COSYWORLD_V2_ADDR: `127.0.0.1:${port}`,
  COSYWORLD_V2_EVENT_DB_PATH: join(dir, "events.sqlite"),
  COSYWORLD_V2_SNAPSHOT_PATH: "off",
  COSYWORLD_V2_RESIDENT_CONTINUITY_PATH: join(dir, "residents.json"),
  COSYWORLD_WEBAUTHN_ORIGIN: origin,
  COSYWORLD_WEBAUTHN_RP_ID: "localhost",
  COSYWORLD_DEPLOY_PROFILE: "development",
};
for (const key of [
  "OPENROUTER_API_KEY",
  "OPENAI_API_KEY",
  "COSYWORLD_AI_REGISTRY_JSON",
  "COSYWORLD_CARD_CHARACTER_MODELS_JSON",
])
  delete env[key];
const child = spawn(
  process.env.COSYWORLD_SHARED_BINARY ||
    process.env.COSYWORLD_SMOKE_BINARY ||
    orchestratorBinary(),
  [],
  { cwd: resolve("v2/orchestrator-rust"), env, stdio: "ignore" },
);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  for (let n = 0; ; n++) {
    try {
      if ((await fetch(`${origin}/auth/account`)).ok) break;
    } catch {}
    if (n > 60) throw new Error("server did not start");
    await delay(500);
  }
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  });
  const open = async (stranger = false) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    if (stranger)
      await context.addInitScript(() => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
        new MutationObserver((records) => {
          for (const record of records)
            for (const added of record.addedNodes)
              if (added.classList?.contains("title-intro"))
                sessionStorage.setItem(
                  "smoke.intros",
                  String(Number(sessionStorage.getItem("smoke.intros")) + 1),
                );
        }).observe(document, { childList: true, subtree: true });
      });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    return { context, page, errors };
  };

  const host = await open();
  await host.page.goto(origin);
  await host.page.evaluate(async () =>
    (await import("/card-game/shared-auth.mjs")).passkey(true),
  );
  await host.page.reload();
  await host.page.locator("#toolbar-menu-button").click();
  await host.page.locator("#shared-worlds-button").click();
  await host.page
    .getByRole("button", { name: "Share this world", exact: true })
    .click();
  await host.page.waitForFunction(() =>
    new URL(location.href).searchParams.get("world"),
  );
  const world = new URL(host.page.url()).searchParams.get("world");

  const guest = await open(true);
  const { page } = guest;
  const state = () =>
    page.evaluate(() => ({
      path: location.pathname + location.search,
      invite: sessionStorage.getItem("cosyworld.invite"),
      intros: Number(sessionStorage.getItem("smoke.intros")),
      intro: Boolean(document.querySelector(".title-intro")),
      menu: Boolean(document.querySelector(".world-menu:popover-open")),
      plus: [...document.querySelectorAll(".world-menu .seat-open")].map(
        (b) => !b.disabled,
      ),
    }));
  const inviteShown = () =>
    page.waitForFunction(() =>
      document.querySelector(".world-menu:popover-open .slot-mark"),
    );

  await page.goto(`${origin}/?world=${world}`);
  await page.getByRole("button", { name: "Create a passkey" }).click();
  await inviteShown();
  let now = await state();
  assert.equal(now.path, "/");
  assert.equal(now.invite, world);
  assert.equal(now.intros, 0, "the redirect plays no title");
  assert.equal(now.intro, false);
  assert.equal(now.menu, true, "the menu opens on the friend's world");

  await page.mouse.click(195, 700);
  await page.waitForFunction(
    () => !document.querySelector(".world-menu:popover-open"),
  );
  assert.equal((await state()).invite, world, "the first tap keeps the invite");
  await page.locator("#toolbar-menu-button").click();
  await inviteShown();
  await page.waitForFunction(() =>
    document.querySelector(
      ".world-menu:popover-open .seat-open:not([disabled])",
    ),
  );
  const refused = await page.evaluate(async (id) => {
    const { request } = await import("/card-game/shared-auth.mjs");
    const send = (avatar) =>
      request(`/card-game/shared/worlds/${id}/command`, {
        op: "claim",
        avatar,
      }).then(
        () => "claimed",
        (error) => error.message,
      );
    return [await send("ada"), await send("nell")];
  }, world);
  assert(
    refused.every((m) => /hidden from you/.test(m)),
    `only the invite's avatar opens: ${refused}`,
  );
  assert.equal((await state()).intros, 0);
  await page.locator(".world-menu .seat-open").click();
  for (let n = 0; n < 6; n++) {
    const label = await page
      .locator("#avatar-bring")
      .getAttribute("aria-label");
    if (/^Bring to/.test(label)) break;
    await page.locator("#avatar-bring").click();
    await delay(500);
  }
  await page.locator("#avatar-bring").click();
  await page.waitForFunction(
    (id) => new URL(location.href).searchParams.get("world") === id,
    world,
  );
  await page.locator(".title-intro").waitFor();
  await delay(1500);
  now = await state();
  assert.equal(now.intros, 1, "the title plays once for the whole join");
  assert.equal(now.invite, null, "joining spends the invite");
  const kept = await page.evaluate(async () =>
    (await import("/card-game/shared-auth.mjs")).request(
      "/card-game/shared/worlds",
    ),
  );
  assert.equal(
    kept.unlocked.length,
    2,
    "the free avatar stays with the passkey",
  );
  assert(kept.worlds.some((row) => row.id === world && row.actor !== "vale"));
  assert.deepEqual(guest.errors, []);
  assert.deepEqual(host.errors, []);
  console.log("invite link smoke ok");
} finally {
  await browser?.close();
  child.kill("SIGTERM");
}
