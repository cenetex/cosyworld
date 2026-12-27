import {
  readyActionButton,
  selectCard,
  clearSelection,
  revealCard,
  openSettings,
  closeSettings,
} from "./card-browser-helpers.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { TAP_GUARD_MS } from "../card-game/card-travel.mjs";
import { createServer } from "../card-game/serve.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "../card-game/world.mjs";
import { fillLampFuel } from "../card-game/lamp-state.mjs";
import { enableMotives } from "../card-game/motives.mjs";
const output = new URL("../../output/image-first/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await launchCardBrowser();
const report = [];
function action(world, kind, item, target) {
  const found = legalActions(world).find(
    (a) =>
      a.kind === kind &&
      (!item || a.item === item) &&
      (!target || a.target === target),
  );
  assert(found, `${kind} ${item} ${target}`);
  const result = play(world, found);
  assert(result.ok, result.error);
  return result.state;
}
function pond() {
  let s = enableMotives(createWorld({ opening: true, seed: 17 }));
  // Keep the bard at this fixture's first deed so the ship starts at harbor.
  s.actors["greek-rhapsode"].place = "attic";
  holdChoice(s, "vale", { item: null, revision: s.revision });
  s = action(s, "move", null, "pond");
  // Only stage initial possessions; exercise the real transition and save rules.
  s.items.cloth.holder = "vale";
  fillLampFuel(s);
  s.items.bell.holder = "station";
  s.actors.moth.place = "greek-palace";
  s.actors.keeper.place = "station";
  return decodeSave(encodeSave(s));
}
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [844, 390],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
      hasTouch: width === 390,
    });
    page.setDefaultTimeout(10000);
    const errors = [],
      failed = [],
      requests = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && r.url().includes("/assets/"))
        failed.push(r.url());
    });
    const summaries = [];
    page.on("request", request => {
      if (request.url().endsWith("/card-game/memory-summaries")) summaries.push(request.url());
    });
    await page.route("**/card-game/text", async (route) => {
      const c = route.request().postDataJSON();
      requests.push(c);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          revision: c.revision,
          model: "image-first-fixture",
          entries: c.entities.map(({ id }) => ({
            id,
            text: "The water is still.",
          })),
        }),
      });
    });
    const key = `cosyworld.reflected-shore.v1.image-first-${width}`;
    await page.addInitScript(
      ({ key, save }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false, volume: 0 }),
        );
      },
      { key, save: encodeSave(pond()) },
    );
    const state = () =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    const card = (id) => page.locator(`#hand [data-card="${id}"]`);
    async function ready() {
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        const advance = page.locator("#dialogue-advance:not([aria-disabled])");
        if (await advance.isVisible())
          await advance.click({ timeout: 1000 }).catch(() => {});
        if (
          (await page.locator("#hand").getAttribute("data-cooling")) === "false"
        )
          return;
        await page.waitForTimeout(30);
      }
      const waiting = await page.evaluate(() => ({
        cooling: document.querySelector("#hand").dataset.cooling,
        speaker: document.querySelector("#speaker-name")?.textContent,
        text: document.querySelector("#dialogue-text").textContent,
      }));
      throw Error(`hand remained busy: ${JSON.stringify(waiting)}`);
    }
    async function cards(...ids) {
      await ready();
      await clearSelection(page);
      for (const id of ids) {
        await selectCard(page, id);
      }
      await page.waitForTimeout(TAP_GUARD_MS + 16);
      await readyActionButton(page).click();
      await ready();
    }
    async function art() {
      await page.waitForFunction(() =>
        [...document.querySelectorAll("#hand img,#backdrop")].every(
          (i) => i.complete && i.naturalWidth > 0,
        ),
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "viewport width",
      );
    }
    try {
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?table=image-first-${width}`,
      );
      await card("cloth").waitFor({ state: "attached" });
      await art();
      const old = await state();
      assert.equal(
        await page
          .locator(
            ".card .state,.card .caption,.card .kind,.inspiration-meter,#quest-guide,#hand-tip,#turn",
          )
          .count(),
        0,
      );
      assert.equal(
        await page.locator("#card-actions button").count(),
        0,
        "actions hidden until selection",
      );
      assert.equal(
        requests.length,
        0,
        "quiet save load needs no generated commentary",
      );
      // The wheel reaches overflow cards; arrow keys follow card focus.
      const hand = page.locator("#hand");
      const overflow = await hand.evaluate(
        (h) => h.scrollWidth > h.clientWidth + 1,
      );
      const fade = () => hand.evaluate((h) => h.dataset.fade ?? "");
      assert.equal(await page.locator(".hand-scroll").count(), 0, "no arrows");
      assert.equal(
        await hand.evaluate((h) => getComputedStyle(h).overflowAnchor),
        "none",
        "each redraw sets the hand's scroll, so no scroll anchoring moves it",
      );
      if (overflow) {
        await hand.evaluate((h) => (h.scrollLeft = 0));
        await page.waitForFunction(
          () => document.querySelector("#hand").dataset.fade === "end",
        );
        const bounds = await hand.boundingBox();
        await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 30);
        await page.mouse.wheel(0, 180);
        await page.waitForFunction(
          () => document.querySelector("#hand").scrollLeft > 0,
        );
        // A sideways wheel or trackpad swipe also scrolls the hand.
        await hand.evaluate((h) => (h.scrollLeft = 0));
        await page.mouse.wheel(120, 0);
        await page.waitForFunction(
          () => document.querySelector("#hand").scrollLeft > 0,
        );
        await hand.evaluate((h) => (h.scrollLeft = h.scrollWidth));
        await page.waitForFunction(
          () => document.querySelector("#hand").dataset.fade === "start",
        );
        await hand.evaluate((h) => (h.scrollLeft = 0));
      } else assert.equal(await fade(), "", "a hand that fits has no fade");
      async function assertQuietSelection() {
        const selected = await state();
        assert.equal(selected.turn, old.turn, "item selection costs no turn");
        assert.deepEqual(
          selected.log,
          old.log,
          "item selection creates no beat",
        );
        assert.equal(selected.items.lamp.fuelRooms, old.items.lamp.fuelRooms);
        const normalized = structuredClone(selected);
        normalized.revision = old.revision;
        normalized.actors.vale.heldItem = old.actors.vale.heldItem;
        normalized.items.lamp.lit = old.items.lamp.lit;
        // Lighting the lamp on the shore opens the mirror back to the attic, a
        // box that pays its one XP once (rules 133).
        for (const field of ["xp", "level"])
          if (old.actors.vale[field] === undefined)
            delete normalized.actors.vale[field];
          else normalized.actors.vale[field] = old.actors.vale[field];
        if (old.opened === undefined) delete normalized.opened;
        else normalized.opened = old.opened;
        assert.deepEqual(normalized, old, "only the quiet hand choice changes");
      }
      const tapCard = async (id) => {
        await selectCard(page, id, { touch: width === 390 });
      };
      const heldPreview = page.locator(
        '[data-avatar="vale"] .portrait-held-item',
      );
      async function assertHeldItem(id) {
        if (id === null) {
          assert.equal(
            await heldPreview.count(),
            0,
            "a stowed item has no portrait prop",
          );
          return;
        }
        assert.equal(await heldPreview.getAttribute("data-item"), id);
        assert.equal(await page.locator(".portrait-held-item").count(), 1);
        await heldPreview
          .locator("img")
          .first()
          .evaluate((img) => img.decode());
        const bounds = await heldPreview.boundingBox();
        const body = await heldPreview.locator("..").boundingBox();
        assert(
          bounds.width > 20 && bounds.height > 20,
          "held item stays readable",
        );
        assert(
          bounds.x >= 0 && bounds.x + bounds.width <= width,
          "held item fits the screen",
        );
        assert(
          bounds.y >= 0 && bounds.y + bounds.height <= body.y + body.height,
          "held item follows the figure",
        );
      }
      await assertHeldItem(null);
      // Either member of a pair can be lowered, with or without a play. A
      // thing chosen from Vale's stack takes Vale's place (#2256).
      for (const ids of [["cloth", "lamp"]]) {
        for (const lowered of ids) {
          for (const id of ids) await tapCard(id);
          await assertHeldItem(ids.at(-1));
          assert.equal(await page.locator(".card-primary").count(), 0);
          // Folding the hand clears targets but preserves the actual held lamp.
          const scene = page.locator("#stage");
          const outside = { position: { x: Math.round(width * .95), y: 84 } };
          if (width === 390) await scene.tap(outside);
          else await scene.click(outside);
          await assertHeldItem("lamp");
          for (const id of ids)
            assert.equal(
              await card(id).getAttribute("aria-pressed"),
              String(id === "lamp"),
              "clicking the scene clears targets but keeps the held item",
            );
          assert.equal(await page.locator(".card-primary").count(), 0);
          // Stow the held lamp, then choose the pair again.
          await clearSelection(page);
          for (const id of ids) await tapCard(id);
          await assertHeldItem(ids.at(-1));
          await tapCard(lowered);
          assert.equal(
            await card(lowered).getAttribute("aria-pressed"),
            "false",
          );
          const remaining = ids.find((id) => id !== lowered);
          await assertHeldItem(lowered === "lamp" ? null : "lamp");
          assert.equal(
            await card(remaining).getAttribute("aria-pressed"),
            "true",
          );
          await tapCard(remaining);
          await assertHeldItem(null);
          assert.equal(
            await card(remaining).getAttribute("aria-pressed"),
            "false",
          );
          assert.equal(await page.locator("#card-actions button").count(), 0);
          await assertQuietSelection();
          assert.equal(requests.length, 0);
        }
      }

      await selectCard(page, "cloth");

      await selectCard(page, "lamp");
      assert.equal(await card("lamp").getAttribute("aria-pressed"), "true");
      assert.equal(
        await page
          .locator("#card-actions")
          .getByRole("button", { name: "Cover", exact: true })
          .count(),
        0,
      );
      assert.equal((await state()).turn, old.turn, "selection costs no turn");
      await assertHeldItem("lamp");
      assert.equal(await heldPreview.getAttribute("data-lit"), "true");
      await page.screenshot({
        path: new URL(`held-item-${width}.png`, output).pathname,
        fullPage: true,
      });
      await page.keyboard.press("Escape");
      await assertHeldItem("lamp");
      assert.equal(
        await page.locator("#card-actions button").count(),
        0,
        "cancel clears actions",
      );
      await clearSelection(page);
      await hand.evaluate((h) => (h.scrollLeft = 0));
      await revealCard(page, "lamp");
      await card("vale").focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.card),
        "lamp",
      );
      await page.keyboard.press("Enter");
      assert.equal(await card("lamp").getAttribute("aria-pressed"), "true");
      await assertHeldItem("lamp");
      await page.keyboard.press("Enter");
      assert.equal(await card("lamp").getAttribute("aria-pressed"), "false");
      await assertHeldItem(null);
      await page.keyboard.press("Space");
      assert.equal(await card("lamp").getAttribute("aria-pressed"), "true");
      await page.keyboard.press("Space");
      assert.equal(await card("lamp").getAttribute("aria-pressed"), "false");
      await assertQuietSelection();
      await page.keyboard.press("Escape");
      await revealCard(page, "lamp");
      const geometry = await card("lamp").evaluate((c) => ({
        card: c.getBoundingClientRect().height,
        art: c.querySelector(".art").getBoundingClientRect().height,
      }));
      assert(geometry.art / geometry.card > 0.9, JSON.stringify(geometry));
      await page.keyboard.press("Escape");
      assert.equal(
        (await state()).crossings["pond-greek-harbor"].discovered,
        false,
      );
      await page.keyboard.press("Escape");
      assert.equal(await card("greek-ship").getAttribute("data-locked"), "true");
      await clearSelection(page);
      await selectCard(page, "cloth");
      // A carried lamp does not summon the ship. Set it on the shore while
      // holding the cloth, then pick it up for the journey.
      assert.equal(
        (await state()).crossings["pond-greek-harbor"].discovered,
        false,
      );
      await cards("lamp", "pond");
      assert.equal((await state()).items.lamp.holder, "pond");
      assert.equal((await state()).items.lamp.lit, true);
      assert.equal((await state()).actors.vale.heldItem, "cloth");
      assert.equal(
        (await state()).crossings["pond-greek-harbor"].discovered,
        true,
      );
      assert.equal(await card("greek-ship").count(), 1);
      await cards("lamp");
      assert.doesNotMatch(
        await page.locator("body").innerText(),
        /inspiration|[12] of two|first flash|once more|ritual|fuel|turns left|ring again/i,
      );
      assert.doesNotMatch(
        await page.locator("#backdrop").getAttribute("alt"),
        /flash|signal|twice|cover/i,
      );
      // Only Vale and the picked-up item may answer.
      assert(
        requests.length <= 4,
        "Each item play requests words at most once",
      );
      assert.equal(
        new Set(requests.map(({ turn }) => turn)).size,
        requests.length,
      );
      for (const request of requests) {
        if (request.focus) {
          assert.equal(request.outcome.card.kind, "take");
          assert.equal(request.focus, request.outcome.card.item);
          assert.ok(["cloth", "lamp"].includes(request.focus));
        }
        assert.deepEqual(request.speakers, request.focus ? [] : ["vale"]);
      }
      await page.reload();
      await card("cloth").waitFor({ state: "attached" });
      await assertHeldItem("lamp");
      assert.equal(
        (await state()).crossings["pond-greek-harbor"].discovered,
        true,
        "summoned save restored",
      );
      await card("greek-ship").waitFor({ state: "attached" });
      await art();
      assert.equal(
        await page.locator("#backdrop").getAttribute("data-location-variant"),
        "pond-greek-harbor",
      );
      assert.equal(
        await page.locator("dialog[open]").count(),
        0,
        "ship discovery does not open a modal",
      );

      await selectCard(page, "greek-ship");
      await art();
      await page.screenshot({
        path: new URL(`pond-${width}.png`, output).pathname,
        fullPage: true,
      });
      const buttons = await page
        .locator("#card-actions button")
        .evaluateAll((bs) =>
          bs.map(b => {
            const target = b.closest("#action-beat[data-card-tap]") ?? b;
            const { width, height } = target.getBoundingClientRect();
            return { w: width, h: height };
          }),
        );
      assert(
        buttons.every((b) => b.w >= 40 && b.h >= 44),
        "touch targets",
      );
      await page.keyboard.press("Escape");
      await openSettings(page);
      assert.doesNotMatch(
        await page.locator("#settings-screen").innerText(),
        /inspiration|ring.*twice|cloth.*lamp|ritual|milestones|quest|points/i,
      );
      await closeSettings(page);
      await selectCard(page, "greek-ship");
      await page.waitForTimeout(TAP_GUARD_MS + 16);
      await readyActionButton(page).click();
      await ready();
      const aboard = await state();
      assert.equal(aboard.actors.vale.place, "greek-ship");
      assert.equal(aboard.transports["greek-ship"].phase, "docked");
      assert.equal(aboard.transports["greek-ship"].dock, "pond");
      assert.equal(await card("pond").count(), 1);
      assert.equal(await card("greek-harbor").count(), 1);
      await selectCard(page, "pond");
      await readyActionButton(page, "move").waitFor();
      await page.screenshot({ path: new URL(`aboard-${width}.png`, output).pathname });
      await cards("greek-harbor");
      const sailing = (await state()).transports["greek-ship"];
      assert.equal(sailing.phase, "sea");
      assert.equal(sailing.destination, "greek-harbor");
      assert.equal(await card("pond").count(), 0);
      assert.equal(await card("greek-harbor").count(), 0);
      await cards("vale");
      assert.equal((await state()).transports["greek-ship"].phase, "arrived");
      await cards("greek-harbor");
      assert.equal((await state()).actors.vale.place, "greek-harbor");
      assert.equal((await state()).items.lamp.holder, "vale");
      // The Theban Harbor Road climbs from the harbor to the courtyard.
      await cards("greek-road-thebes");
      await cards("greek-courtyard");
      await art();
      await page.locator("#toolbar-menu-button").click();
      await page.locator("#history-button").click();
      const memories = page.getByRole("region", { name: "Vale's memories" });
      await memories.waitFor();
      assert.equal(await page.locator(".sheet-journal").count(), 0);
      assert.deepEqual(summaries, []);
      assert.doesNotMatch(await memories.innerText(), /I passed through|Remembering…/u);
      const visit = await state();
      if (!visit.actors.vale.arcMemory?.length && !visit.actors.vale.levelQuest?.receipts?.length &&
          !visit.actors.vale.lastArc?.receipts?.length)
        assert.equal(await memories.locator(".postcard").count(), 0);
      assert.equal((await state()).items.lamp.holder, "vale");
      assert.doesNotMatch(
        await page.locator("#messages").innerText(),
        /The water is still|first flash|ritual progress/,
      );
      await page.locator('[data-close="history-dialog"]').click();
      await ready();
      await page.screenshot({
        path: new URL(`courtyard-${width}.png`, output).pathname,
        fullPage: true,
      });
      await page.reload();
      await card("greek-baker").waitFor({ state: "attached" });
      await ready();
      assert.equal((await state()).actors.vale.place, "greek-courtyard");
      await clearSelection(page);
      await selectCard(page, "lamp");
      const beforeDrag = await state();

      await clearSelection(page);
      await selectCard(page, "cloth");
      await selectCard(page, "lamp");
      assert.equal(
        (await state()).turn,
        beforeDrag.turn,
        "pairing by tap is selection only",
      );
      assert.equal(await card("lamp").getAttribute("aria-pressed"), "true");
      await assertHeldItem("lamp");
      await card("lamp").dragTo(page.locator("#stage"), {
        targetPosition: { x: width / 2, y: 110 },
        force: true,
      });
      await ready();
      // Both items stay in Vale's hands, so the lamp stays held.
      await assertHeldItem("lamp");
      assert.equal(
        (await state()).items.cloth.holder,
        "vale",
        "a card dropped on the stage plays nothing",
      );
      assert.equal((await state()).turn, beforeDrag.turn);
      assert.deepEqual(errors, []);
      assert.deepEqual(failed, []);
      report.push({
        width,
        height,
        artFraction: geometry.art / geometry.card,
        errors,
        failed,
        signal: "placed lamp and held cloth; reload; ship and boarding agree",
        navigation:
          "overflow, wheel, keyboard, cancel, selection, boarding, travel, reload",
      });
    } catch (error) {
      await page.screenshot({
        path: new URL(`failure-${width}.png`, output).pathname,
        fullPage: true,
      });
      console.error({ width, errors, failed });
      throw error;
    } finally {
      await page.close();
    }
  }
  await writeFile(
    new URL("report.json", output),
    JSON.stringify(report, null, 2),
  );
  console.log("Image-first cards: desktop, phone and short landscape passed.");
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
