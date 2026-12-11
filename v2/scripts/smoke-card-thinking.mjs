import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave, nameOf } from "../card-game/world.mjs";
import { availableCards } from "../card-game/cards.mjs";
import {
  readyActionButton,
  selectCard,
  settleHand,
} from "./card-browser-helpers.mjs";
import { SPEECH_OCCASIONS } from "../card-game/speech-occasions.mjs";

const output = new URL("../../output/card-thinking/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
const reports = [];
try {
  for (const width of [1440, 390]) {
    const world = createWorld();
    world.actors.vale.place = "pond";
    world.actors.moth.place = "pond";
    world.actors.keeper.place = "pond";
    world.items.lamp.holder = "vale";
    world.items.oil.holder = "vale";
    world.actors.moth.want = {
      kind: "item",
      target: "lamp",
      since: 0,
      refusals: 0,
    };
    world.actors.keeper.want = {
      kind: "item",
      target: "oil",
      since: 0,
      refusals: 0,
    };
    const table = `thinking-${width}`;
    const key = `cosyworld.reflected-shore.v1.${table}`;
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      reducedMotion: width === 390 ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const requests = [];
    await page.route("**/card-game/text", (route) => {
      requests.push({ route, input: route.request().postDataJSON() });
    });
    await page.addInitScript(
      ({ key, save, seen }) => {
        localStorage.setItem(key, save);
        localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false }),
        );
      },
      { key, save: encodeSave(world), seen: availableCards(world) },
    );
    const snapshot = () =>
      page.evaluate(() => ({
        cast: [
          ...document.querySelectorAll(
            '#cast [data-avatar]:not([data-removing="true"])',
          ),
        ]
          .map((e) => e.dataset.avatar)
          .sort(),
        hand: [...document.querySelectorAll("#hand .card.avatar")]
          .map((e) => e.dataset.card)
          .sort(),
        reply: document.querySelector("#reply-status").innerText,
        waiting: document.querySelector("#reply-status").checkVisibility(),
        status: document.querySelector("#story-status").hidden,
        words: document.querySelector(".dialogue").innerText,
        stageRevision:
          document.querySelector("#stage").dataset.presentedRevision,
        handRevision: document.querySelector("#hand").dataset.presentedRevision,
      }));
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?table=${table}`,
    );
    assert.equal(await page.locator("#reply-status").isVisible(), false);
    await selectCard(page, "vale");
    const requested = page.waitForRequest("**/card-game/text");
    await readyActionButton(page, "wait").click();
    await requested;
    await page.waitForTimeout(2700);
    const pending = await snapshot();
    reports.push({ width, pending, errors });
    await page.screenshot({
      path: new URL(`pending-${width}.png`, output).pathname,
    });
    {
      assert.deepEqual(
        pending.cast,
        pending.hand,
        "thinking cast and hand share the committed snapshot",
      );
      assert.equal(pending.stageRevision, pending.handRevision);
      assert.equal(pending.status, true);
      assert.equal(pending.reply, "Thinking...");
      assert.equal(pending.waiting, true);
      const label = await page.locator("#reply-status").boundingBox();
      const dialogue = await page.locator("#speech-row").boundingBox();
      const insetRight = dialogue.x + dialogue.width - label.x - label.width;
      const insetBottom = dialogue.y + dialogue.height - label.y - label.height;
      const cueInsets = await page.locator("#reply-status").evaluate((status) => {
        const hint = document.querySelector("#speech-hint");
        const front = document.querySelector("#speech-row");
        const oldText = hint.textContent, oldHidden = hint.hidden;
        status.hidden = true;
        hint.hidden = false;
        hint.textContent = "Tap to Continue";
        const cue = hint.getBoundingClientRect();
        const box = front.getBoundingClientRect();
        hint.textContent = oldText;
        hint.hidden = oldHidden;
        status.hidden = false;
        return { right: box.right - cue.right, bottom: box.bottom - cue.bottom };
      });
      assert(Math.abs(insetRight - cueInsets.right) <= 1);
      assert(Math.abs(insetBottom - cueInsets.bottom) <= 1);
      assert.equal(await page.locator("#reply-status").evaluate(el => getComputedStyle(el).pointerEvents), "none");
      reports.at(-1).bounds = { label, dialogue };
    }
    assert(requests.length);
    await requests
      .at(-1)
      .route.fulfill({ status: 503, json: { error: "fixture" } });
    await page.waitForTimeout(1100);
    if (requests.length > 1)
      await requests
        .at(-1)
        .route.fulfill({ status: 503, json: { error: "fixture" } });
    // A failed reply is a status on the speaker's beat. The next play is available.
    await page.waitForFunction(
      () => document.querySelector("#dialogue-text").textContent.trim() === "…",
    );
    assert.equal(await page.locator("#story-retry, #story-error").count(), 0);
    const failed = await snapshot();
    reports.at(-1).failed = failed;
    assert.equal(failed.waiting, false);
    assert.deepEqual(failed.cast, failed.hand);
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      key,
    );
    const requestedNext = page.waitForRequest("**/card-game/text");
    // Talk gives the next pending request a voice after the first Wait.
    await page.keyboard.press("Escape");
    await selectCard(page, "moth");
    await readyActionButton(page, "talk").click();
    await requestedNext;
    await page.waitForTimeout(100);
    const retrying = await snapshot();
    {
      assert.deepEqual(retrying.cast, retrying.hand);
      assert.equal(retrying.status, true);
      assert.equal(retrying.waiting, true);
      assert.doesNotMatch(retrying.words, /Stop waiting/);
    }
    const attempt = requests.at(-1);
    await attempt.route.fulfill({
      json: {
        revision: attempt.input.revision,
        model: "thinking-fixture",
        entries: attempt.input.entities.map(({ id }) => ({
          id,
          text: "The path is quiet now.",
        })),
      },
    });
    await page.waitForFunction(() =>
      document
        .querySelector("#dialogue-text")
        .textContent.includes("The path is quiet now."),
    );
    assert.equal(await page.locator("#reply-status").isVisible(), false);
    const recovered = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      key,
    );
    assert(recovered.turn > saved.turn, "the next play ran at once");
    assert.deepEqual((await snapshot()).cast, (await snapshot()).hand);
    await settleHand(page);
    const talkRequest = page.waitForRequest("**/card-game/text");
    await page.keyboard.press("Escape");
    await selectCard(page, "keeper");
    await readyActionButton(page, "talk").click();
    await talkRequest;
    const replaced = requests.at(-1);
    const asked = requests.length;
    await page.keyboard.press("Escape");
    await selectCard(page, "station");
    await readyActionButton(page, "move").waitFor();
    assert.equal(await page.locator("#card-actions button").count(), 1);
    const returnSpeaks = SPEECH_OCCASIONS.includes("action");
    const movedRequest = returnSpeaks
      ? page.waitForRequest("**/card-game/text")
      : null;
    await readyActionButton(page, "move").click();
    await page.waitForFunction(
      (title) => document.querySelector("#place-title").textContent === title,
      nameOf("station"),
    );
    if (returnSpeaks) {
      await movedRequest;
      const current = requests.at(-1);
      assert(current.input.revision > replaced.input.revision);
      await current.route.fulfill({
        json: {
          revision: current.input.revision,
          model: "current-thinking-fixture",
          entries: current.input.entities.map(({ id }) => ({
            id,
            text: "I have reached the station.",
          })),
        },
      });
      await page.waitForFunction(() =>
        document
          .querySelector("#dialogue-text")
          .textContent.includes("I have reached the station."),
      );
    }
    await replaced.route
      .fulfill({
        json: {
          revision: replaced.input.revision,
          model: "old-thinking-fixture",
          entries: replaced.input.entities.map(({ id }) => ({
            id,
            text: "These words belong to the previous room.",
          })),
        },
      })
      .catch(() => {});
    await settleHand(page);
    const superseded = await snapshot();
    assert.equal(superseded.waiting, false);
    assert.equal(requests.length, asked + Number(returnSpeaks));
    assert.deepEqual(superseded.cast, superseded.hand);
    assert.equal(superseded.stageRevision, superseded.handRevision);
    assert.doesNotMatch(
      await page.locator("#dialogue-text").innerText(),
      /previous room/,
    );
    if (width === 1440) {
      const otherTable = `${table}-quiet`;
      await page.evaluate(({ key, saved }) => localStorage.setItem(key, saved), {
        key: `cosyworld.reflected-shore.v1.${otherTable}`, saved: encodeSave(recovered),
      });
      await page.reload();
      await selectCard(page, "vale");
      const lastRequest = page.waitForRequest("**/card-game/text");
      await readyActionButton(page, "wait").click();
      await lastRequest;
      await page.locator("#reply-status").waitFor();
      const stale = requests.at(-1);
      await page.goto(`http://127.0.0.1:${server.address().port}/?table=${otherTable}`);
      await page.locator("#hand .card").first().waitFor();
      assert.equal(await page.locator("#reply-status").isVisible(), false);
      await stale.route.fulfill({ status: 503 }).catch(() => {});
      assert.equal(await page.locator("#reply-status").isVisible(), false);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await writeFile(
    new URL("report.json", output),
    JSON.stringify(reports, null, 2),
  );
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(JSON.stringify(reports));

await import("./smoke-card-reply-wait.mjs");
