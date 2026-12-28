import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { webkit } from "playwright";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave, holdChoice } from "../card-game/world.mjs";
import {
  actionLabel,
  choosePersonCard,
  focusedHandCard,
  revealPersonCard,
  selectCard as selectDesktopCard,
  revealCard,
  readyActionButton,
  smokeWidths,
  tapCard,
} from "./card-browser-helpers.mjs";

const browserName = process.env.CARD_BROWSER || "chromium";
assert(["chromium", "webkit"].includes(browserName), `Unknown CARD_BROWSER: ${browserName}`);
const output = new URL(
  `../../output/card-actions${browserName === "chromium" ? "" : `-${browserName}`}/`,
  import.meta.url,
);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = browserName === "chromium"
  ? await launchCardBrowser()
  : await webkit.launch({ headless: true });
const LAMP_HELD = "Vale holds the Lamp.";
const meeting = () => {
  const s = createWorld({ seed: 2531 });
  s.actors.moth.place = s.actors.keeper.place = "station";
  s.items.lamp.holder = "vale";
  return s;
};
async function measureHand(page, selector) {
  return page.evaluate(async (selector) => {
    const button = document.querySelector('#hand [data-card="vale"]'),
      start = button.closest(".card-frame").getBoundingClientRect().top,
      nameStart = button.querySelector(".name").getBoundingClientRect().top,
      hand = () => document.querySelector("#hand").getBoundingClientRect(),
      handStart = hand(),
      quiet = document.querySelector(".dialogue").hidden;
    document.querySelector(selector).click();
    const current = document.querySelector('#hand [data-card="vale"]'),
      frame = current.closest(".card-frame"),
      immediate = frame.getBoundingClientRect().top,
      nameImmediate = current
        .querySelector(".name")
        .getBoundingClientRect().top,
      same = button === current;
    const motions = document
        .querySelector(".play-dock")
        .getAnimations({ subtree: true }),
      clocks = motions
        .filter((motion) =>
          motion.effect.target.matches("#hand, .action-panel"),
        )
        .map((motion) => ({
          target: motion.effect.target.id || motion.effect.target.className,
          state: motion.playState,
          duration: motion.effect.getTiming().duration,
        }));
    const settle = (promise) => promise.catch((error) => {
      if (error?.name !== "AbortError") throw error;
    });
    // Seek the midpoint directly; a redraw can cancel a replaced card's motion.
    for (const motion of motions) motion.pause();
    await Promise.all(motions.map((motion) => settle(motion.ready)));
    for (const motion of motions)
      if (motion.playState !== "idle")
        motion.currentTime = Number(motion.effect.getTiming().duration) / 2;
    const during = frame.getBoundingClientRect().top;
    await Promise.all(motions.map((motion) => {
      if (motion.playState === "idle") return;
      const finished = settle(motion.finished);
      motion.finish();
      return finished;
    }));
    return {
      start,
      immediate,
      during,
      end: frame.getBoundingClientRect().top,
      same,
      clocks,
      nameStart,
      nameImmediate,
      // The first beat's dialogue lies over the hand's foot and lifts it.
      handMoved: (quiet ? ["x", "width"] : ["x", "y", "width", "height"]).some(
        (side) => Math.abs(hand()[side] - handStart[side]) >= 1,
      ),
    };
  }, selector);
}

