import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { clearSelection, readyActionButton, revealOpening, selectCard, tapCard } from "./card-browser-helpers.mjs";

const world = createWorld({ opening: false, seed: 17 });
world.actors.vale.place = "attic";
world.actors.vale.visited = [...new Set([...world.actors.vale.visited, "attic"])];
world.actors.vale.arcana = { proved: [], did: [], questCount: 5, readings: 0 };
world.actors.moth.trust.vale = 1;
world.actors.vale.levelQuest = { level: 3, since: 0, target: "attic", earned: [], pendingRest: true };

const output = new URL("../../output/quest/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [width, height] of [[390, 688]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const table = "sanctuary-" + width;
    const key = "cosyworld.reflected-shore.v1." + table;
    await page.addInitScript(([key, save]) => {
      localStorage.setItem(key, save);
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, [key, encodeSave(world)]);
    await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=${table}`);
    await revealOpening(page);
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const personal = page.locator('#hand [data-quest-id="quest:0"] > .want-card');
    const wait = readyActionButton(page, "wait");
    for (const label of ["Wait", "Sleep"]) {
      await clearSelection(page);
      await selectCard(page, "vale");
      await personal.waitFor();
      await tapCard(personal);
      await wait.waitFor();
      const caption = label === "Wait" ? "Wait here, then sleep to level up" : "Sleep here to level up";
      assert.equal(await page.locator("#action-beat .action-beat-text").innerText(), caption);
      assert.equal(await wait.textContent(), label);
      assert.equal((await saved()).actors.vale.arcana.questCount, 5);
      await page.screenshot({ path: new URL(`sanctuary-${label.toLowerCase()}.png`, output).pathname });
      const before = (await saved()).turn;
      await wait.click();
      await page.waitForFunction(([k, t]) => JSON.parse(localStorage.getItem(k)).turn > t, [key, before]);
      if (label === "Wait") await revealOpening(page);
    }
    await page.waitForFunction(() => document.body.dataset.cardSpread === "dream");
    await page.locator("#hand .want-frame:not([hidden])").nth(2).waitFor();
    assert.equal((await saved()).actors.vale.arcana.questCount, 6);
    assert.equal((await saved()).actors.vale.arcana.readings, 0);
    await page.screenshot({ path: new URL("sanctuary-dream.png", output).pathname });
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Sanctuary passed at", width);
  }
} finally {
  await browser.close();
  server.close();
}
