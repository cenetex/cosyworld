// Waking on the table. A long rest at home that meets the sleep quest a level
// card dealt goes dark with only the dreamer, shows the DREAM card,
// "Dreaming…" and the dream of a card not yet dealt, then opens on daylight
// at dawn; the sleep quest goes on waking. An ordinary long rest shows no
// dream card: the stage fades, holds black and opens on night at dusk.
// Frames go to COSYWORLD_SLEEP_FRAMES when set.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../card-game/world.mjs";
import { DREAM_FROM } from "../card-game/want.mjs";
import { arcanaCards } from "../card-game/world/catalog.mjs";
import { imageUrl } from "../card-game/images.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { levelCards } from "../card-game/quest-card.mjs";
import { arcanumArt } from "../card-game/glimpse-card.mjs";
import {
  readyActionButton,
  selectCard,
  smokeWidths,
  tapCard,
} from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await launchCardBrowser();
const output = resolve(
  process.env.COSYWORLD_SLEEP_FRAMES || "output/card-sleep-dream",
);
await mkdir(output, { recursive: true });
const WAKE_LINE = "I wake, and the attic is still warm.";
const DREAM = "I dreamt of a carved box by the cottage fire, and it was open.";

async function wake(width, { halfway, reduced = false, replace = null }) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 900 },
    reducedMotion: reduced ? "reduce" : "no-preference",
    hasTouch: width === 390,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(20000);
  // Vale sleeps in the attic: from 31 to dawn (48) holding the sleep quest
  // the Fool's deal gave, or from 6 to dusk (24) with none.
  const world = createWorld({ seed: 7 });
  world.actors.vale.place = "attic";
  world.turn = halfway ? 30 : 5;
  world.revision = Math.max(world.revision, world.turn);
  world.actors.vale.upgrades = ["arcanum-0"];
  world.actors.vale.arcana = { proved: ["arcanum-0"], did: [], level: 1 };
  world.actors.vale.want = halfway
    ? {
        kind: "place",
        target: "attic",
        since: world.turn,
        refusals: 0,
        step: { verb: "rest" },
        from: DREAM_FROM,
      }
    : null;
  world.actors.moth.want = null;
  world.actors.keeper.want = null;
  world.items.lamp.holder = "station";
  world.items.lamp.lit = false;
  const seen = [...new Set([...availableCards(world), "vale", "attic"])];
  await page.route("**/card-game/text", (route) => {
    const c = JSON.parse(route.request().postData());
    route.fulfill({
      json: {
        revision: c.revision,
        model: "fixture",
        entries: [
          {
            id: c.speakers[0],
            text:
              c.rest === "long" ? WAKE_LINE : "I sit a while by the mirror.",
          },
        ],
        omitted: c.entities
          .filter((e) => e.id !== c.speakers[0])
          .map((e) => e.id),
      },
    });
  });
  // Keep Dreaming… in front until the pending cues have been checked.
  const { promise: dreamWords, resolve: showDream } = Promise.withResolvers();
  const { promise: reflectionDone, resolve: finishReflection } =
    Promise.withResolvers();
  await page.route("**/card-game/reflections", async (route) => {
    const c = JSON.parse(route.request().postData());
    if (halfway && c.rest === "long") await dreamWords;
    await route.fulfill({
      json: {
        revision: c.revision,
        reflections:
          c.rest === "long"
            ? [
                {
                  id: "vale",
                  reflection: {
                    thought: "Something waits for me past the pond.",
                    persona: "I am Vale, and I keep going.",
                    dream: DREAM,
                  },
                },
              ]
            : [],
      },
    });
    if (c.rest === "long") finishReflection();
  });
  await page.addInitScript(
    ({ save, seen }) => {
      localStorage.setItem("cosyworld.reflected-shore.v1.dream", save);
      localStorage.setItem(
        "cosyworld.reflected-shore.v1.dream.seen",
        JSON.stringify(seen),
      );
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      // Every beat the body shows, and every label the front card shows.
      window.sleepBeats = [];
      window.frontBeats = [];
      window.wakeLineShown = false;
      addEventListener("DOMContentLoaded", () => {
        new MutationObserver(() => {
          const beat = document.body.dataset.sleep || "done";
          if (window.sleepBeats.at(-1) !== beat) window.sleepBeats.push(beat);
          const row = document.querySelector("#speech-row");
          const front = row && !row.hidden ? row.dataset.beat : "";
          if (front && window.frontBeats.at(-1) !== front)
            window.frontBeats.push(front);
          if (
            document
              .querySelector(".dialogue")
              ?.textContent.includes("I wake, and the attic")
          )
            window.wakeLineShown = true;
        }).observe(document.body, {
          attributes: true,
          subtree: true,
          childList: true,
          characterData: true,
        });
      });
    },
    { save: encodeSave(world), seen },
  );
  const touch = width === 390;
  const name = `${halfway ? "dream" : "dusk"}-${width}${reduced ? "-reduced" : ""}${replace ? `-${replace}` : ""}`;
  let frame = 0;
  const shot = (label) =>
    page.screenshot({
      path: resolve(
        output,
        `${name}-${String(++frame).padStart(2, "0")}-${label}.png`,
      ),
    });
  const beat = (value) =>
    page.waitForFunction((v) => window.sleepBeats.includes(v), value);
  const play = readyActionButton(page, "wait");
  const advance = page.locator("#dialogue-advance");
  const catcher = page.locator(".sleep-catcher");
  const savedTurn = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("cosyworld.reflected-shore.v1.dream"))
          .turn,
    );
  const cue = async (hint, label) => {
    await page.waitForFunction((value) => {
      const el = document.querySelector("#speech-hint");
      return !el.hidden && el.textContent === value;
    }, hint);
    assert.equal(await advance.getAttribute("aria-label"), label);
    const aboveHand = await page.locator("#speech-hint").evaluate((el) => {
      const { right, top, height } = el.getBoundingClientRect();
      const panel = document
        .elementsFromPoint(right - 6, top + height / 2)
        .find((node) => node.closest(".dialogue, .play-dock"));
      return Boolean(panel?.closest(".dialogue"));
    });
    assert(aboveHand, "the hand does not cover the Dream cue");
  };
  const settled = () =>
    page.waitForFunction(
      () => document.querySelector("#hand").dataset.cooling === "false",
    );
  try {
    await page.goto(`${origin}/?table=dream`);
    await page.waitForFunction(() => document.body.inert === false);
    await selectCard(page, "vale", { touch });
    await play.click();
    await cue("Tap to continue", "Continue to the next beat");
    await advance.click();
    await settled();
    await page.waitForFunction(() => !document.body.dataset.sleep);
    await shot("before");
    await page.keyboard.press("Escape");
    await selectCard(page, "vale", { touch });
    await play.waitFor();
    assert.equal(await play.getAttribute("aria-label"), "Sleep");
    await play.click();
    if (!reduced) {
      await page.waitForTimeout(450);
      await shot("fade");
    }
    await beat("held");
    await shot("held");
    if (halfway) {
      await beat("dreaming");
      await cue("Tap to stop waiting", "Stop waiting");
      assert.equal(await page.locator("#speaker").textContent(), "Dream");
      assert.match(
        await page.locator("#story-status").textContent(),
        /Dreaming…/,
      );
      // Only the dreamer stays on the dark stage.
      assert.deepEqual(
        await page.evaluate(() =>
          [...document.querySelectorAll("#cast > .portrait")]
            .filter((f) => getComputedStyle(f).opacity !== "0")
            .map((f) => f.dataset.avatar),
        ),
        ["vale"],
      );
      await shot("dreaming");
      if (replace) {
        // Exercise the real app boundary while its reflection is still away.
        if (replace === "reset") {
          await page.locator("#new-game").evaluate((button) => button.click());
          await page.locator("#confirm-reset").click();
        } else {
          await page.evaluate((save) => {
            const key = "cosyworld.reflected-shore.v1.dream";
            const oldValue = localStorage.getItem(key);
            const next = JSON.parse(save);
            next.revision = JSON.parse(oldValue).revision + 1;
            const newValue = JSON.stringify(next);
            localStorage.setItem(key, newValue);
            dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue }));
          }, encodeSave(world));
        }
        await page.waitForFunction(() => !document.body.dataset.sleep);
        showDream();
        await Promise.race([
          reflectionDone,
          page
            .waitForTimeout(20_000)
            .then(() => assert.fail("The old reflection did not settle.")),
        ]);
        await page.evaluate(
          () =>
            new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            ),
        );
        assert.equal(await page.locator(".sleep-catcher").isHidden(), true);
        assert.equal(await page.locator("[data-dreamer]").count(), 0);
        assert.equal(
          await page.locator('#speech-row[data-beat="dream"]').count(),
          0,
        );
        assert.equal(
          await page.evaluate(() => document.body.dataset.sleepDream),
          "false",
        );
        assert.equal(await savedTurn(), replace === "reset" ? 0 : world.turn);
        assert.deepEqual(errors, []);
        return;
      }
      if (touch) await catcher.tap();
      else await catcher.click();
      await cue("Tap to confirm", "Confirm");
      assert.match(
        await page.locator("#story-status").textContent(),
        /Dreaming…/,
      );
      await page.keyboard.press("Escape");
      await cue("Tap to stop waiting", "Stop waiting");
      showDream();
      await beat("dream");
      if (!reduced) {
        await cue("Tap to finish", "Finish reading");
        await page.keyboard.press("Enter");
      }
      await cue("Tap to continue", "Continue the dream");
      const turn = await savedTurn();
      await page.waitForTimeout(2300);
      assert.equal(
        await page.evaluate(() => document.body.dataset.sleep),
        "dream",
      );
      assert.equal(await savedTurn(), turn);
      assert.equal(await page.locator("#dialogue-text").textContent(), DREAM);
      await cue("Tap to continue", "Continue the dream");
      await shot("dream");
      // Activate the same button a screen reader uses, without the catcher.
      await advance.evaluate((button) => button.click());
    }
    await beat("light");
    await page.waitForTimeout(reduced ? 100 : 1100);
    await shot("light");
    await page.waitForFunction(() => !document.body.dataset.sleep, null, {
      timeout: 30000,
    });
    await page.waitForTimeout(400);
    await shot("after");
    const beats = await page.evaluate(() => window.sleepBeats);
    const order = halfway
      ? ["fade", "held", "enter", "dream", "light", "done"]
      : ["fade", "held", "light", "done"];
    assert.deepEqual(
      beats.filter((b) => order.includes(b)).slice(-order.length),
      order,
      `beats ${beats}`,
    );
    const period = await page.evaluate(
      () => document.querySelector("#stage").dataset.period,
    );
    if (halfway) {
      assert.match(period, /morning/, "a dawn wake opens on daylight");
      // The dream card stays in the beat stack, in front, and Vale never
      // spoke on waking.
      assert.equal(
        await page.evaluate(
          () => document.querySelector("#speech-row").dataset.beat,
        ),
        "dream",
      );
      assert.equal(await page.evaluate(() => window.wakeLineShown), false);
      assert.equal(await page.locator(".dialogue .glimpse-card").count(), 0);
      // The sleep quest is met, and the dream points to a card not yet dealt.
      const vale = await page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("cosyworld.reflected-shore.v1.dream"))
            .actors.vale,
      );
      assert.notEqual(vale.want?.from, DREAM_FROM, "the sleep quest is met");
      assert.equal(vale.glimpse?.kind, "arcanum");
      assert.equal(
        (vale.arcana.spread || []).some((slot) => slot.card === vale.glimpse.id),
        false,
      );
      assert.notEqual(vale.glimpse.id, "arcanum-0");
      assert.equal(vale.arcana.proved.includes(vale.glimpse.id), false);
      await page.locator("#toolbar-menu-button").click();
      await page.locator("#history-button").click();
      const entry = page.locator("#history-dialog [data-dream-entry]");
      const card = entry.locator(`.glimpse-card[data-key="arcanum:${vale.glimpse.id}"]`);
      await card.scrollIntoViewIfNeeded();
      const art = arcanaCards[vale.glimpse.id];
      assert.equal(await card.locator("figcaption").textContent(), art.name);
      assert.equal(await entry.locator("p").textContent(), DREAM);
      const asset = (url) => url.split("/assets/").at(-1);
      assert.equal(asset(await card.locator("img").getAttribute("src")), asset(imageUrl(`./${art.art}`, "card")));
      await card.locator("img").evaluate((image) => image.decode());
    } else {
      assert.match(period, /night/, "a dusk wake opens on night");
      assert.equal(
        (await page.evaluate(() => window.frontBeats)).includes("dream"),
        false,
        "an ordinary rest shows no dream card",
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    showDream();
    await page.close();
  }
}

