import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";

const server = createServer();
const browser = await chromium.launch({
  args: [
    "--enable-unsafe-webgpu",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--enable-features=Vulkan",
  ],
});
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  const errors = [],
    files = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  page.on("response", (r) => {
    if (r.url().endsWith(".glb")) files.push(r.status());
  });
  await page.goto(
    "http://127.0.0.1:" +
      server.address().port +
      "/card-game/black-pond/travellers.html",
  );
  const click = (selector) => page.locator(selector).click();
  async function loaded() {
    await page.locator("output[data-ready]").waitFor({ state: "attached" });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert.equal(
      await page.evaluate(() =>
        document.querySelector("canvas").getContext("webgl2").getError(),
      ),
      0,
    );
  }
  async function inspectWardrobe() {
    await click("#inspect");
    assert.equal(
      await page.locator("#wearer").textContent(),
      await page.locator("h1").textContent(),
    );
    assert.ok((await page.locator("#wardrobe li[data-tier]").count()) >= 3);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#wardrobe").isVisible(), false);
  }
  await loaded();
  await inspectWardrobe();
  await click("#play");
  assert.equal(
    await page.locator("#painted").getAttribute("aria-pressed"),
    "true",
  );
  await click("#compare");
  await loaded();
  assert.ok(await page.isDisabled("#group"));
  await page.locator("canvas").press("ArrowRight");
  await page.locator("canvas").press("ArrowUp");
  await click("summary");
  await page.selectOption("#face", "wink");
  await page.fill("#dusk", "85");
  await loaded();
  await page.setViewportSize({ width: 390, height: 844 });
  await loaded();
  await page.keyboard.press("Escape");
  await page.locator("canvas").press("Home");
  assert.equal(await page.inputValue("#pitch"), "0");
  assert.equal(await page.inputValue("#face"), "idle");
  await click("#original");
  assert.ok(await page.isDisabled("#dusk"));
  await click("#painted");
  await page.setViewportSize({ width: 1280, height: 800 });
  await click("#zoom");
  await click("summary");
  await click("#materials");
  await click("#wind");
  assert.equal(await page.locator("#compute").isVisible(), false);
  await click("#wind");
  await click("#compute");
  await page.waitForFunction(
    () => !document.querySelector("#compute").disabled,
  );
  assert.equal(await page.isChecked("#compute"), true);
  await click("summary");
  await click("#group");
  await loaded();
  assert.deepEqual(files, [200, 206, 206, 206]);
  assert.equal(
    await page.locator("output").innerText(),
    "Mara · Vale · Iris · Rue",
  );
  await click("#walk");
  await loaded();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("#group");
  await loaded();
  await click("[value=ada]");
  await loaded();
  assert.equal(await page.locator("#walk").textContent(), "Roll");
  assert.equal(await page.isDisabled("#wind"), true);
  await click("#walk");
  await loaded();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () => document.querySelector("#play").textContent === "Play",
  );
  const delta = await page.evaluate(async () => {
    const { cloth } = await import("./cloth.mjs");
    const { createClothCompute } = await import("./cloth-compute.mjs");
    let failed = false,
      pending,
      maximum = 0;
    const fail = () => {
      failed = true;
    };
    const device = await createClothCompute(fail);
    const proxy = {
      solve: (...args) => (pending = device.solve(...args)),
      fail,
    };
    const cpu = cloth(),
      gpu = cloth();
    try {
      for (let i = 0; i < 30; i++) {
        const dt = (1 + (i % 4)) / 60,
          wind = 2.5 + 0.2 * Math.sin(i);
        const a = cpu.simulate(dt, wind, 0.3);
        gpu.simulate(dt, wind, 0.3, proxy);
        await pending;
        await Promise.resolve();
        await Promise.resolve();
        const b = gpu.simulate(Number.EPSILON, wind, 0.3);
        maximum = Math.max(maximum, ...a.map((v, k) => Math.abs(v - b[k])));
      }
      if (failed) throw Error("Compute failed");
      return maximum;
    } finally {
      device.dispose();
    }
  });
  assert.ok(delta < 0.00001, "CPU / WebGPU difference in metres " + delta);
  await click(".greek-link");
  await loaded();
  assert.equal(await page.locator("nav select option").count(), 110);
  await inspectWardrobe();
  assert.equal(await page.locator("h1").innerText(), "Antigone");
  await click("#group");
  await loaded();
  assert.equal(
    await page.locator("output").innerText(),
    "Ismene · Antigone · Creon · Theban Guard",
  );
  await click("#group");
  await loaded();
  await page.selectOption("nav select", "greek-story-euripides-cyclops-second");
  await loaded();
  assert.equal(await page.locator("h1").innerText(), "Polyphemus");
  await click("#zoom");
  await click("#compare");
  await loaded();
  assert.ok(await page.isDisabled("#group"));
  await click("#painted");
  await page.setViewportSize({ width: 740, height: 350 });
  await loaded();
  await click("header a:first-child");
  await loaded();
  assert.equal(await page.locator("h1").innerText(), "Vale");
  assert.deepEqual(errors, []);
  console.log(
    "Traveller studio passed. Maximum cloth difference in metres",
    delta,
  );
} finally {
  await browser.close();
  server.close();
}
