import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { selectCard, clearSelection, readyActionButton } from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const output = new URL("../../output/hand-art/", import.meta.url);
await mkdir(output, { recursive: true });
const world = createWorld({ opening: false, seed: 17 });
const vale = world.actors.vale;
vale.place = world.actors.moth.place = "pond";
vale.visited.push("pond");
world.actors.keeper.place = "station";
world.items.cloth.holder = "vale";
world.items.lamp.holder = "moth";
world.actors.moth.trust.vale = 1;
vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
vale.levelQuest = { level: 2, since: 0, target: "pond", earned: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 }, reducedMotion: "reduce", hasTouch: true });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(([save, seen]) => {
    const key = "cosyworld.reflected-shore.v1.hand-art";
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
    localStorage.setItem(key + ".seen", JSON.stringify(seen));
    localStorage.setItem("cosyworld.dialogue.sound", "off");
    localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
  }, [encodeSave(world), availableCards(world)]);
  await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
  await page.goto(`http://127.0.0.1:${server.address().port}/?table=hand-art`);
  await page.locator('#hand[data-cooling="false"]').waitFor();
  const shot = async (name) => {
    await page.mouse.move(0, 0);
    await page.waitForTimeout(600);
    await page.screenshot({ path: new URL(name + ".png", output).pathname });
    const faults = await page.evaluate(() => {
      const problems = [], dialogue = document.querySelector(".dialogue").getBoundingClientRect();
      for (const card of document.querySelectorAll("#hand .card-frame:not([hidden]) > .card")) {
        const box = card.getBoundingClientRect(), id = card.dataset.card || card.dataset.questId;
        if (box.bottom > innerHeight || (box.bottom > dialogue.top && box.top < dialogue.bottom))
          problems.push(id + " behind caption or viewport");
        if (card.dataset.picked === "true" || card.dataset.selected === "true")
          if (box.left < 0 || box.right > innerWidth) problems.push(id + " off screen");
        const img = card.querySelector(".art img");
        if (!img || !card.matches(".avatar, .item")) continue;
        const part = key => Number(img.style.getPropertyValue("--" + key)) || 1;
        const art = img.parentElement;
        if (!img.naturalWidth || img.offsetWidth * part("silhouette-width") > art.clientWidth + 1 ||
            img.offsetHeight * part("figure-height") > art.clientHeight + 1)
          problems.push(id + " cut off inside frame");
      }
      const floor = Math.min(dialogue.top, document.querySelector(".play-dock").getBoundingClientRect().top);
      for (const figure of document.querySelectorAll(".cast .portrait:not([data-shore-model])"))
        if (figure.getBoundingClientRect().bottom > floor + 1) problems.push(figure.dataset.avatar + " behind hand");
      return problems;
    });
    assert.deepEqual(faults, [], name);
  };
  await selectCard(page, "station", { touch: true });
  await readyActionButton(page, "move").waitFor();
  await shot("station");
  await clearSelection(page);
  await selectCard(page, "vale", { touch: true });
  await page.locator('#hand .want-card[data-quest-id="quest:0"]').tap();
  await page.locator(".action-beat-text").filter({ hasText: "Select Black pond, then tap the small card" }).waitFor();
  for (const [width, height] of [[1440, 800], [1024, 768], [390, 844], [320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await shot("quest-"+width);
  }
  vale.arcana.questCount = 2;
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(save => localStorage.setItem("cosyworld.reflected-shore.v1.hand-art", save), encodeSave(world));
  await page.reload();
  await page.locator('#hand[data-cooling="false"]').waitFor();
  await selectCard(page, "vale", { touch: true });
  const card = page.locator('#hand .want-card[data-quest-id="quest:0"]');
  await card.tap();
  await page.locator(".action-beat-text").filter({ hasText: "Rest at a sanctuary to level up" }).waitFor();
  assert.equal(await card.locator(".quest-verb").textContent(), "Level II");
  assert.equal(await page.locator("#hand .level-base").count(), 0);
  await shot("rest-1024");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("rest-390");
  assert.deepEqual(errors, []);
  console.log("Black Pond hand art and stage framing passed.");
} finally {
  await browser.close();
  server.close();
}
