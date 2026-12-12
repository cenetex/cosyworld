import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { learnTold } from "../card-game/quest-learn.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { clearSelection, selectCard, tapCard } from "./card-browser-helpers.mjs";

const world = createWorld({ opening: false, seed: 17 });
world.actors.vale.place = world.actors.moth.place = "pond";
world.actors.vale.visited.push("pond");
world.items.lamp.holder = "vale";
world.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
world.actors.moth.trust.vale = 2;
learnTold(world, "moth", "vale");

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const [width, height, reducedMotion] of [[1440, 900, "no-preference"], [390, 844, "no-preference"], [320, 568, "reduce"]]) {
    const touch = width < 700;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.addInitScript(([save, seen]) => {
      const key = "cosyworld.reflected-shore.v1.anchor";
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, [encodeSave(world), availableCards(world)]);
    await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=anchor`);
    await page.locator('#hand[data-cooling="false"]').waitFor();
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      const tracked = window.tracked = { worst: 0, samples: 0, states: {} };
      const sample = () => {
        for (const el of document.querySelectorAll("#hand .quest-fold:not([hidden]), #hand .want-frame:not([hidden], [data-want=arcanum]) > .want-card")) {
          const fold = el.classList.contains("quest-fold");
          const frame = el.parentElement;
          const owner = fold ? frame.querySelector(":scope > .card") : document.querySelector(`#hand [data-card="${frame.dataset.holder}"]`);
          const q = el.getBoundingClientRect(), o = owner.getBoundingClientRect();
          if (!q.width || !o.width) continue;
          const state = owner.dataset.card + "-" + (fold ? "folded" : el.dataset.picked === "true" ? "picked" : "open");
          tracked.states[state] = true;
          tracked.samples++;
          const gap = o.left - q.right, inset = q.top - o.top;
          const drift = Math.max(Math.abs(gap - 4), Math.abs(inset - Math.min(20, Math.max(10, o.height * .08))));
          if (drift > tracked.worst) Object.assign(tracked, { worst: drift, state, gap, inset, height: o.height });
        }
        requestAnimationFrame(sample);
      };
      sample();
    });
    for (const [id, quest] of [["vale", "quest:0"], ["moth", "offer:moth"]]) {
      await clearSelection(page);
      await selectCard(page, id, { touch });
      const small = page.locator(`#hand .want-card[data-quest-id="${quest}"]`);
      await small.waitFor();
      if (!touch) await small.hover();
      await tapCard(small, { touch });
      await page.waitForTimeout(360);
      await tapCard(small, { touch });
      await clearSelection(page);
      await page.waitForTimeout(420);
    }
    const result = await page.evaluate(() => window.tracked);
    console.log(width, result);
    for (const id of ["vale", "moth"])
      for (const state of ["folded", "open", "picked"]) assert(result.states[id + "-" + state]);
    assert(result.worst < 1, "the quest must stay attached throughout the hand motion");
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
