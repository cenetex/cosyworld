import assert from "node:assert/strict";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import { chromium, webkit } from "playwright";
import { createServer } from "../card-game/serve.mjs";

async function check(engine, url) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const click = async (selector) =>
      page.locator(selector).click({ timeout: 5000 });
    const wait = async (selector) =>
      page.waitForSelector(selector, { timeout: 8000 });
    const camera = (name) => wait('canvas[data-shot="' + name + '"]');
    await page.goto(url);
    await camera("wide");
    await page.mouse.click(440, 420);
    await camera("hand");
    await click("#play");
    await wait('#play[aria-label="Play"]');
    const time = () => page.locator("#time").inputValue();
    const hold = await time();
    assert.ok(Number(hold) > 0 && Number(hold) < 650);
    await click("#pencil");
    await wait('#pencil[aria-pressed="true"]');
    assert.equal(await time(), hold);
    await click("#play");
    await camera("face");
    await camera("wide");
    await wait("#cross:enabled");
    assert.equal(await time(), "1000");
    await click("#pencil");
    await page.mouse.click(925, 120);
    await wait("h1:text-is('Mirror Attic')");
    await wait("#cross:enabled");
    assert.equal(await page.locator("#carry").isDisabled(), true);
    await click("#cross");
    await wait("h1:text-is('Black Pond')");
    await wait("#carry:enabled");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await click("#carry");
    await wait('#carry span:text-is("Set down")');
    await click("#cross");
    await wait("h1:text-is('Mirror Attic')");
    assert.equal(await page.locator("#cross").isDisabled(), true);
    await click("#flame");
    await click("#cross");
    await wait("h1:text-is('Black Pond')");
    assert.equal(await page.locator("#cross").isDisabled(), true);
    await click("#flame");
    await wait("#cross:enabled");
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      for (const name of ["hand", "face", "wide"]) {
        await click('[data-camera="' + name + '"]');
        await camera(name);
      }
      const outside = await page
        .locator("button:visible,input")
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const r = node.getBoundingClientRect();
              return (
                r.left < 0 ||
                r.right > innerWidth + 0.5 ||
                r.bottom > innerHeight + 0.5
              );
            })
            .map((n) => n.outerHTML),
        );
      assert.deepEqual(outside, []);
    }
    assert.deepEqual(errors, []);
    console.log(engine.name(), "passed", url);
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
      "/card-game/black-pond/ink/index.html";
  await Promise.all([check(chromium, url), check(webkit, url)]);
} finally {
  server.close();
}
