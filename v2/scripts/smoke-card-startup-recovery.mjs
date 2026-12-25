// Fault the real entry flow, then retry in a clean document with the same URL.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { publicAssets } from "../card-game/public-assets.mjs";
import { createServer } from "../card-game/serve.mjs";
import { bundleAssets, writeBundle } from "./build-card-bundle.mjs";
await writeBundle();
const server = createServer();
const bundled = createServer({
  page: "bundle/index.html",
  assetList: [...publicAssets, ...bundleAssets()],
});
for (const each of [server, bundled])
  await new Promise((resolve) => each.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
});
const cardShows = async (page, seen, step) => {
  const card = page.locator("#hand .card").first();
  try {
    await card.waitFor();
  } catch (error) {
    const state = await Promise.race([
      page.evaluate(() => ({
        ready: document.readyState,
        tries: sessionStorage.getItem("cosyworld.start-tries"),
        opened: document.documentElement.dataset.tableLoaded === "true",
        inert: document.body?.inert,
        intro: document.querySelector(".title-intro")?.dataset.phase,
        cards: document.querySelectorAll("#hand .card").length,
        line: document.querySelector("#speech-row")?.innerText.replace(/\s+/gu, " ").trim(),
        sheets: [...document.querySelectorAll('link[rel="stylesheet"]')].map(
          (link) => `${link.getAttribute("href")} ${link.sheet ? "in" : "missing"}`,
        ),
      })),
      new Promise((resolve) => setTimeout(resolve, 5000, "the page does not answer")),
    ]).catch((failure) => failure.message);
    console.error(
      `No card ${step}: ${JSON.stringify(
        { state, loads: seen.loads, pending: [...seen.pending.values()], console: seen.console.slice(-20) },
        null,
        2,
      )}`,
    );
    throw error;
  }
};
try {
  for (const width of [1440, 390]) {
    for (const stage of ["table", "local", "module", "bundle", "style"]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false }),
        );
      });
      const target =
        stage === "table"
          ? "**/card-game/app.mjs"
          : stage === "module"
            ? "**/card-game/page-fade.mjs"
            : stage === "bundle"
              ? "**/card-game/bundle/app-*.mjs"
              : stage === "style"
              ? "**/card-game/bundle/style.css"
              : "**/card-game/local-service.mjs";
      const seen = { loads: 0, pending: new Map(), console: [] };
      page.on("request", (request) => {
        if (request.isNavigationRequest()) seen.loads += 1;
        seen.pending.set(request, new URL(request.url()).pathname);
      });
      for (const end of ["requestfinished", "requestfailed"])
        page.on(end, (request) => seen.pending.delete(request));
      page.on("console", (message) => seen.console.push(`${message.type()} ${message.text()}`));
      await page.route(target, async (route) => {
        if (["module", "bundle", "style"].includes(stage)) await route.abort();
        else if (stage === "table") {
          await new Promise((resolve) => setTimeout(resolve, 250));
          await route.fulfill({
            contentType: "text/javascript",
            body: 'document.querySelector(".dialogue").hidden = true; throw new Error("Injected startup failure");',
          });
        } else
          await route.fulfill({
            contentType: "text/javascript",
            body: 'export async function setupLocalService() { throw new Error("Injected local failure"); }',
          });
      });
      const { port } = (["bundle", "style"].includes(stage) ? bundled : server).address();
      const url = `http://127.0.0.1:${port}/?intro=1`;
      await page.goto(url);
      const retry = page.locator("#dialogue-advance");
      await retry.waitFor({ state: "visible" });
      assert.equal((await retry.textContent()).trim(), "Try again");
      assert.equal(seen.loads, 4, "three quiet loads come before Try again");
      assert.equal(await retry.getAttribute("aria-label"), "Try again");
      assert.equal(await page.evaluate(() => document.body.inert), false);
      assert.equal(await page.locator(".title-intro").count(), 0);
      // A stale intro continuation must not recreate its overlay or eat keys.
      await page.waitForTimeout(600);
      assert.equal(await page.locator(".title-intro").count(), 0);
      await page.evaluate(() =>
        localStorage.setItem("startup-kept", "saved data"),
      );
      await retry.focus();
      await page.unroute(target);
      await Promise.all([
        page.waitForNavigation(),
        page.keyboard.press("Enter"),
      ]);
      assert.equal(page.url(), url);
      await cardShows(page, seen, "after Try again");
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        () => !document.body.inert && !document.querySelector(".title-intro"),
      );
      assert.equal(
        await page.evaluate(() => localStorage.getItem("startup-kept")),
        "saved data",
      );
      let lost = 0;
      await page.route(target, (route) => (lost++ ? route.continue() : route.abort()));
      await page.reload({ waitUntil: "commit" });
      await cardShows(page, seen, "after one lost file");
      assert(lost > 1, "the lost file is asked for again");
      assert.equal(seen.loads, 7, "one lost file heals with one quiet load");
      assert.deepEqual(errors, []);
      console.log(`${stage} startup failure/retry passed at ${width}px`);
      await page.close();
    }
  }
} finally {
  await browser.close();
  for (const each of [server, bundled])
    await new Promise((resolve) => each.close(resolve));
}
