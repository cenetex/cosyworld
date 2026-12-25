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
try {
  for (const width of [1440, 390]) {
    for (const stage of ["table", "local", "module", "bundle"]) {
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
              : "**/card-game/local-service.mjs";
      let loads = 0;
      page.on("request", (request) => {
        if (request.isNavigationRequest()) loads += 1;
      });
      await page.route(target, async (route) => {
        if (stage === "module" || stage === "bundle") await route.abort();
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
      const { port } = (stage === "bundle" ? bundled : server).address();
      const url = `http://127.0.0.1:${port}/?intro=1`;
      await page.goto(url);
      const retry = page.locator("#dialogue-advance");
      await retry.waitFor({ state: "visible" });
      assert.equal((await retry.textContent()).trim(), "Try again");
      assert.equal(loads, 4, "three quiet loads come before Try again");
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
      await page.locator("#hand .card").first().waitFor();
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        () => !document.body.inert && !document.querySelector(".title-intro"),
      );
      assert.equal(
        await page.evaluate(() => localStorage.getItem("startup-kept")),
        "saved data",
      );
      await page.route(target, (route) => route.abort(), { times: 1 });
      await page.reload({ waitUntil: "commit" });
      await page.locator("#hand .card").first().waitFor();
      assert.equal(loads, 7, "one lost file heals with one quiet load");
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
