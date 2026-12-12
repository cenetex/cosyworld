import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { clearSelection, readyActionButton, revealOpening, selectCard } from "./card-browser-helpers.mjs";

const world = createWorld({ seed: 17 });
world.actors.vale.place = "pond";
world.actors.vale.visited.push("pond");
world.actors.vale.arcana = { proved: [], did: [], questCount: 3, readings: 0 };
world.items.oil.holder = "vale";

const output = new URL("../../output/quest/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const table = "assist-" + width;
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
    const assist = readyActionButton(page, "assist");
    await selectCard(page, "oil");
    await assist.waitFor();
    await page.screenshot({ path: new URL(`choice-${width}.png`, output).pathname });
    await assist.click();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.levelQuest?.assist?.source === "oil", key);
    assert.equal((await saved()).actors.vale.arcana.questCount, 3);
    await revealOpening(page);
    await selectCard(page, "vale");
    await personal.waitFor();
    await personal.click();
    await readyActionButton(page, "unassist").waitFor();
    await page.screenshot({ path: new URL(`assist-${width}.png`, output).pathname });
    await readyActionButton(page, "unassist").click();
    await page.waitForFunction(k => !JSON.parse(localStorage.getItem(k)).actors.vale.levelQuest.assist, key);
    assert.equal((await saved()).actors.vale.arcana.questCount, 3);
    await revealOpening(page);
    await clearSelection(page);
    await selectCard(page, "pond");
    await assist.click();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.levelQuest?.assist?.source === "pond", key);
    const route = (await saved()).actors.vale.levelQuest.assist;
    assert.equal(route.kind, "route");
    await revealOpening(page);
    await selectCard(page, route.want.target);
    await readyActionButton(page, "move").click();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.arcana.questCount === 4, key);
    assert.equal((await saved()).actors.vale.levelQuest.assist, undefined);
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Assist passed at", width);
  }
} finally {
  await browser.close();
  server.close();
}
