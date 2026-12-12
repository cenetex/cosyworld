import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { LANDING, FARE, FAR_BANK } from "../card-game/world/aether.mjs";
import { readyActionButton, revealOpening, selectCard } from "./card-browser-helpers.mjs";

const world = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
world.actors.vale.place = LANDING;
world.actors.vale.visited.push(LANDING);
world.items[FARE].holder = "vale";
world.opened = { [LANDING]: ["vale"] };

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultTimeout(12000);
    const table = "ferry-" + width;
    const key = "cosyworld.reflected-shore.v1." + table;
    await page.addInitScript(([key, save]) => {
      localStorage.setItem(key, save);
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, [key, encodeSave(world)]);
    await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=${table}`);
    await revealOpening(page);
    await selectCard(page, FAR_BANK);
    const cross = readyActionButton(page, "expedition");
    const fare = page.locator("#action-beat").getByRole("group", { name: "Underworld ferry" });
    await fare.waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.match(await page.locator(".action-beat-note").innerText(), /spends the Obols.*free/);
    await page.keyboard.press("Escape");
    await fare.waitFor({ state: "hidden" });
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    assert.equal((await saved()).items[FARE].holder, "vale");
    await selectCard(page, FAR_BANK);
    await cross.click();
    await page.waitForFunction(([key, bank]) =>
      JSON.parse(localStorage.getItem(key)).actors.vale.place === bank, [key, FAR_BANK]);
    assert.notEqual((await saved()).items[FARE].holder, "vale");
    await page.close();
    console.log("Underworld ferry passed at", width);
  }
} finally {
  await browser.close();
  server.close();
}
