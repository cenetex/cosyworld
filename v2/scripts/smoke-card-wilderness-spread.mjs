import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { availableCards } from "../card-game/cards.mjs";
import { nameOf, wildernessSpread } from "../card-game/rules.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { readyActionButton, selectCard } from "./card-browser-helpers.mjs";

const server = createServer();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [seed, width] of [[4, 1440], [2, 390], [2, 320]]) {
    const world = createWorld({ seed });
    world.actors.vale.place = "forest-trail";
    const orb = "wilderness-earth-orb";
    world.items[orb].holder = "forest-trail";
    world.usedUp = world.usedUp.filter((id) => id !== orb);
    const expected = wildernessSpread(world, "vale");
    assert(expected?.atDoor);
    const touch = width <= 390;
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : touch ? 844 : 900 }, hasTouch: touch, reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(({ save, seen }) => {
      const key = "cosyworld.reflected-shore.v1.woodland";
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
    }, { save: encodeSave(world), seen: availableCards(world) });
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=woodland`);
    await page.waitForFunction(() => !document.body.inert);
    await selectCard(page, "wilderness-mossy-crossroads", { touch });
    const enter = readyActionButton(page, "expedition");
    const spread = page.locator("#action-beat").getByRole("group", { name: "Wilderness expedition" });
    await spread.waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.deepEqual(await spread.locator("figure small").allTextContents(), ["Opening room", "Lock", "Prize"]);
    assert.deepEqual(await spread.locator("figure strong").allTextContents(),
      [nameOf(expected.room), "Earth Door", nameOf(expected.prize)]);
    await spread.locator("figure img").evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
    const output = process.env.COSYWORLD_SPREAD_FRAMES;
    if (output) {
      await mkdir(output, { recursive: true });
      await page.screenshot({ path: join(output, `woodland-spread-${touch ? "phone" : "desktop"}.png`) });
    }
    assert.ok(await spread.evaluate(el => el.getBoundingClientRect().top >= 0 && el.scrollWidth <= el.clientWidth));
    await page.keyboard.press("Escape");
    await spread.waitFor({ state: "hidden" });
    assert.equal(await page.locator("#backdrop").getAttribute("data-place"), "forest-trail");
    await selectCard(page, "wilderness-mossy-crossroads", { touch });
    await enter.click();
    await page.waitForFunction((place) => document.querySelector("#backdrop")?.dataset.place === place, expected.room);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("cosyworld.reflected-shore.v1.woodland")));
    assert.equal(saved.wilderness.active.vale.spread.prize, expected.prize);
    assert.equal(saved.wilderness.active.vale.spread.unlocked, false);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