try {
  const viewports = new Map([
    [1440, 900],
    [390, 844],
    [360, 740],
    [320, 568],
    [667, 375],
  ]);
  for (const width of smokeWidths([...viewports.keys()])) {
    const height = viewports.get(width);
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: width === 320 ? "reduce" : "no-preference",
      hasTouch: width < 700,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const key = `cosyworld.reflected-shore.v1.actions-${width}`;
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
    await page.route("**/card-game/text", async (route) => {
      const c = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          revision: c.revision,
          model: "actions-fixture",
          entries: c.entities.map(({ id }) => ({
            id,
            text:
              c.disclosures?.find((fact) => fact.speaker === id)?.text ||
              "Let us consider this.",
          })),
        }),
      });
    });
    const card = (id) => page.locator(`#hand [data-card="${id}"]`);
    // Phone play uses the exposed card top above the dialogue, including
    // after a new scene or a storage refresh changes the hand's layout.
    const selectCard = async (page, id, options) => {
      if (width >= 700) return selectDesktopCard(page, id, options);
      const frame = card(id).locator("..");
      const wasSelected =
        (await card(id).getAttribute("aria-pressed")) === "true";
      const holder =
        (await frame.getAttribute("hidden")) !== null
          ? await frame.getAttribute("data-holder")
          : null;
      const revealed = await revealCard(page, id);
      if (
        wasSelected ||
        (await revealed.getAttribute("aria-pressed")) !== "true"
      )
        await tapCard(revealed);
      if (
        wasSelected &&
        (await revealed.getAttribute("aria-pressed")) === "true"
      )
        await tapCard(revealed);
      if (
        holder &&
        (await card(holder).getAttribute("aria-pressed")) === "true" &&
        !(await card(holder).evaluate((node) =>
          node.classList.contains("location"),
        ))
      )
        await tapCard(card(holder));
    };
    const state = () =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    const ready = async () => {
      for (let i = 0; i < 200; i++) {
        if (
          (await page.locator("#hand").getAttribute("data-cooling")) === "false"
        )
          return;
        if (
          (await page.locator("#dialogue-advance").isVisible()) &&
          (!(await page.locator("#action-beat").isVisible()) ||
            (await page.locator('#card-actions [data-action="accept"]').count()) > 0)
        )
          await page.locator("#dialogue-advance").click();
        await page.waitForTimeout(40);
      }
      throw Error("Dialogue kept the hand busy");
    };
    const load = async (world) => {
      await page.evaluate(({ key, save }) => localStorage.setItem(key, save), {
        key,
        save: encodeSave(world),
      });
      await page.reload();
      await card("vale").waitFor();
      await ready();
    };
    const labels = () =>
      page
        .locator("#card-actions button")
        .evaluateAll((buttons) =>
          buttons.map(
            (button) =>
              button.dataset.tapName ||
              button.getAttribute("aria-label") ||
              button.textContent,
          ),
        );
    // Chosen cards, not the current place raised to show its ways on.
    const chosen = () =>
      page
        .locator('#hand .card[data-selected="true"]')
        .evaluateAll((cards) => cards.map((c) => c.dataset.card).sort());
    const pressed = () =>
      page
        .locator('#hand .card[aria-pressed="true"]')
        .evaluateAll((cards) => cards.map((c) => c.dataset.card).sort());
    const shot = async (name) => {
      await page.waitForFunction(() =>
        [...document.images]
          .filter((image) => image.getClientRects().length > 0)
          .every((image) => image.complete && image.naturalWidth > 0),
      );
      await page.screenshot({
        path: new URL(`${name}-${width}.png`, output).pathname,
        fullPage: true,
      });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        true,
      );
      const styleChecks = await page.evaluate(() => {
        const cards = [...document.querySelectorAll("#hand .card")];
        const controls = [...document.querySelectorAll("#card-actions button")];
        const captions = [
          ...document.querySelectorAll(".action-beat-text, .action-beat-note"),
        ].filter(
          (node) => node.getClientRects().length && node.textContent.trim(),
        );
        return {
          tapClear: [...cards, ...controls].every(
            (node) =>
              getComputedStyle(node).webkitTapHighlightColor ===
              "rgba(0, 0, 0, 0)",
          ),
          captionsFit:
            innerWidth >= 700 ||
            captions.every((node) => {
              const range = document.createRange();
              range.selectNodeContents(node);
              return (
                range.getBoundingClientRect().height <=
                  node.getBoundingClientRect().height + 1 &&
                node.scrollWidth <= node.clientWidth + 1
              );
            }),
        };
      });
      assert(
        styleChecks.tapClear,
        "cards and context actions keep tap highlights clear",
      );
      assert(
        styleChecks.captionsFit,
        "phone action captions show their full words",
      );
      const sizes = await page
        .locator("#card-actions button")
        .evaluateAll((buttons) =>
          buttons.map(b => {
            const target = b.closest("#action-beat[data-card-tap]") ?? b;
            const { width, height } = target.getBoundingClientRect();
            return { width, height };
          }),
        );
      assert(sizes.length <= 1, `Only one action for ${name}`);
      assert(sizes.every((b) => b.height >= 44 && b.width <= width));
    };
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?table=actions-${width}`,
    );
    await card("vale").waitFor();
    await ready();
    await page.waitForFunction(
      () =>
        !document.querySelector("#hand").getAnimations({ subtree: true })
          .length,
    );
    const before = await state();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
      true,
      "the hand fits the viewport, including short landscape screens",
    );
    const movement = await measureHand(page, '#hand [data-card="vale"]');
    assert.equal(
      movement.same,
      true,
      "selection keeps the card and its focus mounted",
    );
    if (width === 320) {
      assert(Math.abs(movement.immediate - movement.end) < 1);
      assert.deepEqual(
        movement.clocks,
        [],
        "reduced motion applies the final dock layout",
      );
    } else {
      assert.deepEqual(
        movement.clocks.sort((a, b) => a.target.localeCompare(b.target)),
        [{ target: "hand", state: "running", duration: 220 }],
        "the hand animates for 220 ms",
      );
      assert(
        Math.abs(movement.immediate - movement.start) < 1,
        "selection starts at the current position",
      );
      assert(
        movement.during < movement.start && movement.during > movement.end,
        "the card passes through an intermediate position",
      );
    }
    assert.equal(
      await page.locator(".action-beat-text").textContent(),
      "Vale waits one turn.",
    );
    const message = readyActionButton(page, "wait");
    assert.equal(await message.textContent(), "Wait");
    assert.equal(await message.getAttribute("aria-label"), "Wait");
    const played = await measureHand(page, '#card-actions [data-action="wait"]:not([data-revealing="true"])');
    assert.equal(
      played.same,
      true,
      "a committed play keeps a card still in the hand (card-keep.mjs)",
    );
    // A play leaves the raised hand where the player left it (#1922); only
    // the played card's own lift settles.
    assert.equal(
      played.handMoved,
      false,
      `a play keeps the hand up at ${width}`,
    );
    await ready();
    assert.equal((await state()).turn, 1);
    for (let i = 0; i < 20 && !(await page.locator(".action-panel").isVisible()); i++) {
      if (await page.locator("#dialogue-advance").isVisible())
        await page.locator("#dialogue-advance").click();
      await page.waitForTimeout(100);
    }
    assert.equal(await page.locator(".action-panel").isVisible(), true);
    await load(meeting());
    await selectCard(page, "vale");
    await selectCard(page, "lamp");
    assert.equal(await card("moth").getAttribute("data-pair"), "Give");
    assert.equal(await card("cloth").getAttribute("data-pair"), null, "no clues on folded cards");
    assert.equal(await card("moth").evaluate(el => getComputedStyle(el, "::after").content), '"Give"');
    for (const dialog of ["menu", "history"]) {
      await page.locator("#toolbar-menu-button").click();
      await page.locator(`#${dialog}-button`).click();
      await page.keyboard.press("Escape");
      // A thing chosen from Vale's stack is the choice alone (#2256).
      assert.equal(
        await page.locator('#hand [aria-pressed="true"]').count(),
        1,
        `${dialog} preserves the chosen thing`,
      );
      assert.equal(await card("lamp").isVisible(), true);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    await page.evaluate(async () => {
      const button = document.querySelector('#hand [data-card="vale"]');
      for (let i = 0; i < 6; i++) {
        button.click();
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
    });
    await page.waitForTimeout(250);
    assert.equal(await card("vale").getAttribute("aria-pressed"), "false");
    assert.deepEqual(
      await labels(),
      ["Stow"],
      "quick reversals finish with the held Lamp alone, and its Stow",
    );
    // Wait for the existing media-query listeners as well as the new CSS.
    // WebKit can deliver the change after emulateMedia has returned.
    await page.evaluate(() => {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      window.motionPreferenceReady = query.matches
        ? Promise.resolve()
        : new Promise((resolve) =>
            query.addEventListener("change", resolve, { once: true }),
          );
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => window.motionPreferenceReady);
    await page.keyboard.press("Escape");
    const remote = meeting();
    remote.items.lamp.holder = "keeper";
    await page.evaluate(
      ({ key, save }) => {
        localStorage.setItem(key, save);
        window.dispatchEvent(
          new StorageEvent("storage", { key, newValue: save }),
        );
      },
      { key, save: encodeSave(remote) },
    );
    await ready();
    // A phone's dialogue covers the hand's foot; tap the exposed card top.
    if (width < 700) await tapCard(await revealCard(page, "keeper"));
    else await selectCard(page, "keeper");
    assert.equal(
      await card("lamp").isVisible(),
      true,
      "a storage update refreshes the holder even at the same world revision",
    );
    const refreshed = await page
      .locator("#card-actions .card-primary")
      .evaluate((button) => ({
        width: button.getBoundingClientRect().width,
        height: button.closest("#action-beat").getBoundingClientRect().height,
      }));
    assert(
      refreshed.width >= 160,
      "the update notice leaves room for whole action words",
    );
    assert(
      refreshed.height < 180,
      "the update notice keeps the action card compact",
    );
    await shot("updated-world");
    await load(meeting());
    assert.equal(await card("lamp").isVisible(), false);
    assert.equal(await card("cloth").isVisible(), false);
    assert.equal(await card("bell").isVisible(), false);
    assert.equal(await page.locator(".card-more").count(), 0);
    await shot("stacks");
    const beforeTrade = await state();
    const lamplit = meeting();
    holdChoice(lamplit, "vale", { item: "lamp", revision: lamplit.revision });
    await load(lamplit);
    // Only one place is chosen: a second replaces the first and keeps Pip.
    await selectCard(page, "moth");
    await selectCard(page, "behind-station");
    assert.deepEqual(await chosen(), ["behind-station", "moth"]);
    await selectCard(page, "pond");
    assert.deepEqual(await chosen(), ["moth", "pond"]);
    assert.deepEqual(await labels(), ["Invite Pip along"]);
    await selectCard(page, "moth");
    assert.deepEqual(await chosen(), ["pond"]);
    assert.deepEqual(await labels(), ["Travel"]);
    // Tapping the chosen way on again only lowers it (#2247); a lone way on
    // stays in view at the row's right end (#2272).
    await selectCard(page, "pond");
    assert.deepEqual(await chosen(), []);
    assert.deepEqual(await labels(), []);
    assert.equal(await card("pond").isVisible(), true);
    await page.keyboard.press("Escape");
    const friendly = meeting();
    friendly.actors.moth.trust.vale = 1;
    await load(friendly);
    const beforePersonScroll = await page
      .locator("#hand")
      .evaluate((hand) => hand.scrollLeft);
    if (width < 700) await card("moth").dispatchEvent("click");
    else await selectCard(page, "moth");
    assert.deepEqual(await labels(), ["Select a carried item to ask for it."]);
    assert.equal(await card("cloth").isVisible(), true);
    const order = await page
      .locator("#hand .card[data-card]")
      .evaluateAll((cards) => cards.map((c) => c.dataset.card));
    // The current place leads the row (#2272).
    assert.equal(order[0], "station");
    assert(order.indexOf("vale") < order.indexOf("moth"));
    assert.equal(order.at(-1), "behind-station");
    assert.equal(await card("pond").getAttribute("data-locked"), "true");
    assert.equal(await card("pond").locator(".name").innerText(), "carry a lamp");
    assert.equal(order[order.indexOf("moth") + 1], "cloth");
    if (width < 700) {
      await page.waitForTimeout(350);
      const scroll = await page.evaluate((beforeScroll) => {
        const hand = document.querySelector("#hand"),
          frame = hand
            .querySelector('[data-card="moth"]')
            .closest(".card-frame"),
          margin = Math.max(
            16,
            parseFloat(
              getComputedStyle(hand).getPropertyValue("--hand-fade"),
            ) || 0,
          ),
          offer = hand.querySelector('.want-frame[data-holder="moth"]:not([hidden])'),
          left = frame.offsetLeft - hand.offsetLeft;
        let right = left + frame.offsetWidth;
        if (offer) {
          const start = offer.offsetLeft - hand.offsetLeft;
          const space = hand.clientWidth - margin * 2;
          right = Math.max(right, Math.min(start + offer.offsetWidth, left + space));
        }
        return {
          actual: hand.scrollLeft,
          needed: Math.max(
            0,
            Math.min(
              left - margin,
              Math.max(beforeScroll, right - hand.clientWidth + margin),
            ),
          ),
        };
      }, beforePersonScroll);
      assert(
        Math.abs(scroll.actual - scroll.needed) <= 2,
        `Opening Pip shows Pip and the adjacent request without overscrolling: ${JSON.stringify(scroll)}`,
      );
    }
    await shot("pip-items");
    await selectCard(page, "moth");
    await selectCard(page, "cloth");
    assert.deepEqual(await labels(), ["Ask Pip for Black cloth"]);
    await selectCard(page, "lamp");
    assert.deepEqual(await labels(), ["Trade Lamp for Black cloth"]);
    assert.equal(await page.locator("#hand [data-pair]").count(), 0);
    assert.equal(await page.locator('.card[aria-pressed="true"]').count(), 2);
    const chosenState = await state();
    assert.equal(chosenState.actors.vale.heldItem, "lamp");
    assert.equal(chosenState.items.lamp.lit, false);
    assert.equal(
      chosenState.turn,
      before.turn,
      "holding an item costs no turn",
    );
    assert.deepEqual(
      chosenState.log,
      before.log,
      "holding an item creates no beat",
    );
    assert.deepEqual(chosenState.items, beforeTrade.items);
    await shot("trade");
    await page.locator("#card-actions button").click();
    assert.equal(await card("vale").isDisabled(), false);
    // The received cloth is raised in the hand, chosen from Vale's stacks;
    // tapping Vale folds them back to Vale alone (#2256).
    assert.deepEqual(await pressed(), ["cloth"]);
    await page.waitForFunction(() => {
      const hand = document.querySelector("#hand").getBoundingClientRect(),
        card = document
          .querySelector('#hand [data-card="cloth"]')
          .getBoundingClientRect();
      return card.left >= hand.left - 1 && card.right <= hand.right + 1;
    });
    await ready();
    await card("vale").dispatchEvent("click");
    assert.deepEqual(await pressed(), ["vale"]);
    assert.equal((await state()).turn, before.turn + 1);
    assert.equal((await state()).items.cloth.holder, "vale");
    assert.equal((await state()).items.lamp.holder, "moth");
    assert.equal(await card("cloth").isVisible(), true);
    assert.equal(await card("lamp").isVisible(), false);
    const standoff = meeting();
    standoff.actors.vale.place = standoff.actors.moth.place = "behind-station";
    await load(standoff);
    if (width === 1440) {
      assert.equal(await card("vale").getAttribute("draggable"), null, "a card in the hand is not draggable");
      const transfer = await page.evaluateHandle(() => new DataTransfer());
      await card("vale").dispatchEvent("dragstart", { dataTransfer: transfer });
      assert.equal(
        await page.locator("body").getAttribute("data-hand-expanded"),
        "false",
        "a drag does not raise the hand",
      );
      await card("vale").dispatchEvent("dragend");
      await selectCard(page, "vale");
      await selectCard(page, "moth");
      assert.equal(await card("lamp").isVisible(), true);
      assert.equal(await card("cloth").isVisible(), true);
      assert.equal((await state()).turn, 0);
      await page.keyboard.press("Escape");
    }
    await selectCard(page, "moth");
    await selectCard(page, "vale");
    assert.deepEqual(await labels(), ["Pip has a card for you."]);
    assert.equal(
      await page.evaluate(() => document.activeElement.dataset.card),
      "vale",
      "a card tap leaves keyboard focus on that card",
    );
    // A single click lowers only its card, even when Vale's stacks are open.
    // Use the DOM click directly: selection helpers may retry a still-raised
    // card and would hide the original wrong-card deselection.
    await card("vale").dispatchEvent("click");
    assert.deepEqual(await chosen(), ["moth"]);
    await card("vale").dispatchEvent("click");
    assert.deepEqual(await chosen(), ["moth", "vale"]);
    await card("moth").dispatchEvent("click");
    assert.deepEqual(await chosen(), ["vale"]);
    await card("moth").dispatchEvent("click");
    assert.deepEqual(await chosen(), ["moth", "vale"]);
    assert.deepEqual(await labels(), ["Pip has a card for you."]);
    await card("vale").dispatchEvent("click");
    assert.deepEqual(await chosen(), ["moth"]);
    await choosePersonCard(page, "moth");
    await readyActionButton(page, "talk").waitFor();
    assert.deepEqual(await labels(), ["Reveal"]);
    await page.keyboard.press("Tab");
    assert.equal(
      await page.evaluate(() => document.activeElement.dataset.action),
      "talk",
      "Tab from a person's face-down card reaches its play",
    );
    await page.keyboard.press("Escape");
    await selectCard(page, "moth");
    assert.equal((await state()).turn, 0, "selection never commits a threat");
    await selectCard(page, "cloth");
    assert.deepEqual(await labels(), ["Ask Pip for Black cloth"]);
    await readyActionButton(page, "ask").click();
    await ready();
    assert.equal((await state()).turn, 1);
    assert.equal((await state()).standoffs.length, 0);
    assert.deepEqual(await labels(), ["Threaten Pip for Black cloth"]);
    const threaten = readyActionButton(page, "threaten");
    assert.equal(await threaten.textContent(), "Threaten Pip for Black cloth");
    assert.equal(
      await page.locator(".action-beat-text").textContent(),
      "Pip doesn't trust Vale enough yet. This starts a standoff.",
    );
    await threaten.focus();
    await shot("threat");
    await page.waitForTimeout(500);
    await page.keyboard.press("Enter");
    await ready();
    assert.equal((await state()).standoffs.length, 1);
    await page.keyboard.press("Escape");
    await selectCard(page, "moth");
    assert.deepEqual(await labels(), ["Strike"]);
    await page.keyboard.press("Escape");
    await selectCard(page, "vale");
    assert.deepEqual(await labels(), ["Guard"]);
    await shot("standoff");
    await readyActionButton(page, "guard").click();
    await ready();
    assert.equal((await state()).turn, 3);
    const story = createWorld({ seed: 17 });
    story.actors.vale.place = "greek-gate";
    story.crossings["pond-greek-harbor"].discovered = true;
    await load(story);
    await choosePersonCard(page, "greek-guard");
    await readyActionButton(page, "talk").waitFor();
    assert.deepEqual(await labels(), ["Reveal"]);
    await shot("story");
    await readyActionButton(page, "talk").click();
    await ready();
    assert.equal((await state()).turn, 1);
    if ([1440, 390].includes(width)) {
      const meal = createWorld({ seed: 17 });
      meal.actors.vale.place = "greek-gate";
      meal.crossings["pond-greek-harbor"].discovered = true;
      meal.items["greek-wine-skin"].holder = "vale";
      meal.actors["greek-guard"].trust.vale = 1;
      await load(meal);
      await selectCard(page, "greek-wine-skin");
      await selectCard(page, "greek-guard");
      assert.deepEqual(await labels(), ["Give to the Gate Guard"]);
      await selectCard(page, "vale");
      assert.deepEqual(await chosen(), ["greek-wine-skin", "vale"]);
      assert.deepEqual(await labels(), ["Drink"]);
      await page.locator('#card-actions [data-action="eat"]').click();
      await ready();
      assert(
        (await state()).log.some(
          (e) =>
            e.verb === "eat" &&
            e.actorId === "vale" &&
            e.itemId === "greek-wine-skin" &&
            e.sharedWithIds?.includes("greek-guard"),
        ),
      );
    }
    if ([1440, 390].includes(width)) {
      await load(meeting());
      const reason = page.locator("#card-actions button");
      await page.keyboard.press("Escape");
      for (const id of ["moth", "keeper"]) await selectCard(page, id);
      assert.equal(await reason.count(), 1);
      assert.deepEqual(
        await labels(),
        ["Pip has a card for you."],
        "a pair with no play of its own looks at its person",
      );
      await page.keyboard.press("Escape");
      for (const id of ["vale", "lamp"]) await selectCard(page, id);
      await page.locator('#action-beat[data-card-tap]').waitFor();
      assert.equal(await reason.count(), 1);
      await page
        .locator('#card-actions [data-stow="lamp"][data-revealing="false"]')
        .waitFor();
      assert.equal(await actionLabel(reason), "Stow");
      assert.equal(await reason.textContent(), "Stow");
      assert.equal(await reason.getAttribute("data-stow"), "lamp");
      assert.equal(
        await page.locator(".action-beat-text").textContent(),
        LAMP_HELD,
        "a held thing with no play of its own says who holds it",
      );
      await shot("no-play");
      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.stow),
        "lamp",
        "Tab from a card reaches Stow",
      );
      const turn = (await state()).turn;
      await page.keyboard.press("Enter");
      assert.deepEqual(await chosen(), [], "Stow puts the Lamp away");
      assert.equal((await state()).turn, turn, "Stow plays nothing");
      await revealPersonCard(page, "moth");
      assert.equal(await focusedHandCard(page), "moth", "a play leaves focus on its card");
      await ready();
      assert.equal((await state()).turn, turn + 1);
      await page.keyboard.press("Escape");
      for (const id of ["vale", "lamp", "pond"]) await selectCard(page, id);
      assert.deepEqual(await chosen(), ["lamp", "pond"]);
      await page.locator('#card-actions [data-revealing="false"]').click();
      assert.equal(await focusedHandCard(page), "pond", "a queued play leaves focus on its card");
      await page.waitForFunction(
        (key) =>
          JSON.parse(localStorage.getItem(key)).actors.vale.place === "pond" &&
          document.querySelector(".play-dock").dataset.covered === "false" &&
          (document.querySelector("#speech-hint").textContent === "Continue" ||
            document.querySelector("#hand").dataset.cooling === "false"),
        key,
      );
      if (
        (await page.locator("#speech-hint").textContent()) === "Continue"
      )
        await page.locator("#dialogue-advance").dispatchEvent("click");
      await page.waitForFunction(() =>
        document.querySelector("#hand").dataset.cooling === "false" &&
        document.activeElement.matches("#hand .card-frame:not([hidden]) .card"),
      );
      assert.equal(await focusedHandCard(page), "pond", "travel returns focus to the hand");
      const sleeping = meeting();
      sleeping.actors.moth.sleeping = { since: 0, place: "station", until: 4 };
      await load(sleeping);
      for (const id of ["moth", "behind-station"]) await selectCard(page, id);
      assert.deepEqual(await chosen(), ["behind-station", "moth"]);
      assert.equal(await reason.count(), 1);
      assert.equal(await reason.getAttribute("data-blocked"), "asleep");
      assert.equal(await reason.getAttribute("data-action"), null);
      assert.equal(await actionLabel(reason), "Pip is asleep");
    }
    assert.deepEqual(errors, []);
    console.log(
      `Actions, item stacks, trade, standoff, story choices and keyboard passed in ${browserName} at ${width}px.`,
    );
    await page.close();
  }
} finally {
  for (const context of browser.contexts())
    for (const page of context.pages())
      await page.screenshot({
        path: new URL(`failure-${page.viewportSize().width}.png`, output)
          .pathname,
      });
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
