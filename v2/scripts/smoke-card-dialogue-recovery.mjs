import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { holdItem } from "./card-browser-helpers.mjs";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { enableMotives } from "../card-game/motives.mjs";

let fixture = enableMotives(createWorld());
fixture.actors.vale.place = "pond";
fixture.items.lamp.holder = "vale";
fixture = holdItem(fixture, "lamp");
const cast = [
  "moth",
  "keeper",
  "greek-antigone",
  "greek-creon",
  "greek-elder",
];
for (const id of cast) {
  fixture.actors[id].place = "pond";
  if (id.startsWith("greek-")) fixture.packs["greek-drama"].met[id] = 0;
  fixture.actors[id].level = 2;
  fixture.actors[id].want = {
    kind: "item",
    target: "lamp",
    since: 0,
    refusals: 0,
  };
}
const save = encodeSave(fixture),
  key = "cosyworld.reflected-shore.v1.dialogue-recovery";
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  await mkdir("output/dialogue-recovery", { recursive: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const errors = [],
      requests = [],
      abandoned = [];
    let mode = "unavailable";
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => {
      if (request.url().endsWith("/card-game/text"))
        abandoned.push(request.postDataJSON().revision);
    });
    await page.addInitScript(
      ({ key, save }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem(
          `${key}.seen`,
          JSON.stringify([
            "vale",
            "moth",
            "keeper",
            "greek-antigone",
            "greek-creon",
            "greek-elder",
            "badger",
            "lamp",
            "oil",
            "cloth",
            "bell",
            "attic",
            "pond",
            "station",
            "clearing",
          ]),
        );
      },
      { key, save },
    );
    await page.route("**/card-game/text", async (route) => {
      const input = route.request().postDataJSON();
      requests.push(input);
      if (mode === "hang") return;
      if (mode === "slow") await new Promise((r) => setTimeout(r, 8000));
      await route.fulfill(
        mode === "unavailable"
          ? {
              status: 503,
              contentType: "application/json",
              body: '{"error":"fixture unavailable"}',
            }
          : {
              status: 200,
              contentType: "application/json",
              body: JSON.stringify({
                revision: input.revision,
                model: "browser-fixture",
                entries: input.entities.map(({ id }) => ({
                  id,
                  text:
                    mode === "invalid"
                      ? " "
                      : `${id} speaks on turn ${input.turn}.`,
                })),
              }),
            },
      );
    });
    const ready = async () => {
      for (let i = 0; i < 250; i++) {
        if (
          (await page.locator("#hand").getAttribute("data-cooling")) === "false"
        )
          return;
        if (await page.locator("#dialogue-advance").isVisible())
          await page.locator("#dialogue-advance").click();
        await page.waitForTimeout(40);
      }
      throw new Error("The hand stayed busy.");
    };
    const state = () =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    // Unavailable dialogue keeps the next play ready.
    const noFailureUi = async () => {
      assert.equal(await page.locator("#story-retry, #story-error").count(), 0);
      assert.equal(await page.locator("[data-retry-words]").count(), 0);
      assert.doesNotMatch(
        await page.locator("body").innerText(),
        /didn.t arrive|Retry dialogue|\bRetry\b/u,
      );
    };
    // The front beat shows the missing reply as a single status.
    const silentBeat = async () => {
      await page.waitForFunction(
        () =>
          document.querySelector("#speech-row")?.dataset.beat === "silent" &&
          document.querySelector("#dialogue-text").textContent.trim() === "…",
        null,
        { timeout: 6000 },
      );
      await noFailureUi();
    };
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?table=dialogue-recovery`,
    );
    // Loading a quiet scene is silent. Explicit conversation requests words.
    const choose = async (id) => {
      await page.locator(`#hand [data-card="${id}"]`).waitFor({ state: "attached" });
      await page.keyboard.press("Escape");
      await page.evaluate(
        (cardId) =>
          document.querySelector(`#hand [data-card="${cardId}"]`)?.click(),
        id,
      );
    };
    await choose(cast[0]);
    await page.locator("#card-actions .card-primary").click();
    await silentBeat();
    await page.waitForFunction(
      () => document.querySelector("#hand").dataset.cooling === "false",
      null,
      { timeout: 6000 },
    );
    assert.equal(requests.length, 1, "one request, no second try");
    assert.equal(await page.locator(".dialogue").isVisible(), true);
    assert.equal(await page.locator("#story-status").isVisible(), false);
    // The status appears on the beat of the expected speaker.
    assert.notEqual((await page.locator("#speaker").innerText()).trim(), "");
    const captionBounds = await page.locator("#beat-captions").boundingBox();
    assert(
      !captionBounds || captionBounds.width > 100,
      "the saved action caption remains readable",
    );
    await page.screenshot({
      path: `output/dialogue-recovery/silent-${width}.png`,
    });
    const before = await state();
    await page.waitForTimeout(1500);
    assert.equal(requests.length, 1);
    // The next play is available at once. Invalid content also shows a status, and
    // nothing is saved for it.
    mode = "invalid";
    await choose(cast[1]);
    await page.locator("#card-actions .card-primary").click();
    assert.equal((await state()).turn, before.turn + 1, "the next play runs");
    await silentBeat();
    assert.equal(await page.locator("#story-status").isVisible(), false);
    assert.doesNotMatch(
      await page.locator(".dialogue").innerText(),
      /incomplete|Retry this scene/,
    );
    const failed = await state();
    assert.equal(failed.turn, before.turn + 1);
    assert.equal(
      failed.log.some((e) => e.turn === failed.turn && e.generated),
      false,
    );
    // Keep the existing history, without an extra status banner over the cast.
    assert.equal(await page.locator("#turn-receipt").count(), 0);
    assert.equal(
      failed.log.some((e) => e.turn === failed.turn && e.kind === "action"),
      true,
    );
    await page.evaluate(() =>
      document.querySelector("#history-button").click(),
    );
    assert.doesNotMatch(await page.locator("#messages").innerText(), /Turn \d/);
    await page.evaluate(() =>
      document.querySelector("#history-dialog").close(),
    );
    // A reload after words failed never asks again and shows no failure:
    // the hand is free and the caption stands.
    const failedRequests = requests.length;
    await page.reload();
    await page.waitForFunction(
      () => document.querySelector("#hand").dataset.cooling === "false",
    );
    await page.waitForTimeout(1000);
    assert.equal(requests.length, failedRequests, "no re-ask after a failure");
    assert.equal(await page.locator("#story-status").isVisible(), false);
    await noFailureUi();
    // Slow words release the hand rather than holding it.
    mode = "hang";
    await choose(cast[2]);
    await page.locator("#card-actions .card-primary").click();
    await page.waitForFunction(
      () => document.querySelector("#hand").dataset.cooling === "false",
      null,
      { timeout: 6000 },
    );
    const hung = (await state()).turn;
    assert.equal(hung, failed.turn + 1);
    assert.equal(
      (await state()).log.some((e) => e.turn === hung && e.kind === "action"),
      true,
    );
    const pendingRequests = requests.length;
    mode = "ready";
    await page.reload();
    await ready();
    await page.waitForTimeout(1000);
    assert.equal(requests.length, pendingRequests, "no re-ask on reload");
    await noFailureUi();
    assert.equal(
      (await state()).log.some((e) => e.turn === hung && e.generated),
      false,
    );
    await choose(cast[3]);
    await page.locator("#card-actions .card-primary").click();
    await ready();
    assert.equal((await state()).turn, hung + 1);
    assert.match(
      await page.textContent("#dialogue-text"),
      new RegExp(`speaks on turn ${hung + 1}`),
    );
    await page.reload();
    await ready();
    assert.match(
      await page.textContent("#dialogue-text"),
      new RegExp(`speaks on turn ${hung + 1}`),
    );
    // Slow words keep the Thinking card but not the hand: after a short
    // grace the next choice is offered, and the late line still types in.
    mode = "slow";
    await choose(cast[4]);
    await page.locator("#card-actions .card-primary").click();
    const slow = await state();
    const started = Date.now();
    await page.waitForFunction(
      () => document.querySelector("#hand").dataset.cooling === "false",
    );
    if (!(await page.locator("#card-actions .card-primary").isVisible())) {
      await choose(cast[4]);
    }
    await page
      .locator("#card-actions .card-primary")
      .waitFor({ state: "visible", timeout: 7000 });
    assert(Date.now() - started < 7500, "the next choice waits only a grace");
    assert.doesNotMatch(
      await page.textContent("#dialogue-text"),
      new RegExp(`speaks on turn ${slow.turn}`),
    );
    // A play made while the line is late lands at once (#3829): the move
    // comes first, and the late line gives way to the new scene's words.
    await choose("pond");
    await page.locator("#card-actions .card-primary").click();
    await page.waitForFunction(
      ({ key, turn }) => JSON.parse(localStorage.getItem(key)).turn > turn,
      { key, turn: slow.turn },
      { timeout: 1000 },
    );
    for (let i = 0; i < 50 && !abandoned.includes(slow.revision); i++)
      await page.waitForTimeout(20);
    assert(abandoned.includes(slow.revision), "the late request gives way");
    await noFailureUi();
    await page.waitForFunction(
      (turn) =>
        document
          .querySelector("#dialogue-text")
          .textContent.includes(`speaks on turn ${turn}`),
      slow.turn + 1,
      { timeout: 12_000 },
    );
    const spoken = (await state()).log.filter((entry) =>
      /speaks on turn \d+/u.test(entry.text || ""),
    );
    assert(!spoken.some((entry) => entry.text.endsWith(`speaks on turn ${slow.turn}.`)));
    mode = "ready";
    await noFailureUi();
    await page.locator("#toolbar-menu-button").click();
    await page.locator("#world-menu").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    assert.deepEqual(errors, []);
    console.log(
      `Unavailable reply status, next play, late line and reload passed at ${width}px.`,
    );
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
