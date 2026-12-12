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
  COSYWORLD_BOT_TOKEN: crypto.randomUUID(),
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

  const application = "123456789012345678";
  const guild = "100000000000000001";
  const bot = async (path, body) => {
    const response = await fetch(origin + path, {
      method: "POST",
      headers: { authorization: "Bearer " + env.COSYWORLD_BOT_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200, path);
    return response.json();
  };
  const serverName = "Blue Lanterns";
  await bot("/discord/installs", { application, guilds: [{ id: guild, name: serverName }] });
  const { id: world, path } = await bot("/discord/world", { guild });
  assert.equal(path, "/?world=" + world);

  const host = await open();
  await host.page.goto(origin);
  await host.page.locator("#toolbar-menu-button").click();
  const installText = "To create a new world, install the app on your Discord server.";
  const install = host.page.getByRole("link", { name: installText, exact: true });
  assert.equal((await install.innerText()).trim(), "Add to Discord");
  assert.equal(await install.getAttribute("aria-label"), installText);
  assert.equal(await install.getAttribute("title"), installText);
  const url = new URL(await install.getAttribute("href"));
  assert.equal(url.origin, "https://discord.com");
  assert.equal(url.searchParams.get("client_id"), application);
  await host.page.goto(origin + path);
  await host.page.getByRole("button", { name: "Create a passkey" }).click();
  await host.page.locator('#lobby-worlds[aria-pressed="true"]').waitFor();
  assert.equal(await host.page.locator(".lobby-server").innerText(), serverName);
  assert(!(await host.page.locator(".lobby-board").innerText()).includes(serverName));
  assert.equal((await host.page.locator("#lobby-play").innerText()).trim(), "Join");
  await host.page.locator("#lobby-play").click();
  await host.page.waitForURL(origin + path);
  await host.page.locator("#toolbar-menu-button").waitFor();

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
  const lobby = () => page.evaluate(async () =>
    (await import("/card-game/shared-auth.mjs")).request("/card-game/shared/lobby"));
  const worldTab = page.locator('#lobby-worlds[aria-pressed="true"]');
  await page.goto(origin + path);
  await page.getByRole("button", { name: "Create a passkey" }).click();
  await worldTab.waitFor();
  assert.equal(await page.locator(".lobby-server").innerText(), serverName);
  const anonymous = await lobby();
  assert.deepEqual(anonymous.servers, [], "the invitation is needed to show the server before a claim");
  assert.equal(anonymous.worlds.top.length, 1);
  for (const secret of [world, serverName, guild])
    assert(!JSON.stringify(anonymous.worlds).includes(secret));
  const now = await state();
  assert.equal(now.path, "/");
  assert.equal(now.invite, null);
  assert.equal(now.intros, 0, "the redirect plays no title");
  assert.equal(now.intro, false);
  assert.equal(now.menu, true);
  assert.deepEqual(now.plus, [], "public rooms have no manual seats");
  assert.deepEqual((await lobby()).seats, [], "a link cannot assign a character");
  await page.keyboard.press("Escape");
  await page.locator("#toolbar-menu-button").click();
  await worldTab.waitFor();
  const refused = await page.evaluate(async (id) => {
    const { request } = await import("/card-game/shared-auth.mjs");
    const refused = (path, body) => request(path, body).then(() => false, () => true);
    return [
      await refused("/card-game/shared/worlds/" + id + "/command", { op: "claim", avatar: "ada" }),
      await refused("/card-game/shared/lobby", { mode: "worlds" }),
      await refused("/card-game/shared/lobby", { mode: "worlds", world: id, avatar: "nell" }),
    ];
  }, world);
  assert.deepEqual(refused, [true, true, true]);
  await page.locator("#lobby-play").click();
  await page.waitForURL(`${origin}/?world=${world}`);
  await page.locator("#toolbar-menu-button").waitFor();
  const current = await lobby();
  assert.equal(current.seats.length, 1);
  const seat = current.seats[0];
  assert.equal(seat.id, world);
  assert.notEqual(seat.actor, "vale", "a second newcomer can share the room");
  assert(!current.unlocked.includes(seat.actor), "automatic seats are temporary");
  assert.equal((await state()).invite, null);
  await page.reload();
  await page.locator("#toolbar-menu-button").click();
  await worldTab.waitFor();
  assert.equal((await lobby()).seats[0].expiresAt, seat.expiresAt, "reloading cannot extend a claim");
  assert.equal(await page.locator("#avatar-free, #avatar-bring, #shared-worlds-button").count(), 0);
  assert.equal(await page.locator(".lobby-character").count(), 0, "a seat can only resume");
  assert.equal((await page.locator("#lobby-play").innerText()).trim(), "Resume");
  assert.doesNotMatch(await page.locator(".lobby-board").innerText(), /Your world/i);
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll(".lobby-score")];
    return rows.length && rows.every((row) => row.querySelector("img")?.naturalWidth > 0);
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({width, height: width === 390 ? 844 : 900});
    for (const tab of ["worlds", "global"]) {
      await page.locator("#lobby-" + tab).click();
      await page.locator("#world-menu").screenshot({path: "output/card-live-lobby-" + tab + "-" + width + ".png"});
    }
  }
  const unauthorized = await fetch(origin + "/discord/installs", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ application, guilds: [] }),
  });
  assert(!unauthorized.ok);
  assert.equal((await lobby()).servers.length, 1);
  await bot("/discord/installs", { application, guilds: [] });
  const removed = await lobby();
  assert.deepEqual(removed.servers, []);
  assert.deepEqual(removed.seats, []);
  assert.deepEqual(removed.worlds.top, []);
  await bot("/discord/installs", { application, guilds: [{ id: guild, name: "Renamed" }] });
  assert.equal((await bot("/discord/world", { guild })).id, world);
  assert.deepEqual(guest.errors, []);
  assert.deepEqual(host.errors, []);
  console.log("Discord installation, /who link and two new passkeys passed");
} finally {
  await browser?.close();
  child.kill("SIGTERM");
}
