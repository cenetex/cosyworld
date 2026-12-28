import { TAP_GUARD_MS } from "../card-game/card-travel.mjs";
import {
  choosePersonCard,
  clearSelection,
  putOutOpening,
  selectCard,
  readyActionButton,
  openSettings,
  closeSettings,
} from "./card-browser-helpers.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { profiles } from "../card-game/memory.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await launchCardBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  const requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/card-game/text", async (route) => {
    const input = route.request().postDataJSON();
    requests.push(input);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        revision: input.revision,
        model: "browser-fixture",
        entries: input.entities.map(({ id, facts }) => ({
          id,
          text:
            id === "badger"
              ? facts.some((fact) => fact.startsWith("Asleep"))
                ? "Badger snores softly on the moss."
                : "I had almost finished that nap. Almost."
              : id === "clearing"
                ? "The old clock ticks above the warm moss."
                : `${profiles[id].name} notices the echo by the water.`,
        })),
      }),
    });
  });
  const ready = async () => {
    const hand = page.locator("#hand");
    for (let i = 0; i < 250; i++) {
      const hand = page.locator("#hand");
      if (
        (await hand.getAttribute("data-cooling")) === "false" &&
        (await hand.getAttribute("aria-busy")) !== "true"
      )
        return;
      if (await page.locator("#dialogue-advance").isVisible())
        await page
          .locator("#dialogue-advance")
          .click({ timeout: 1000 })
          .catch(() => {});
      await page.waitForTimeout(40);
    }
    throw new Error("The hand stayed busy after the scene response.");
  };
  const state = () =>
    page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("cosyworld.reflected-shore.v1.badger-check"),
      ),
    );
  const play = async (id, expectedAction) => {
    await ready();
    // A held item stays raised after its play; start each play fresh.
    await clearSelection(page);
    await selectCard(page, id);
    if (expectedAction)
      assert.equal(await page.locator("#card-actions .card-primary").getAttribute("data-action"), expectedAction);
    const turn = (await state()).turn;
    await page.waitForTimeout(TAP_GUARD_MS + 16);
    await readyActionButton(page).click();
    await page.waitForFunction(t => JSON.parse(localStorage.getItem("cosyworld.reflected-shore.v1.badger-check")).turn > t, turn);
    await ready();
  };
  const decode = () =>
    page.evaluate(() =>
      Promise.all(
        [...document.images]
          .filter((image) => image.getClientRects().length > 0)
          .map((image) => image.decode()),
      ),
    );
  await mkdir("output/badger-check", { recursive: true });
  await page.goto(`${origin}/?table=badger-check`);
  await page.locator('[data-card="lamp"]').waitFor({ state: "attached" });
  assert.equal((await state()).actors.vale.place, "attic");
  await ready();
  // The pond already lies in the hand as a locked box; the lamp opens it.
  assert.equal(await page.locator('[data-card="pond"]').count(), 1);
  assert.equal((await state()).opened, undefined);
  await putOutOpening(page);
  await ready();
  assert.deepEqual((await state()).opened, { pond: ["vale"] });
  await page.waitForFunction(
    () => !document.querySelector("#hand [data-revealing]"),
  );
  assert.equal((await state()).items.lamp.holder, "vale");
  assert.equal((await state()).items.lamp.lit, false);
  assert.equal((await state()).turn, 0);
  assert.equal((await state()).items.lamp.fuelRooms, 3);
  assert.equal((await state()).actors.vale.place, "attic");
  assert.ok(await page.locator('[data-card="pond"]').count());
  await play("pond", "move");
  await play("station");
  await play("bell", "take");
  assert.equal((await state()).items.bell.holder, "vale");
  await ready();
  await clearSelection(page);
  await selectCard(page, "lamp");
  await ready();
  await selectCard(page, "pond");
  await readyActionButton(page).click();
  await ready();
  assert.equal((await state()).actors.vale.place, "pond");
  assert.equal((await state()).items.lamp.lit, true);
  // Holding the Bell at the pond opens the clearing; there is no ring.
  assert.equal(await page.locator('[data-card="bell"] .state').count(), 0);
  await page.reload();
  await page.locator('[data-card="bell"]').waitFor({ state: "attached" });
  await ready();
  await play("clearing");
  assert.equal((await state()).actors.vale.place, "clearing");
  assert.equal((await state()).items.bell.holder, "vale");
  const sprite = page.locator(".stage-figure");
  assert.equal(requests.at(-1).location, "clearing");
  assert.ok(!requests.at(-1).speakers.includes("badger"));
  // Face down, the badger is not on stage yet (stage-reveal.mjs).
  assert.equal(await sprite.count(), 0);
  const before = (await state()).turn;
  await page.locator('[data-card="badger"]').focus();
  // Alone, its card turns at one press; in a pack, open it, choose it, then Reveal.
  await page.keyboard.press("Enter");
  if ((await page.locator('[data-card="badger"]').getAttribute("data-unrevealed")) === "true") {
    await page.locator('.card-frame[data-pack="open"] [data-card="badger"]').waitFor();
    await page.locator('[data-card="badger"]').focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator('[data-card="badger"]').getAttribute("data-unrevealed"), "true");
    await page.locator("#card-actions [data-open-box]").focus();
    await page.keyboard.press("Enter");
  }
  assert.equal((await state()).turn, before);
  await page.waitForFunction(
    () =>
      document.querySelector('[data-card="badger"]')?.dataset.unrevealed ===
        "false" &&
      !document.querySelector('[data-card="badger"]')?.dataset.revealing,
  );
  // Revealed, the sleeping badger is on stage.
  assert.equal(await sprite.getAttribute("data-resident"), "badger");
  assert.equal(await sprite.getAttribute("data-state"), "asleep");
  await decode();
  await page.screenshot({ path: "output/badger-check/desktop-asleep.png" });
  await page.locator('[data-card="badger"]').focus();
  assert.equal(
    await page.locator('[data-card="badger"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.equal((await state()).turn, before);
  await page.keyboard.press("Escape");
  assert.equal(
    await page.locator('[data-card="badger"]').getAttribute("aria-pressed"),
    "false",
  );
  await choosePersonCard(page, "badger");
  await readyActionButton(page, "wake").waitFor();
  assert.match(await page.locator(".action-beat-text").textContent(), /grudge|trust/i);
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement.className),
    "card-primary",
  );
  await page.keyboard.press("Enter");
  await ready();
  assert.equal((await state()).actors.badger.awake, true);
  assert.ok(requests.at(-1).speakers.includes("badger"));
  await decode();
  await page.screenshot({ path: "output/badger-check/desktop-awake.png" });
  await openSettings(page);
  await closeSettings(page);
  // Stage Pip at the pond. Vale's level keeps their arrival peaceful.
  await page.evaluate(() => {
    const key = "cosyworld.reflected-shore.v1.badger-check";
    const saved = JSON.parse(localStorage.getItem(key));
    saved.actors.vale.level = 2;
    saved.actors.moth.place = "pond";
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await page.locator('[data-card="bell"]').waitFor({ state: "attached" });
  await play("pond", "move");
  assert.equal((await state()).actors.vale.place, "pond");
  await play("clearing");
  assert.equal((await state()).actors.vale.place, "clearing");
  await page.reload();
  await page.locator('[data-card="badger"]').waitFor({ state: "attached" });
  await ready();
  assert.equal(await sprite.getAttribute("data-state"), "awake");
  // Turn any closed card in the clearing (a pack of one) so the phone hand rests idle.
  const closed = page.locator('#hand .card-frame[data-pack="closed"] .card');
  const closedId = (await closed.count()) ? await closed.first().getAttribute("data-card") : null;
  if (closedId) {
    await closed.first().click();
    const lone = page.locator(`#hand [data-card="${closedId}"]`);
    await page.locator(`#hand .card-frame[data-pack="open"] [data-card="${closedId}"]`).waitFor();
    await lone.click();
    await page.locator(`#card-actions [data-open-box="${closedId}"]`).click();
    await page.waitForFunction(
      (id) => {
        const card = document.querySelector(`#hand [data-card="${id}"]`);
        return card?.dataset.unrevealed === "false" && !card.dataset.revealing;
      },
      closedId,
    );
    await page.keyboard.press("Escape");
    await ready();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await decode();
  await page.screenshot({ path: "output/badger-check/mobile-awake.png" });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
  const compact = await page.evaluate(() => {
    const dialog = document.querySelector(".dialogue").getBoundingClientRect();
    const card = document
      .querySelector('#hand [data-card="vale"]')
      .getBoundingClientRect();
    // The name's letters, not its padded backing band, must stay in view.
    const name = document.createRange();
    name.selectNodeContents(
      document.querySelector('#hand [data-card="vale"] .name'),
    );
    const label = name.getBoundingClientRect();
    return {
      dialogHeight: dialog.height,
      dialogBottom: dialog.bottom,
      cardTop: card.top,
      cardBottom: card.bottom,
      labelBottom: label.bottom,
      dialogTop: dialog.top,
      height: innerHeight,
      actionsHidden: document.querySelector(".action-panel").hidden,
    };
  });
  assert(compact.dialogHeight <= 100, "A short reply keeps the compact box");
  assert(compact.dialogBottom <= compact.height && compact.dialogBottom >= compact.height - 16, "The speech box sits at the foot of the screen");
  assert(compact.cardBottom <= compact.dialogTop + 2, "The resting hand sits clear above the speech box");
  assert(
    compact.labelBottom <= compact.height + 1,
    "Resting card names stay visible on screen",
  );
  assert(compact.actionsHidden, "The idle hand uses only the cards");
  console.log("Phone space:", compact);

  // Badger stays whole on the one stage and stands above the speech box. On
  // a phone the resting cards' tops show above that box (#1897), so like
  // every figure there they may pass in front of his feet; at rest, with no
  // beat, smoke-card-stage-fill keeps his feet above the hand.
  const bounds = await sprite.boundingBox();
  assert.ok(
    bounds.x >= -1 && bounds.x + bounds.width <= 391,
    "Badger is whole",
  );
  assert.ok(
    bounds.y + bounds.height * 0.92 <= compact.cardTop + 2 &&
      bounds.y + bounds.height * 0.75 <= compact.dialogTop,
    "Badger stands above the resting hand and speech box",
  );
  const dockTop = (await page.locator(".play-dock").boundingBox()).y;
  assert.ok(
    (dockTop - bounds.y) / bounds.height >= 0.75,
    "Most of Badger shows above the hand",
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await page.screenshot({
    path: "output/badger-check/small-phone.png",
    fullPage: true,
  });
  assert.equal(await page.evaluate(() => document.body.scrollWidth), 320);
  assert.deepEqual(errors, []);
  console.log(
    "Steam Clock browser check passed: attic start, revealed paths, bell pickup, reload, wake, keyboard, return, revisit, shared inventory, speech, and phone layouts.",
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
