import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { clearSelection, readyActionButton, revealOpening, selectCard } from "./card-browser-helpers.mjs";

const world = createWorld({ seed: 17 });
world.actors.vale.place = "pond";
world.actors.vale.visited.push("pond");
world.actors.vale.arcana = { proved: [], did: [], questCount: 3, readings: 0 };
world.actors.moth.trust.vale = 1;
world.items.oil.holder = "vale";

const output = new URL("../../output/quest/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await launchCardBrowser();
try {
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const touch = width < 700;
    const page = await browser.newPage({ hasTouch: touch, viewport: { width, height }, reducedMotion: "reduce" });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const table = "assist-" + width;
    const key = "cosyworld.reflected-shore.v1." + table;
    await page.addInitScript(([key, save, seen]) => {
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, [key, encodeSave(world), availableCards(world)]);
    await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=${table}`);
    await revealOpening(page);
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const personal = page.locator('#hand [data-quest-id="quest:0"] > .want-card');
    const assist = readyActionButton(page, "assist");
    const openRequest = async (id, name) => {
      await selectCard(page, id);
      assert.equal(await page.locator('#card-actions [data-action="assist"]').count(), 0);
      const face = page.locator(`#hand .want-card[data-quest-id="offer:${id}"]`);
      const folded = await face.evaluate((el, id) => {
        const owner = document.querySelector(`#hand [data-card="${id}"]`).getBoundingClientRect();
        const back = el.getBoundingClientRect();
        const x = owner.left - 22, y = back.top + back.height / 2;
        return {
          x, y, width: el.offsetWidth,
          tilted: back.left >= 0 && back.left <= owner.left - 42 && back.right > owner.left &&
            new DOMMatrix(getComputedStyle(el.parentElement).transform).m12 < -.1,
          exposed: document.elementFromPoint(x, y)?.closest(".card") === el,
        };
      }, id);
      assert(folded.tilted && folded.width >= 44 && folded.exposed, id + " has a tappable tilted request behind it");
      if (touch) await page.touchscreen.tap(folded.x, folded.y);
      else await page.mouse.click(folded.x, folded.y);
      await assist.waitFor();
      const owner = await page.locator(`#hand [data-card="${id}"]`).boundingBox();
      const quest = await face.boundingBox();
      const overlap = quest.x + quest.width - owner.x;
      assert(Math.abs(overlap - folded.width / 2) < 1, id + " quest overlaps its owner by half the folded width");
      const nameBottom = await page.locator(`#hand [data-card="${id}"] .name`).evaluate(el => {
        const text = document.createRange();
        text.selectNodeContents(el);
        return text.getBoundingClientRect().bottom;
      });
      assert(quest.y > nameBottom, id + " quest clears the name");
      assert.equal(await page.locator("#action-beat[data-card-tap] #card-actions > :only-child").count(), 1);
      assert.equal(await assist.textContent(), `Help ${name}`);
      const art = page.locator("#action-beat .quest-screen");
      assert(await art.evaluate(scene => {
        const frame = scene.getBoundingClientRect();
        return [...scene.querySelectorAll(".quest-figure, .quest-thing")].every(img => {
          const r = img.getBoundingClientRect();
          return r.top >= frame.top && r.bottom <= frame.bottom && r.left >= frame.left && r.right <= frame.right;
        });
      }), "caption subjects stay inside the illustration");
    };
    await openRequest("oil", "Oil flask");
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
    const walk = async (target) => {
      await selectCard(page, target);
      await readyActionButton(page, "move").click();
      await page.waitForFunction(([k, to]) => JSON.parse(localStorage.getItem(k)).actors.vale.place === to, [key, target]);
      await revealOpening(page);
      await clearSelection(page);
    };
    await walk("station");
    await openRequest("station", "Empty station");
    assert.match(await page.locator(".action-beat-text").textContent(), /Go somewhere new and return to Empty station/u);
    await page.screenshot({ path: new URL(`explore-${width}.png`, output).pathname });
    await assist.click();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.levelQuest?.assist?.source === "station", key);
    const route = (await saved()).actors.vale.levelQuest.assist;
    assert.equal(route.kind, "route");
    await revealOpening(page);
    await walk("behind-station");
    assert.equal((await saved()).actors.vale.levelQuest.assist.discovery, "behind-station");
    assert.equal((await saved()).actors.vale.arcana.questCount, 3);
    await walk(route.want.target);
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.arcana.questCount === 4, key);
    assert.equal((await saved()).actors.vale.levelQuest.assist, undefined);
    assert.equal((await saved()).actors.vale.levelQuest.receipts[0].discovery, "behind-station");
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Assist passed at", width);
  }
} finally {
  await browser.close();
  server.close();
}
