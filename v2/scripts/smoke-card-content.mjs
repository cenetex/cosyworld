import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import {
  clearSelection,
  readyActionButton,
  revealOpening,
  settleHand,
  tapCard,
} from "./card-browser-helpers.mjs";

// Completing a legacy want clears it without XP or a replacement quest.
// The permanent level card stays in the hand, including after a Sleep.
const server = createServer();
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const browser = await launchCardBrowser();
const output = resolve(
  process.env.COSYWORLD_CONTENT_SHOTS || "output/card-content",
);
await mkdir(output, { recursive: true });
try {
  const heldFolds = "#hand .quest-fold:not([data-owner])";
  const legacyQuest = '#hand .want-frame .want-card[data-quest-key^="vale:"]';
  const levelCard = '#hand .want-frame .want-card[data-quest-key^="level:vale:"]';
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: false }),
      );
    });
    await page.route("**/card-game/text", (route) =>
      route.fulfill({ status: 503, json: { error: "fixture" } }),
    );
    const table = `content-${width}`,
      key = `cosyworld.reflected-shore.v1.${table}`;
    const ready = () => settleHand(page);
    const vale = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)).actors.vale,
        key,
      );
    const play = (kind) => readyActionButton(page, kind).click();
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?table=${table}`,
    );
    await ready();
    await revealOpening(page);
    // Vale's only quest is the lamp it holds; the residents stay content so
    // the plays are Vale's own.
    await page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key));
      const vale = s.actors.vale;
      vale.visited = [...new Set([...vale.visited, "pond"])];
      vale.want = { kind: "item", target: "lamp", since: s.turn, refusals: 0 };
      for (const id of ["moth", "keeper"]) s.actors[id].want = null;
      localStorage.setItem(key, JSON.stringify(s));
    }, key);
    await page.reload();
    await ready();
    assert.equal(await page.locator(heldFolds).count(), 1);
    // Any play meets it; the card goes and a traveler earns no XP.
    const xp = (await vale()).xp;
    await clearSelection(page);
    await tapCard(page.locator('#hand [data-card="vale"]'));
    await play("wait");
    await ready();
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem(key)).actors.vale.want === null,
      key,
    );
    // Only Vale's level card persists; residents still have their offers.
    const content = await vale();
    assert.equal(content.want, null);
    assert.equal(content.xp, xp, "a traveler earns no XP");
    assert.equal(await page.locator(heldFolds).count(), 1);
    assert.equal(await page.locator(legacyQuest).count(), 0);
    assert.equal(await page.locator(levelCard).count(), 1);
    // Vale stays chosen after the Wait, with no Discard; Tab walks the hand.
    assert.equal(
      await page.locator('#hand [data-card="vale"]').getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await page.locator("#card-actions [data-drop-quest]").count(),
      0,
    );
    await page.screenshot({ path: resolve(output, `content-${width}.png`) });
    await page.keyboard.press("Escape");
    const stops = new Set();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const stop = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el?.closest("#hand")) return null;
        if (el.closest('.quest-fold, [data-quest-id^="offer:"], [data-quest-id^="level:"]'))
          return "quest affordance";
        return el.dataset.card || el.className;
      });
      if (stop) stops.add(stop);
    }
    stops.delete("quest affordance");
    assert.ok(stops.size > 0, "Tab reaches the hand");
    for (const stop of stops) assert.doesNotMatch(stop, /quest|want/);
    // Sleep and wake without adding another quest.
    await page.keyboard.press("Escape");
    await tapCard(page.locator('#hand [data-card="vale"]'));
    await readyActionButton(page, "wait")
      .and(page.getByRole("button", { name: "Sleep", exact: true }))
      .click();
    await ready();
    await page.waitForFunction(
      (key) => !JSON.parse(localStorage.getItem(key)).actors.vale.sleeping,
      key,
    );
    assert.equal((await vale()).want, null);
    assert.equal(await page.locator(heldFolds).count(), 1);
    assert.equal(await page.locator(legacyQuest).count(), 0);
    assert.equal(await page.locator(levelCard).count(), 1);
    await page.screenshot({ path: resolve(output, `woke-${width}.png`) });
    assert.deepEqual(errors, []);
    console.log(
      `The completed want stays gone and the level card stays after Sleep at ${width}px.`,
    );
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
