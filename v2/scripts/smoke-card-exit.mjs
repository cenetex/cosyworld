import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave, holdChoice } from "../card-game/world.mjs";
import {
  pinSeed,
  readyActionButton,
  selectCard,
  smokeWidths,
} from "./card-browser-helpers.mjs";

// Cards leaving the hand fall as inert ghosts from where they lay while the
// hand redraws at once (card-exit.mjs). A reload, another tab's world and a
// new game show none, reduced motion shows none, and every ghost is
// released: many plays leave the page holding no more nodes.
const output = new URL(
  process.env.CARD_EXIT_OUTPUT || "../../output/card-exit/",
  import.meta.url,
);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
const meeting = () => {
  const s = createWorld();
  s.actors.moth.place = s.actors.keeper.place = "station";
  Object.assign(s.items.lamp, { holder: "vale", lit: true });
  holdChoice(s, "vale", { item: "lamp", revision: s.revision });
  return s;
};
try {
  for (const width of smokeWidths([390, 1440])) {
    const height = width === 390 ? 844 : 900;
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await pinSeed(page, 17);
    const key = `cosyworld.reflected-shore.v1.exit-${width}`;
    await page.addInitScript(
      ({ key, save }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false, volume: 0 }),
        );
      },
      { key, save: encodeSave(meeting()) },
    );
    await page.route("**/card-game/text", (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: "{}",
      }),
    );
    const ready = async () => {
      for (let i = 0; i < 200; i++) {
        if (
          (await page.locator("#hand").getAttribute("data-cooling")) === "false"
        )
          return;
        if (await page.locator("#dialogue-advance").isVisible())
          await page.locator("#dialogue-advance").click();
        await page.waitForTimeout(40);
      }
      throw Error("Dialogue kept the hand busy");
    };
    // Every ghost added from now on, as it was when placed.
    const watch = () =>
      page.evaluate(() => {
        window.exitWatch?.observer.disconnect();
        const seen = [];
        const observer = new MutationObserver((records) => {
          for (const ghost of records.flatMap((r) => [...r.addedNodes]))
            if (ghost.classList?.contains("beat-ghost")) {
              seen.push({
                card: ghost.querySelector(".card").dataset.card,
                box: ghost.getBoundingClientRect().toJSON(),
                looks: [ghost.inert, ghost.getAttribute("aria-hidden")],
              });
              const motion = ghost.getAnimations()[0];
              if (motion && window.exitMotions) {
                const { delay, duration } = motion.effect.getTiming();
                motion.pause();
                motion.currentTime = delay + 180;
                window.exitMotions.push({
                  motion,
                  looks: [delay, duration, getComputedStyle(ghost).pointerEvents],
                });
              }
            }
        });
        const hand = document.querySelector("#hand");
        observer.observe(hand.parentElement, {
          childList: true,
          subtree: true,
        });
        // Each card's box at the tap: cards fall from there.
        const boxes = () =>
          Object.fromEntries(
            [...hand.querySelectorAll(".card[data-card]")].map((c) => [
              c.dataset.card,
              c.parentElement.getBoundingClientRect().toJSON(),
            ]),
          );
        window.exitWatch = { observer, seen, boxes, shown: {} };
      });
    const seen = () => page.evaluate(() => window.exitWatch.seen);
    const settled = () =>
      page.waitForFunction(
        () => !document.querySelector(".card-exits > *, .travel.travelling"),
      );
    const travel = async (place) => {
      await page.keyboard.press("Escape");
      await selectCard(page, place);
      // A lone way on is chosen at one tap, so the hand may still be rising.
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      await page.evaluate(() => {
        if (window.exitWatch) window.exitWatch.shown = window.exitWatch.boxes();
      });
      await readyActionButton(page).click();
      await page.waitForFunction(
        ({ key, place }) => JSON.parse(localStorage.getItem(key)).actors.vale.place === place,
        { key, place },
      );
    };
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?shore=painted&table=exit-${width}`,
    );
    await ready();
    assert.equal(await page.locator(".card-exits > *").count(), 0);
    // Walking to the pond leaves Pip and the keeper behind. Each falls from
    // where it lay, inert, a moment apart.
    await watch();
    // Vale goes along and keeps his node (card-keep.mjs).
    await page.evaluate(() => {
      document.querySelector('#hand [data-card="vale"]').exitMark = "kept";
      window.exitMotions = [];
    });
    await travel("pond");
    await page.waitForFunction(() => window.exitWatch.seen.length);
    // Each is held a little way down its fall for the frame.
    const falling = await page.evaluate(() =>
      window.exitMotions.map(({ looks }) => looks),
    );
    assert(falling.length, "each fall plays");
    await page.screenshot({
      path: new URL(`falling-${width}.png`, output).pathname,
    });
    await page.waitForFunction(() =>
      document.querySelector("#place-title").textContent.includes("Black pond"),
    );
    const gone = (await seen()).map((g) => g.card);
    for (const card of ["moth", "keeper"])
      assert(gone.includes(card), `${card} falls: ${gone}`);
    assert(!gone.includes("pond"), "the pond stays as the current place");
    assert(!gone.includes("station"), "the station stays as the way back");
    assert(!gone.includes("vale"), "Vale goes along");
    // A change of place lets them go 50 ms apart (card-swap.mjs).
    falling.forEach((looks, i) =>
      assert.deepEqual(looks, [i * 50, 360, "none"]),
    );
    const { shown } = await page.evaluate(() => window.exitWatch);
    for (const ghost of await seen()) {
      assert.deepEqual(ghost.looks, [true, "true"]);
      const at = (box) =>
        Math.abs(ghost.box.left - box?.left) < 4 &&
        Math.abs(ghost.box.top - box?.top) < 4;
      assert(at(shown[ghost.card]), ghost.card);
    }
    await page.evaluate(() => {
      window.exitMotions.forEach(({ motion }) => motion.play());
      delete window.exitMotions;
    });
    await settled();
    await ready();
    assert.equal(
      await page.evaluate(
        () => document.querySelector('#hand [data-card="vale"]').exitMark,
      ),
      "kept",
      "Vale keeps his node",
    );
    // Ghosts are released: many plays keep few nodes that left the page.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const left = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      const { metrics } = await cdp.send("Performance.getMetrics");
      const live = await page.evaluate(() => {
        const walk = document.createTreeWalker(document);
        let count = 1;
        while (walk.nextNode()) count++;
        return count;
      });
      return metrics.find((metric) => metric.name === "Nodes").value - live;
    };
    const trip = async () => {
      for (const place of ["behind-station", "station"]) {
        await travel(place);
        await settled();
        await ready();
      }
    };
    await travel("station");
    await settled();
    await ready();
    await trip();
    await page.evaluate(() => {
      window.fallen = [];
      new MutationObserver((records) => {
        for (const { addedNodes } of records)
          for (const node of addedNodes)
            if (node.classList?.contains("beat-ghost"))
              window.fallen.push(new WeakRef(node));
      }).observe(document.querySelector(".play-dock"), { childList: true, subtree: true });
    });
    const start = await left();
    for (let i = 0; i < 5; i++) await trip();
    let grown, kept;
    for (let i = 0; i < 90; i++) {
      grown = (await left()) - start;
      kept = await page.evaluate(() => window.fallen.filter((ghost) => ghost.deref()).length);
      if (grown < 60 && !kept) break;
      await page.waitForTimeout(1000);
    }
    assert(await page.evaluate(() => window.fallen.length) >= 10, "cards fall on every trip");
    await cdp.detach();
    assert.equal(kept, 0, "every ghost is released");
    assert(grown < 60, `Falling ghosts are released: ${grown} nodes kept`);
    // Another tab's world in this one's place shows no exit.
    await watch();
    const away = meeting();
    away.actors.moth.place = away.actors.keeper.place = "pond";
    await page.evaluate(
      ({ key, save }) => {
        localStorage.setItem(key, save);
        window.dispatchEvent(
          new StorageEvent("storage", { key, newValue: save }),
        );
      },
      { key, save: encodeSave(away) },
    );
    await ready();
    assert.deepEqual(await seen(), [], "another tab's world shows no exit");
    await page.reload();
    await ready();
    assert.equal(await page.locator(".card-exits > *").count(), 0);
    // Reduced motion lets the leaving cards just go.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => window.motionPreferenceReady);
    await watch();
    await travel("pond");
    await ready();
    await travel("station");
    await ready();
    assert.deepEqual(await seen(), [], "reduced motion shows no exit");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await watch();
    await page.evaluate(() => document.querySelector("#confirm-reset").click());
    assert.deepEqual(await seen(), [], "a new game shows no exit");
    assert.deepEqual(errors, []);
    console.log(
      `Card exits fell from their places, inert and staggered, and were released at ${width}px; reload, another tab, a new game and reduced motion showed none.`,
    );
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
