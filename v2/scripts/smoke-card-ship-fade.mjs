// The Greek ship docking where the player waits fades in: the ship painted
// over Black Pond and the berth at the Wine-Dark Harbor. Its card folds into
// the ways stack. It fades out as it sails, and nothing is left holding a
// style or blocking a click.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { decodeSave, encodeSave, legalActions } from "../card-game/world.mjs";
import { profiles } from "../card-game/memory.mjs";
import { isCourse, moveTransport, setCourse, summonTransport } from "../card-game/pack-transport.mjs";
import { stowProvisions } from "../../test/helpers/provisions.mjs";
import { openDoorStart } from "../../test/helpers/open-door.mjs";
import {
  readyActionButton,
  revealCard,
  clearSelection,
  selectCard,
} from "./card-browser-helpers.mjs";

const output = new URL("../../output/ship-fade/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({
    args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [],
  });
  for (const [place, away, topWay] of [
    ["pond", "greek-harbor", "station"],
    ["greek-harbor", "pond", "greek-road-thebes"],
  ]) {
    const table = `ship-fade-${place}`;
    const key = `cosyworld.reflected-shore.v1.${table}`;
    const fixture = openDoorStart();
    fixture.playerActorId = "mara";
    fixture.sharedVersion = 1;
    fixture.controlledActors = ["vale", "mara"];
    fixture.presentActors = ["mara"];
    fixture.actors.mara.place = place;
    // The Open Door fixture can catch the ship at sea with the Bard aboard,
    // bound for the harbor. Land its riders there and dock the empty ship at
    // the far port through the rules: setting only `dock` leaves a ship at
    // sea already at its destination, which the save check rejects, and the
    // page then plays a fresh world instead.
    for (const a of Object.values(fixture.actors))
      if (a.place === "greek-ship") a.place = "greek-harbor";
    const destination = place === "pond" ? away : "greek-piraeus";
    Object.assign(fixture.actors["greek-rhapsode"], {
      place,
      want: {
        kind: "place",
        target: destination,
        since: fixture.turn,
        refusals: 0,
      },
    });
    summonTransport(fixture, "greek-ship", away);
    assert.equal(fixture.transports["greek-ship"].dock, away);
    decodeSave(encodeSave(fixture));
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ({ key, save, seen }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false }),
        );
      },
      { key, save: encodeSave(fixture), seen: Object.keys(profiles) },
    );
    await page.route("**/card-game/text", (route) => {
      const input = route.request().postDataJSON();
      route.fulfill({
        json: {
          revision: input.revision,
          model: "ship-fade-fixture",
          entries: input.entities.map(({ id }) => ({ id, text: "Hm." })),
        },
      });
    });
    const ship = () =>
      page.evaluate((key) => {
        const t = JSON.parse(localStorage.getItem(key)).transports[
          "greek-ship"
        ];
        return { dock: t.phase === "sea" ? null : t.dock };
      }, key);
    // Samples every frame after a play, until the play has rendered and its
    // fades have settled: the opacity each layer showed. Slow CI renderers
    // draw few frames, so check for a mid-fade sample, not a count.
    const watch = () =>
      page.evaluate(() => {
        const seen = (window.__fade = {
          overlay: [],
          card: [],
          ghost: [],
          stop: false,
        });
        const tick = () => {
          const overlay = document.querySelector("#location-overlay");
          if (overlay && !overlay.hidden)
            seen.overlay.push(+getComputedStyle(overlay).opacity);
          const card = document
            .querySelector('#hand [data-card="greek-ship"]')
            ?.closest(".card-frame");
          if (card && !card.hidden)
            seen.card.push(+getComputedStyle(card).opacity);
          const ghost = document.querySelector(".backdrop-fading");
          if (ghost) seen.ghost.push(+getComputedStyle(ghost).opacity);
          if (!seen.stop) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    const wait = async () => {
      await clearSelection(page);
      await selectCard(page, "mara");
      // Repeating the same choice offers Sleep. Lower and reselect Mara
      // through the card controls to restore a single-turn Wait.
      await selectCard(page, "mara");
      await selectCard(page, "mara");
      const shown = await page
        .locator("#hand")
        .getAttribute("data-presented-revision");
      await watch();
      // Selecting Mara starts her action sentence. Its first tap while
      // revealing finishes the words; only a ready button plays Wait.
      const action = readyActionButton(page, "wait").first();
      await action.waitFor();
      const now = decodeSave(await page.evaluate((key) => localStorage.getItem(key), key));
      const label = legalActions(now, "mara").some((a) => a.kind === "wait" && a.waitingForShip)
        ? "Wait for ship" : "Wait";
      assert.equal(await action.getAttribute("aria-label"), label);
      await action.click();
      // Settled: the hand shows the play's revision, the overlay has no fade
      // running or waiting on its image (fadeLayer holds opacity 0 inline
      // while it decodes), and no berth crossfade ghost remains.
      // Bounded, so a play that never renders or a fade that never ends
      // fails here with its reason instead of holding the CI shard.
      await page
        .waitForFunction(
          (shown) => {
            if (
              document.querySelector("#hand")?.dataset.presentedRevision ===
              shown
            )
              return false;
            const overlay = document.querySelector("#location-overlay");
            if (
              overlay &&
              (overlay.getAnimations().length || overlay.style.opacity)
            )
              return false;
            return !document.querySelector(".backdrop-fading");
          },
          shown,
          { timeout: 25_000 },
        )
        .catch(async (error) => {
          const diagnostic = await page
            .evaluate((key) => {
              const overlay = document.querySelector("#location-overlay");
              return {
                savedRevision: JSON.parse(localStorage.getItem(key))?.revision,
                shownRevision:
                  document.querySelector("#hand")?.dataset.presentedRevision,
                overlayHidden: overlay?.hidden,
                overlayStyle: overlay?.style.opacity,
                animations: overlay?.getAnimations().map((a) => a.playState),
                ghosts: document.querySelectorAll(".backdrop-fading").length,
                action: document.querySelector("#card-actions")?.textContent,
              };
            }, key)
            .catch(() => null);
          await page
            .screenshot({
              path: new URL(`${place}-failed.png`, output).pathname,
            })
            .catch(() => {});
          throw new Error(
            `Wait after revision ${shown} never settled within 25 s: the hand did not present a new revision, or the ship overlay or berth crossfade kept fading. ${JSON.stringify(diagnostic)}. ${error.message}`,
          );
        });
      const samples = await page.evaluate(() => {
        window.__fade.stop = true;
        return window.__fade;
      });
      return samples;
    };
    await page.goto(`${origin}/?table=${table}&shore=painted`);
    await page.waitForSelector("#hand .card");
    await page.waitForTimeout(2000);
    const ways = () =>
      page.locator("#hand .card.location").evaluateAll(
        (cards, here) =>
          cards.map((card) => card.dataset.card).filter((id) => id !== here),
        place,
      );
    const beforeWays = await ways();
    assert.equal(beforeWays[0], topWay);
    assert(!beforeWays.includes("greek-ship"));
    let fade;
    for (let n = 0; n < 8 && (await ship()).dock !== place; n++)
      fade = await wait();
    assert.equal((await ship()).dock, place, "the ship comes to the waiter");
    const mid = (values) => values.some((v) => v > 0.05 && v < 0.95);
    // Ways on stack at the right (#2272), separate from the current place.
    // In both fixtures the ship joins beneath the existing first way.
    const shipCard = page.locator('#hand [data-card="greek-ship"]');
    const frame = shipCard.locator("xpath=..");
    const top = page.locator(`#hand [data-card="${topWay}"]`);
    assert.deepEqual(
      await ways(),
      [...beforeWays, "greek-ship"],
      "the ship joins the ways stack behind its first destination",
    );
    assert.equal(await top.getAttribute("aria-expanded"), "false");
    assert.equal(await frame.evaluate((el) => el.hidden), true);
    assert.deepEqual(fade.card, [], "the folded ship card stays out of sight");
    if (place === "pond") assert.ok(mid(fade.overlay), `the ship fades in: ${JSON.stringify(fade.overlay)}`);
    else assert.ok(mid(fade.ghost), "the berth crossfades to the ship");
    assert.ok(
      await page.evaluate(() =>
        [...document.querySelectorAll("#stage > canvas[data-depth]")].every(
          (canvas) =>
            canvas.compareDocumentPosition(
              document.querySelector("#location-overlay"),
            ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ),
      "the ship is drawn above the moving backdrop",
    );
    await page.screenshot({
      path: new URL(`${place}-docked.png`, output).pathname,
    });
    // Settled: no animation or inline style left, and the card takes clicks
    // once the ways stack is open.
    await revealCard(page, "greek-ship");
    assert.equal(await top.getAttribute("aria-expanded"), "true");
    assert.equal(await frame.evaluate((el) => el.hidden), false);
    assert.equal(await shipCard.isVisible(), true);
    await page.waitForTimeout(600);
    const settled = await page.evaluate(() => {
      const card = document.querySelector('#hand [data-card="greek-ship"]');
      card.scrollIntoView({ block: "nearest", inline: "center" });
      const frame = card.closest(".card-frame");
      const overlay = document.querySelector("#location-overlay");
      const box = card.getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      return {
        animations: [frame, overlay]
          .filter(Boolean)
          .flatMap((el) => el.getAnimations()).length,
        opacity: +getComputedStyle(frame).opacity,
        overlayStyle: overlay?.style.opacity || "",
        hit: card.contains(hit),
      };
    });
    assert.deepEqual(settled, {
      animations: 0,
      opacity: 1,
      overlayStyle: "",
      hit: true,
    });
    assert.equal(await frame.count(), 1);
    // Board the Bard early so departure does not depend on his schedule.
    if (place === "greek-harbor") {
      const next = decodeSave(await page.evaluate(key => localStorage.getItem(key), key));
      const bard = "greek-rhapsode", vessel = "greek-ship";
      next.actors[bard].place = vessel;
      moveTransport(next, place, vessel);
      stowProvisions(next, vessel);
      assert(isCourse(next, vessel, destination, bard));
      setCourse(next, vessel, destination);
      next.revision = 1 + Number(await page.locator("#hand").getAttribute("data-presented-revision"));
      await page.evaluate(({ key, newValue }) => {
        localStorage.setItem(key, newValue);
        window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
      }, { key, newValue: encodeSave(next) });
      await page.waitForFunction((revision) =>
        document.querySelector("#hand").dataset.presentedRevision === String(revision), next.revision);
    }
    for (let n = 0; n < 32 && (await ship()).dock === place; n++)
      fade = await wait();
    assert.notEqual((await ship()).dock, place, "the ship sails on");
    if (place === "pond") {
      assert.ok(mid(fade.overlay), "the ship fades out");
      assert.equal(await page.locator("#location-overlay").isHidden(), true);
    } else
      assert.ok(
        mid(fade.ghost),
        `the ship crossfades to the berth: ${JSON.stringify(fade.ghost)}`,
      );
    assert.deepEqual(errors, []);
    console.log(`Ship fade: arrival and departure at ${place} passed.`);
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
