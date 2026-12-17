import { atticOpening } from "../../test/fixtures/card-attic-opening.mjs";
import {
  holdItem,
  readyActionButton,
  revealCard,
  selectCard,
  settleHand,
  startNewGame,
} from "./card-browser-helpers.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import {
  createWorld,
  encodeSave,
  legalActions,
  nameOf,
  play,
} from "../card-game/world.mjs";
import { enableMotives } from "../card-game/motives.mjs";

function fixture(kind) {
  // The waiting resident is met on the first trip from the attic. Dousing
  // the lamp opens the mirror; lighting it at the pond opens the way back.
  const start =
    kind === "resident" ? atticOpening() : createWorld({ opening: true, seed: 7 });
  let s = enableMotives(start);
  s = holdItem(s, null);
  for (const target of kind === "resident" ? [] : ["pond", "attic"]) {
    if (target === "attic") s = holdItem(s, "lamp");
    const move = legalActions(s).find(
      (action) => action.kind === "move" && action.target === target,
    );
    assert.ok(move, `The opening reaches ${target}.`);
    const result = play(s, move);
    assert.ok(result.ok, result.error);
    s = result.state;
  }
  s.actors.moth.place = kind === "resident" ? "pond" : "attic";
  if (kind !== "resident") s.opening.met.moth = 0;
  if (kind === "shared") s.actors.vale.place = s.actors.moth.place = "station";
  s.items.lamp.holder = "vale";
  s.items.lamp.fuel = 8;
  return holdItem(s, kind === "shared" ? "lamp" : null);
}

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const output = new URL("../../output/movement/", import.meta.url);
await mkdir(output, { recursive: true });
const browser = await launchCardBrowser();
const results = [];
try {
  for (const [kind, width, motion, latency] of [
    ["follow", 1440, "no-preference", 0],
    ["follow", 390, "no-preference", 2500],
    ["shared", 1440, "no-preference", 0],
    ["shared-locked", 1440, "no-preference", 0],
    ["resident", 390, "no-preference", 0],
    ["follow", 390, "reduce", 0],
    ["reset", 390, "no-preference", 0],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: motion,
    });
    page.setDefaultTimeout(15000);
    const table = `move-${kind}-${width}-${motion}`;
    const key = `cosyworld.reflected-shore.v1.${table}`;
    const report = { kind, width, motion, latency, errors: [] };
    results.push(report);
    page.on("pageerror", (error) => report.errors.push(error.message));
    await page.addInitScript(
      ({ key, save, resident }) => {
        localStorage.setItem(key, save);
        if (resident) localStorage.setItem(key + ".seen", '["vale","attic","moth"]');
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false }),
        );
        window.movementCheck = { frames: [], animations: [] };
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
          // Only time the cast entrances. An avatar can have other motions.
          const avatar =
            this.matches(".portrait-body") &&
            args[1]?.fill === "backwards" &&
            this.closest("#cast [data-avatar]")?.dataset.avatar;
          if (avatar && window.movementCheck.active && document.body.dataset.place === "pond") {
            const entry = {
              avatar,
              start: performance.now(),
              opacity: Number(
                getComputedStyle(document.querySelector("#travel")).opacity,
              ),
              delay: args[1]?.delay || 0,
            };
            window.movementCheck.animations.push(entry);
            const result = animate.apply(this, args);
            void result.finished.then(
              () => (entry.end = performance.now()),
              () => {},
            );
            return result;
          }
          return animate.apply(this, args);
        };
      },
      { key, save: encodeSave(fixture(kind)), resident: kind === "resident" },
    );
    let request;
    await page.route("**/card-game/text", async (route) => {
      request = route.request().postDataJSON();
      if (latency) await new Promise((resolve) => setTimeout(resolve, latency));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          revision: request.revision,
          model: "movement-fixture",
          entries: request.entities.map(({ id }) => ({
            id,
            text: `${nameOf(id)} has something to say. The air is cool beside the water.`,
          })),
        }),
      });
    });
    try {
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?table=${table}`,
      );
      // A longer CSS fade also checks that travel follows rendered completion.
      if (kind === "follow" && width === 1440) {
        report.fadeMs = 800;
        await page.locator("#travel").evaluate((veil) => {
          veil.style.transitionDuration = "800ms";
        });
      }
      const card = (id) => page.locator(`#hand [data-card="${id}"]`);
      await card("pond").waitFor({ state: "attached" });
      await page.waitForFunction(
        () => document.querySelector("#cast .entering") === null,
      );
      await page.evaluate(() => {
        window.movementCheck.active = true;
        function sample() {
          if (!window.movementCheck.active) return;
          const hand = document.querySelector("#hand"),
            // The return card precedes the current place in the hand.
            placeCard = hand.querySelector(`.location[data-card="${document.body.dataset.place}"]:not(.want-card)`),
            bounds = hand.getBoundingClientRect(),
            place = placeCard.getBoundingClientRect();
          window.movementCheck.frames.push({
            at: performance.now(),
            backdrop: document.querySelector("#backdrop").getAttribute("src"),
            opacity: Number(
              getComputedStyle(document.querySelector("#travel")).opacity,
            ),
            speech: Boolean(document.querySelector("#dialogue-text .revealed")),
            cooling: document.querySelector("#hand").dataset.cooling,
            handStart: hand.scrollLeft,
            placeCard: placeCard.dataset.card,
            placeCardVisible:
              place.left >= bounds.left - 1 && place.right <= bounds.right + 1,
          });
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      if (kind.startsWith("shared")) await selectCard(page, "moth");
      // The pond arrives as a closed box when the lamp is first put out.
      if (kind === "resident") {
        await revealCard(page, "pond");
        // Vale's own first line (turn 0) holds the bar until it is read.
        await page.locator("#dialogue-advance").click();
      }
      await selectCard(page, "pond");
      const arrival =
        kind === "resident"
          ? page.waitForRequest(
              (r) => r.url().endsWith("/card-game/text") && r.postDataJSON().turn > 0,
            )
          : null;
      await readyActionButton(page).click();
      // Vale's turn-0 opening line is already on the bar: wait for the trip.
      if (kind === "resident")
        await page.waitForFunction(() =>
          /\/pond\./.test(document.querySelector("#backdrop").getAttribute("src")),
        );
      if (kind === "reset") {
        await startNewGame(page);
        // A new game opens on the attic without a quest reveal.
        await page.waitForFunction(
          (key) => JSON.parse(localStorage.getItem(key)).turn === 0,
          key,
        );
        await page.waitForFunction(() =>
          document.querySelector("#dialogue-text").textContent.includes("Vale has something to say"),
        );
        await settleHand(page);
        await revealCard(page, "vale");
        await revealCard(page, "attic");
        await page.waitForTimeout(2000);
        await page.evaluate(() => {
          window.movementCheck.active = false;
        });
        const saved = await page.evaluate(
          (key) => JSON.parse(localStorage.getItem(key)),
          key,
        );
        assert.equal(saved.turn, 0);
        assert.equal(saved.actors.vale.place, "attic");
        assert.equal(saved.items.lamp.lit, true);
        assert.equal(
          await page.locator("#backdrop").getAttribute("src"),
          await page.evaluate(async () =>
            (await import("/card-game/images.mjs")).imageUrl(
              "./assets/attic/attic-lit.webp",
            ),
          ),
        );
        assert.equal(
          await page
            .locator("#travel")
            .evaluate((el) => Number(getComputedStyle(el).opacity)),
          0,
        );
        assert.equal(await page.locator("#cast .entering").count(), 0);
        assert.equal(await card("vale").isDisabled(), false);
        assert.equal(request.turn, 0, "A new game asks for Vale's first line");
        assert.equal(request.action, null);
        assert.equal(
          saved.log.filter(
            (line) => line.kind === "dialogue" && line.actorId === "vale",
          ).length,
          1,
        );
        assert.deepEqual(report.errors, []);
        report.passed = true;
        continue;
      }
      // Routine travel is silent: its beat is the caption. An agreed
      // companion and a first meeting speak.
      const speaks = kind !== "follow";
      await page.waitForFunction(
        (speaks) =>
          speaks
            ? document.querySelector("#dialogue-text .revealed")
            : window.movementCheck.frames.some((frame) => frame.placeCard === "pond") &&
              (document.querySelector("#hand").dataset.cooling === "false" ||
                document.querySelector("#speech-hint").textContent === "Continue") &&
              !document.querySelector("#cast .entering") &&
              Number(
                getComputedStyle(document.querySelector("#travel")).opacity,
              ) === 0,
        speaks,
      );
      const captured = await page.evaluate(() => {
        window.movementCheck.active = false;
        return window.movementCheck;
      });
      if (!speaks) await settleHand(page);
      report.animations = captured.animations;
      const pondImage = await page.evaluate(async () =>
        (await import("/card-game/images.mjs")).imageUrl("./assets/pond.png"),
      );
      const firstPond = captured.frames.find((f) => f.backdrop === pondImage);
      const firstSpeech = speaks
        ? // Speech on the bar before the trip (Vale's turn-0 line) is not the
          // arrival's.
          captured.frames.find((f) => f.speech && f.at >= firstPond.at)
        : captured.frames.at(-1);
      if (arrival) request = (await arrival).postDataJSON();
      // Travel may draw Vale's own action reaction (a6fe6cd61), but never
      // an arrival or meeting line.
      if (!speaks)
        assert.equal(
          request?.occasion ?? "action",
          "action",
          "Travel asks only for the avatar's action reaction.",
        );
      report.firstPond = firstPond;
      report.firstSpeech = firstSpeech;
      assert.equal(firstPond.placeCard, "pond");
      assert.equal(
        firstPond.placeCardVisible,
        true,
        "Travel brings the new current place fully into view.",
      );
      if (motion !== "reduce") {
        assert(
          firstPond.opacity >= 0.99,
          "The old scene stays until the travel screen is opaque.",
        );
        assert(
          firstSpeech.opacity <= 0.01,
          "Speech starts after the travel screen clears.",
        );
        assert(
          captured.animations.every((a) => a.opacity <= 0.01),
          "Entrances play in view.",
        );
        if (speaks)
          assert(
            captured.animations.every((a) => a.end <= firstSpeech.at),
            "Speech follows the entrances.",
          );
        const vale = captured.animations.find((a) => a.avatar === "vale");
        const pip = captured.animations.find((a) => a.avatar === "moth");
        assert(vale);
        if (kind === "follow")
          assert(
            pip.start + pip.delay >= vale.start + 200,
            "Pip follows in a separate entrance.",
          );
        if (kind.startsWith("shared"))
          assert(
            Math.abs(pip.start + pip.delay - vale.start - vale.delay) < 100,
            "Agreed companions arrive together.",
          );
        if (kind === "resident") assert.equal(pip, undefined);
      }
      // Arrivals are beats in the stack; a resident who was already here
      // did nothing, so has no caption. Phones show only the front beat
      // (#1897) and keep the earlier one hidden in the stack, so read both.
      const caption = await page.locator(".dialogue").textContent();
      if (kind === "resident")
        assert.doesNotMatch(caption, /Pip (arrived|followed|travelled)/);
      else
        assert.match(
          caption,
          kind.startsWith("shared")
            ? /Pip travelled with Vale/
            : /Pip followed from Mirror attic/,
        );
      report.caption = caption;
      // New cards arrive covered in the hand (#1566), so discovery no longer
      // holds the hand while the arrival speaks.
      if (speaks)
        assert.deepEqual(
          request.outcome.avatars.find((a) => a.id === "moth")?.travel
            ?.companions ?? [],
          kind === "shared" ? ["vale"] : [],
        );
      if (kind === "shared-locked")
        assert.equal(
          request.outcome.avatars.find((a) => a.id === "moth").travel,
          null,
          "A locked attic origin is concealed from generated speech.",
        );
      await page.screenshot({ path: new URL(`${table}.png`, output).pathname });
      assert.deepEqual(report.errors, []);
      report.passed = true;
    } catch (error) {
      report.error = error.message;
    } finally {
      await page.close();
    }
    console.log(report);
  }
  await writeFile(
    new URL("report.json", output),
    JSON.stringify(results, null, 2),
  );
  assert(
    results.every((r) => r.passed),
    "Movement browser checks",
  );
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