async function dreamSpread(width, face = width === 390 ? "locked" : "up", flipHistory = false) {
  const touch = width === 390;
  const page = await browser.newPage({
    viewport: { width, height: touch ? 844 : 900 }, hasTouch: touch,
    reducedMotion: touch ? "reduce" : "no-preference",
  });
  try {
    let world = createWorld();
    world.actors.vale.arcana = {
      proved: [], did: [], questCount: flipHistory ? 120 : 21, readings: 0,
      ...(flipHistory ? {} : { level: 1, cards: { "arcanum-0": 1 } }),
    };
    if (flipHistory) {
      for (const card of ["arcanum-0", "arcanum-12", "arcanum-13"]) {
        world.actors.vale.arcana.spread = [{ card, face: "reward", done: true }];
        const collect = legalActions(world).find(action => action.label === "Collect");
        const result = play(world, collect, world.revision);
        assert(result.ok, result.error);
        world = result.state;
      }
    }
    for (const sleep of [false, true]) {
      const wait = legalActions(world).find((a) => a.kind === "wait" && Boolean(a.sleep) === sleep);
      const result = play(world, wait, world.revision);
      assert(result.ok, result.error);
      world = result.state;
    }
    const choices = levelCards(world).filter((card) => card.dream && card.choice);
    assert.equal(choices.length, 3);
    await page.addInitScript(({ save, seen }) => {
      if (localStorage.getItem("cosyworld.reflected-shore.v1.dream")) return;
      localStorage.setItem("cosyworld.reflected-shore.v1.dream", save);
      localStorage.setItem("cosyworld.reflected-shore.v1.dream.seen", JSON.stringify(seen));
    }, { save: encodeSave(world), seen: availableCards(world) });
    await page.addInitScript(() => {
      window.listenerEntrances = 0;
      window.coveredDreamFrames = 0;
      window.floatingDreamCards = 0;
      function checkFront() {
        if (document.body?.dataset.sleep === "light") window.readingReturnedToLight = true;
        if (document.querySelector(".dialogue .glimpse-card")) window.floatingDreamCards++;
        if (document.body?.hasAttribute("data-dream-reading") &&
            (document.querySelector(".dialogue")?.dataset.action === "true" ||
             document.querySelector("#speech-row")?.dataset.beat !== "dream")) window.coveredDreamFrames++;
        requestAnimationFrame(checkFront);
      }
      requestAnimationFrame(checkFront);
      document.addEventListener("animationstart", (e) => {
        if (e.animationName !== "listener-dream-arrival") return;
        window.listenerEntrances++;
        e.target.getAnimations().find((a) => a.animationName === e.animationName)?.pause();
      });
    });
    await page.goto(`${origin}/?table=dream`);
    const prompt = page.locator("#listener-choice-prompt");
    const spread = page.locator("button.listener-reading-spread");
    await spread.waitFor();
    assert.equal(await page.locator("dialog:modal").count(), 0);
    for (const key of ["Enter", "Space", "Enter"]) {
      if (await spread.locator("[data-next]").count()) await spread.press(key);
    }
    const done = page.getByRole("button", { name: "Discard the reading and shuffle the dream cards" });
    await done.waitFor();
    const faces = spread.locator("[data-revealed] img");
    const names = await faces.evaluateAll(images => images.map(image => image.alt));
    assert.deepEqual(names, flipHistory
      ? ["The Fool", "The Hanged Man", "The Nameless Card"] : ["The Fool"]);
    await page.waitForTimeout(1000);
    assert.equal(await faces.count(), names.length);
    assert.equal(await prompt.textContent(), "");
    await done.press("Enter");
    await page.locator('body[data-listener-reading-table="choice"]').waitFor({ timeout: 3500 });
    const hand = page.locator("#hand"), cards = hand.getByRole("button", { name: /^Dream /i });
    await cards.last().waitFor();
    assert.equal(await cards.count(), 3);
    assert.equal(await hand.locator("button.card").count(), 3);
    await page.locator('body[data-listener-reading-table="choice"]').waitFor();
    assert.equal(await prompt.textContent(), "Pick a card.");
    assert.equal(await prompt.getAttribute("role"), "status");
    assert.equal(await page.locator("#speech-row[data-choose-dream]").count(), 0);
    assert.equal(await page.locator("#card-actions").getByRole("button", { name: /^Dream /i }).count(), 0);
    assert.equal(await cards.locator(".quest-head").count(), 0);
    for (const hidden of ["down", "locked"]) {
      const card = choices.find((choice) => choice.face === hidden);
      const identity = world.actors.vale.arcana.spread[card.index].card;
      const html = await hand.locator(`[data-face="${hidden}"].card`).evaluate((el) => el.outerHTML);
      assert(!html.includes(identity), "The unplayed card keeps its identity hidden");
    }
    const cast = page.locator("#cast");
    const portraits = cast.locator(".portrait:not([data-removing]) img");
    await portraits.evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
    assert.deepEqual(await cast.locator(".portrait:not([data-removing])").evaluateAll(
      (figures) => figures.map((f) => f.dataset.avatar).sort()), ["listener", "vale"]);
    const listener = cast.locator("[data-dream-listener] > .portrait-body");
    if (!touch) {
      for (const [at, label] of [[180, "anticipation"], [580, "drift"], [980, "settle"]]) {
        await listener.evaluate((el, time) => {
          const motion = el.getAnimations().find((a) => a.animationName === "listener-dream-arrival");
          if (!motion) throw new Error("Missing Listener entrance");
          motion.currentTime = time;
        }, at);
        await page.screenshot({ path: resolve(output, `listener-${label}.png`) });
      }
      await listener.evaluate((el) => el.getAnimations().find((a) => a.animationName === "listener-dream-arrival").finish());
    }
    await hand.locator(".card img").evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
    assert(await page.locator("main > .dialogue").isHidden());
    const geometry = await page.evaluate(() => {
      const bounds = (e) => e.getBoundingClientRect();
      const dock = bounds(document.querySelector("#hand"));
      const prompt = bounds(document.querySelector("#listener-choice-prompt"));
      return prompt.bottom <= innerHeight && [...document.querySelectorAll("#hand .card")].every((c) => {
        const r = bounds(c);
        const img = [...c.querySelectorAll("img")].find((i) => bounds(i).width && getComputedStyle(i).visibility === "visible");
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return img?.naturalWidth && c.contains(hit) && r.left >= 0 && r.right <= innerWidth
          && r.top >= 0 && r.bottom <= prompt.top && r.top >= dock.top - 2;
      });
    });
    assert(geometry, "Every illustrated choice fits inside the visible hand");
    await page.screenshot({ path: resolve(output, `dream-spread-${width}-${face}.png`) });
    const choice = choices.find((quest) => quest.face === face);
    const expectedArt = face === "locked" ? choice.art
      : arcanumArt(world.actors.vale.arcana.spread[choice.index].card);
    const expected = imageUrl(expectedArt).split("?")[0].split("/").pop();
    const card = hand.locator(`.card[data-face="${face}"]`);
    const chosen = await card.boundingBox();
    if (touch) await tapCard(card, { touch });
    else {
      await card.focus();
      await page.keyboard.press(face === "down" ? "Space" : "Enter");
    }
    const image = page.locator(".dream-backdrop");
    await image.waitFor();
    if (touch) {
      assert.equal(await image.evaluate((img) => img.getAnimations().length), 0);
    } else {
      const steps = await image.evaluate((img) => {
        const [growth] = img.getAnimations();
        growth.pause();
        return [0, 350, 850].map((at) => {
          growth.currentTime = at;
          const rect = img.getBoundingClientRect();
          return {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
            width: rect.width,
            opacity: Number(getComputedStyle(img).opacity),
          };
        });
      });
      const [start, middle, end] = steps;
      assert(chosen);
      assert(Math.abs(start.x - (chosen.x + chosen.width / 2)) < 20);
      assert(Math.abs(start.y - (chosen.y + chosen.height / 2)) < 20);
      assert.equal(start.opacity, 0);
      assert.equal(end.opacity, 1);
      assert(middle.opacity > start.opacity && middle.opacity < end.opacity);
      assert(start.width < middle.width && middle.width < end.width);
    }
    await page.waitForSelector('body[data-dream-reading][data-sleep="dream"]');
    assert.equal(await prompt.textContent(), "");
    assert.equal(await image.evaluate((img) => new URL(img.src).pathname.split("/").pop()), expected);
    assert(await page.locator(".play-dock").isHidden());
    const saved = decodeSave(await page.evaluate(() => localStorage.getItem("cosyworld.reflected-shore.v1.dream")));
    assert.equal(saved.log.filter((entry) => entry.dream === "reading").length, 1);
    assert.equal(await listener.isVisible(), true);
    assert.equal(await listener.evaluate((el) => Number(getComputedStyle(el.closest(".portrait")).opacity)), 1);
    assert.equal(await page.locator("#action-beat").isVisible(), false);
    assert.equal(await page.evaluate(() => window.coveredDreamFrames), 0);
    assert.equal(await page.evaluate(() => window.listenerEntrances), touch ? 0 : 1);
    await page.screenshot({ path: resolve(output, `dream-reading-${width}-${face}.png`) });
    await page.getByRole("button", { name: "Continue the dream", exact: true }).waitFor();
    await page.locator(".sleep-catcher").click();
    await page.waitForFunction(() => window.readingReturnedToLight);
    assert.equal(await page.locator(".dialogue .glimpse-card").count(), 0);
    await page.screenshot({ path: resolve(output, `dream-return-${width}-${face}.png`) });
    await page.locator("body:not([data-sleep])").waitFor({ state: "attached" });
    if (face === "locked") {
      await page.locator('#speech-row[data-beat="dream"]').waitFor();
      await page.keyboard.press("ArrowUp");
      await page.locator("#live-line").waitFor();
      await page.keyboard.press("ArrowDown");
      await page.locator('#speech-row[data-beat="dream"]').waitFor();
      assert.equal(await page.locator(".dialogue .glimpse-card").count(), 0);
    }
    assert.equal(await page.evaluate(() => window.floatingDreamCards), 0);
    await page.reload();
    await hand.locator("[data-card]").first().waitFor();
    assert.equal(await cards.count(), 0);
  } finally {
    await page.close();
  }
}

try {
  for (const width of smokeWidths([390, 1440])) {
    await dreamSpread(width);
    if (width === 1440) {
      await dreamSpread(width, "down", true);
      await dreamSpread(width, "locked");
    }
    await wake(width, { halfway: true });
    await wake(width, { halfway: false });
    for (const replace of ["reset", "storage"])
      await wake(width, { halfway: true, reduced: true, replace });
    console.log(`Sleep dream passed at ${width}px.`);
  }
  await wake(390, { halfway: true, reduced: true });
  console.log("Sleep dream passed under reduced motion.");
} finally {
  await browser.close();
  server.close();
}
