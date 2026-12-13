import assert from "node:assert/strict";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { chromium, webkit } from "playwright";
import { createServer } from "../card-game/serve.mjs";

async function play(engine, url) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    if (url.startsWith("file:")) {
      await page.route(/^https?:/, (route) => {
        errors.push(route.request().url());
        return route.abort();
      });
    }
    const mode = (state) =>
      page.waitForSelector("#view[data-mode=" + state + "]");
    const camera = (shot) =>
      page.waitForSelector("#view[data-camera=" + shot + "]");
    await page.goto(url);
    await mode("intro");
    const canvas = page.locator("#view");
    const paint = await canvas.getAttribute("data-paint");
    const gpu = await page.evaluate(() =>
      Boolean(document.createElement("canvas").getContext("webgl2")),
    );
    if (gpu) {
      assert.equal(paint, "trace/trace");
      const pip = await page.evaluate(() =>
        Boolean(globalThis.inkModels?.["assets/black-pond/cast/pip.glb"]),
      );
      assert.equal(await canvas.getAttribute("data-pip"), pip ? "ink" : "none");
    }
    await page.click("#start");
    await mode("playing");
    await page.click("#pause");
    await mode("paused");
    await page.click("#pause");
    await mode("choose");
    await page.click("#high");
    await camera("face");
    assert.match(await page.locator("#live").textContent(), /lower/);
    await mode("choose");
    await page.click("#low");
    await camera("hand");
    await camera("key");
    await mode("end");
    assert.equal(await canvas.getAttribute("data-paint"), paint);
    await page.click("#start");
    await mode("playing");
    await camera("vista");
    assert.deepEqual(errors, []);
    console.log(engine.name(), paint, "both cards and replay passed");
  } finally {
    await browser.close();
  }
}

const server = createServer();
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = process.argv[2]
    ? pathToFileURL(process.argv[2]).href
    : "http://127.0.0.1:" +
      server.address().port +
      "/card-game/black-pond/ink/glass.html";
  await Promise.all([play(chromium, url), play(webkit, url)]);
} finally {
  server.close();
}
