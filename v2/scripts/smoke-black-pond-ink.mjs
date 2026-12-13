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
    await page.goto(url + "?classic=1");
    await page.waitForFunction(
      () => document.querySelector("#view").width > 300,
    );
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
    await click("#cast");
    await camera("face");
    await page.selectOption("#actor", "7");
    await wait('#cast span:text-is("Sage")');
    await wait('#view[data-renderer="trace"][data-model="ada"]');
    await click('[data-finish="paint"]');
    await wait('#view[data-renderer="paint"]');
    await click('[data-finish="drawn"]');
    await wait('#view[data-renderer="drawn"]');
    await click('[data-finish="trace"]');
    await wait('#view[data-model="ada"]');
    await page.mouse.move(490, 300);
    await page.mouse.down();
    await page.mouse.move(260, 300, { steps: 6 });
    await page.mouse.up();
    assert.ok(Number(await page.locator("#yaw").inputValue()) < 0);
    await camera("face");
    await click("#voice");
    await wait('#voice[aria-pressed="true"]');
    await click('[data-camera="wide"]');
    await click("#carry");
    await wait('#carry span:text-is("Pick up")');
    await click('[data-group="greek"]');
    await wait('#cast span:text-is("Antigone")');
    await wait('#view[data-model="greek-antigone"]');
    assert.equal(await time(), "1000");
    assert.equal(await page.locator("#actor option").count(), 110);
    await page.selectOption("#actor", { label: "Polyphemus" });
    await click('[data-camera="face"]');
    await wait('#view[data-model="greek-story-euripides-cyclops-second"]');
    await click("#pencil");
    await click('[data-group="shore"]');
    await page.fill("#seed", "9999");
    await page.press("#seed", "Enter");
    await wait('#cast span:text-is("Resident 9999")');
    await click("#next");
    await wait('#cast span:text-is("Resident 0")');
    await click("#prev");
    await wait('#cast span:text-is("Resident 9999")');
    await click("#pencil");
    if (url.startsWith("file:")) await wait('#view[data-model="guest-9999"]');
    else await wait('#view[data-renderer="missing"]');
    await click('[data-group="greek"]');
    await wait('#view[data-model="greek-story-euripides-cyclops-second"]');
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
      await wait(
        '#view[data-renderer="trace"][data-model="greek-story-euripides-cyclops-second"]',
      );
      const outside = await page
        .locator("button:visible,input:visible,select:visible")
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
    await click("#dismiss");
    await wait('#cast[aria-expanded="false"]');
    await click("#cross");
    await wait('#view[aria-label^="Mirror Attic"]');
    await wait('#cast span:text-is("Polyphemus")');
    await page.goto(url);
    const first = url.startsWith("file:") ? "mara" : "vale";
    await wait('#view[data-renderer="trace"][data-model="' + first + '"]');
    await page.emulateMedia({ reducedMotion: "reduce" });
    await wait("#view[data-scene-paths]");
    const cameras = new Set();
    for (const key of ["glass", "oil", "cloth", "lamp"]) {
      await page.selectOption("#explore", key);
      await camera(key);
      await wait('#view[data-framed="' + key + '"]');
      const frame = await page.locator("#view").evaluate((el) => el.dataset);
      assert(Number(frame.scenePaths) > 3000);
      cameras.add(frame.camera);
    }
    assert.equal(cameras.size, 4);
    await click('[data-camera="wide"]');
    await camera("wide");
    if (await page.locator("#studio").isHidden()) await click("#cast");
    await click('[data-group="pond"]');
    await page.selectOption("#actor", "1");
    await wait('#view[data-model="mara"]');
    await click('[data-camera="face"]');
    await click('[data-finish="paths"]');
    await wait('#view[data-renderer="paths"]');
    const count = () => page.locator("#view").getAttribute("data-paths");
    const marks = await count();
    assert.ok(Number(marks) > 100);
    const range = async (id, v) => {
      await page.locator("#" + id).evaluate((el, value) => {
        el.value = value;
        el.dispatchEvent(new Event("input"));
      }, v);
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
    };
    const pixels = () =>
      page.locator("#view").evaluate((el) => {
        const ctx = el.getContext("2d");
        const { data } = ctx.getImageData(
          Math.floor(el.width / 2) - 100,
          Math.floor(el.height * 0.45) - 50,
          200,
          100,
        );
        return data.reduce((n, v) => (31 * n + v) >>> 0, 0);
      });
    const right = await pixels();
    await range("yaw", -42);
    assert.notEqual(await pixels(), right);
    const light = await pixels();
    await range("weight", 170);
    assert.notEqual(await pixels(), light);
    await click('[data-camera="hand"]');
    await range("time", 420);
    const grip = await pixels();
    await range("time", 620);
    assert.notEqual(await pixels(), grip);
    assert.equal(await count(), marks);
    await click('[data-finish="trace"]');
    await click("#place");
    await camera("vista");
    await wait('#view[data-model="greek-academy-socrates"]');
    await click("#cross");
    await camera("talk");
    await click("#flame");
    await wait('output:has-text("shared the dark")');
    await click("#flame");
    await click("#carry");
    await camera("wide");
    await wait('#cross span:text-is("Replay")');
    await click("#cross");
    await camera("vista");
    await click("#place");
    await wait('#view[data-model="mara"][data-shot="hand"]');
    assert.equal(await time(), "620");
    assert.equal(await count(), marks);
    if (!url.startsWith("file:")) {
      await click('[data-camera="face"]');
      await click('[data-group="spirits"]');
      await wait('#view[data-model="moth"][data-renderer="trace"]');
      assert.equal(await page.locator("#wardrobe").isVisible(), false);
      await click("#next");
      await wait('#view[data-model="keeper"]');
      await click('[data-finish="paths"]');
      await wait('#view[data-renderer="paths"]');
      assert(Number(await count()) > 0);
      await click('[data-finish="drawn"]');
      await wait('#view[data-renderer="drawn"]');
      await click('[data-finish="trace"]');
      await click('[data-group="void"]');
      await page.selectOption("#actor", { label: "Claude" });
      await wait('#view[data-model="elysium-claude"][data-renderer="trace"]');
      assert.equal(await page.locator("#wardrobe").isVisible(), true);
      assert.ok((await page.locator("#wardrobe li").count()) >= 4);
      await click('[data-group="pond"]');
      await wait('#view[data-model="mara"]');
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
