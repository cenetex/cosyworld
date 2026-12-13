// Face-down cards use a plain back; real locks use the keyhole. At
// the shut City Gate the battlefield is a nameless lid with a red edge.
// Talk gives the guard's quest. Giving Creon's Writ sends the guard to
// Creon. His departure opens the way; redraws preserve the open box.
//
//   node v2/scripts/smoke-card-locked-box.mjs [screenshot-dir]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave, legalActions } from "../card-game/world.mjs";
import { greekErrands } from "../../test/helpers/greek-opening.mjs";
import { profiles } from "../card-game/memory.mjs";
import {
  clearSelection,
  readyActionButton,
  revealCard,
  selectCard,
  smokeWidths,
  tapCard,
} from "./card-browser-helpers.mjs";

const FIELD = "greek-battlefield";
const output = new URL(
  process.argv[2]
    ? `file://${process.argv[2].replace(/\/?$/u, "/")}`
    : "../../output/locked-box/",
  import.meta.url,
);
await mkdir(output, { recursive: true });
const world = structuredClone(greekErrands().decree);
world.actors.vale.place = "greek-gate";
world.crossings["pond-greek-harbor"].discovered = true;
for (const id of ["lamp", "cloth"]) world.items[id].holder = "pond";
world.packs["greek-drama"].receipts["greek-creon-grants-writ"] = world.turn;
world.guardLoans = { "greek-creon-writ": "vale" };
world.items["greek-creon-writ"].holder = "vale";
const save = encodeSave(world);
const pond = createWorld({ seed: 17 });
pond.actors.vale.place = "pond";
pond.actors.vale.visited.push("pond");
const pondSave = encodeSave(pond);
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  for (const width of smokeWidths([1440, 390]))
    for (const reduced of [false, true]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        hasTouch: width === 390,
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      // COSYWORLD_CPU_THROTTLE=4 slows the page, as a loaded runner does.
      if (process.env.COSYWORLD_CPU_THROTTLE)
        await (await page.context().newCDPSession(page)).send(
          "Emulation.setCPUThrottlingRate",
          { rate: Number(process.env.COSYWORLD_CPU_THROTTLE) },
        );
      const key = `cosyworld.reflected-shore.v1.locked-box-${width}-${reduced}`;
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(
        ({ key, save, seen }) => {
          if (!localStorage.getItem(key)) {
            localStorage.setItem(key, save);
            localStorage.setItem(`${key}.seen.covered`, JSON.stringify(["greek-creon-writ"]));
            localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
          }
        },
        { key, save, seen: Object.keys(profiles).filter((id) => id !== "greek-creon-writ" && (!reduced || id !== FIELD)) },
      );
      await page.route("**/card-game/text", (route) => {
        const context = route.request().postDataJSON();
        return route.fulfill({
          json: {
            revision: context.revision,
            model: "locked-box-fixture",
            entries: context.entities.map(({ id }) => ({
              id,
              text:
                context.disclosures?.find((fact) => fact.speaker === id)
                  ?.text || "Let us consider this.",
            })),
          },
        });
      });
      const field = page.locator(`#hand [data-card="${FIELD}"]`);
      const attr = (name) => field.getAttribute(name);
      const ready = () =>
        page.waitForFunction(
          () => {
            const next = document.getElementById("dialogue-advance");
            if (next?.checkVisibility()) next.click();
            return document.getElementById("hand").dataset.cooling === "false";
          },
          null,
          { polling: 40 },
        );
      const playAction = async (kind) => {
        const prompt = page.locator(`#card-actions [data-action="${kind}"]`);
        await prompt.evaluate((button) => {
          if (button.dataset.revealing === "true") button.click();
        });
        const action = readyActionButton(page, kind);
        await action.waitFor();
        await action.click();
      };
      const shot = async (name, wait = 900) => {
        if (reduced) return;
        await page.waitForTimeout(wait);
        await page.screenshot({
          path: new URL(`${name}-${width}.png`, output).pathname,
        });
      };
      const boxed = async () => {
        await revealCard(page, FIELD);
        assert.equal(await field.locator("..").getAttribute("data-holder"), null);
        assert.equal(await attr("data-gate-lock"), "true");
        assert.ok(await field.evaluate((el) => el.classList.contains("item")));
        assert.equal(await attr("data-locked"), "true");
        assert.equal(await field.locator(".name").textContent(), "Locked");
        assert.equal(
          await field.evaluate((el) => getComputedStyle(el).borderTopColor),
          "rgb(226, 72, 58)",
        );
        assert.ok(await field.locator(".card-back").isVisible());
        assert.ok(!(await field.locator(".art img").first().isVisible()));
        assert.equal(await attr("aria-label"), "Defeat the guard");
      };
      const open = async () => {
        await revealCard(page, FIELD);
        await page.waitForFunction(
          (id) =>
            !document.querySelector(`[data-card="${id}"]`).dataset.revealing,
          FIELD,
        );
        assert.equal(await attr("data-locked"), "false");
        assert.equal(await field.locator("..").getAttribute("data-holder"), null);
        assert.ok(await field.evaluate((el) => el.classList.contains("location")));
        assert.match(await field.locator(".name").textContent(), /Battle/u);
        assert.ok(!(await field.locator(".card-back").isVisible()));
      };

      const at = `http://127.0.0.1:${server.address().port}`;
      await page.goto(`${at}/?table=locked-box-${width}-${reduced}`);
      await ready();
      await boxed();
      await selectCard(page, FIELD);
      assert.doesNotMatch(await page.locator(".action-beat-text").textContent(), /Creon|Writ/u);
      await shot("01-locked-box");
      const lidState = (card) => card.evaluate((el) => ({
        src: el.querySelector(".card-back").src,
        name: el.querySelector(".name").textContent,
        label: el.getAttribute("aria-label"),
        border: getComputedStyle(el).borderTopColor,
        outline: getComputedStyle(el.querySelector(".card-back")).outline,
        width: getComputedStyle(el).width,
        height: getComputedStyle(el).height,
      }));
      assert.ok(await field.isVisible(), "measure the locked box before folding its stack");
      const closedLid = await lidState(field);
      await page.keyboard.press("Escape");
      await selectCard(page, "vale");
      const writ = page.locator('#hand [data-card="greek-creon-writ"]');
      const chooseWrit = async () => {
        if (!(await writ.isVisible())) await selectCard(page, "vale");
        await writ.waitFor();
        await selectCard(page, "greek-creon-writ");
      };
      assert.equal(await writ.getAttribute("data-unrevealed"), "true");
      assert.equal(await writ.getAttribute("data-locked"), "false");
      assert.equal(await writ.getAttribute("data-tier"), "common");
      assert.equal(await writ.getAttribute("data-level"), "1");
      const plainLid = await lidState(writ);
      assert.match(plainLid.src, /card-back(?:[.-])/u);
      assert.doesNotMatch(plainLid.src, /locked/u);
      assert.notEqual(plainLid.src, closedLid.src);
      assert.notEqual(plainLid.border, closedLid.border);
      assert.equal(plainLid.name, "");
      assert.equal(plainLid.label, "Closed box. Select to inspect.");
      assert.doesNotMatch(await page.locator('[data-card="vale"] .sr-only').textContent(), /Creon|Writ/u);
      assert.equal(plainLid.width, closedLid.width);
      assert.equal(plainLid.height, closedLid.height);
      assert.equal(await page.locator('[data-card="vale"]').getAttribute("data-unrevealed"), "false");
      assert.equal(await page.locator('[data-card="vale"]').getAttribute("data-locked"), "false");
      assert.equal(await page.locator('[data-card="vale"]').locator("..").locator(".held-preview").getAttribute("src"), plainLid.src);
      await shot("01-three-card-states");
      await page.reload();
      await ready();
      await selectCard(page, "vale");
      assert.equal(await writ.getAttribute("data-unrevealed"), "true");
      assert.equal(await writ.getAttribute("data-locked"), "false");
      await revealCard(page, "greek-creon-writ");
      assert.equal(await writ.getAttribute("data-locked"), "false");
      assert.match(await writ.getAttribute("aria-label"), /Creon/u);
      await page.keyboard.press("Escape");
      await revealCard(page, "greek-guard");
      await page.keyboard.press("Escape");
      const state = () =>
        page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
      const questState = async () => {
        const saved = await state();
        return {
          turn: saved.turn,
          revision: saved.revision,
          eventSeq: saved.eventSeq,
          log: saved.log,
          quests: Object.fromEntries(
            Object.entries(saved.actors).map(([id, actor]) => [
              id,
              { want: actor.want, under: actor.under },
            ]),
          ),
          packs: Object.fromEntries(
            Object.entries(saved.packs).map(([id, pack]) => [
              id,
              { flags: pack.flags, receipts: pack.receipts },
            ]),
          ),
        };
      };
      // Escape preserves the held writ; inspect the box alone first.
      await clearSelection(page);
      const beforeBox = await questState();
      // Selecting the box keeps its contents concealed. Talk gives the guard's quest.
      await selectCard(page, FIELD);
      const lock = page.locator('#card-actions [data-blocked="gate"]');
      assert.equal(await lock.textContent(), "");
      assert.equal(
        await page.locator(".action-beat-text").textContent(),
        "Give Creon's Writ to the Gate Guard",
      );
      assert.equal(await lock.isDisabled(), true);
      assert.equal(await lock.getAttribute("aria-description"), await page.locator(".action-beat-text").textContent());
      assert.equal(await page.locator("#selection-name").textContent(), "Closed box");
      assert.match(await page.locator("#play-readout").textContent(), /Give Creon's Writ to the Gate Guard/u);
      assert.doesNotMatch(await page.locator("#play-readout").textContent(), /Battlefield/u);
      assert.deepEqual(await questState(), beforeBox, "box preview adds no quest or outcome");
      await clearSelection(page);
      await chooseWrit();
      const beforePair = await questState();
      await selectCard(page, FIELD);
      assert.equal((await state()).actors.vale.heldItem, "greek-creon-writ");
      assert.equal(await writ.getAttribute("aria-pressed"), "true");
      assert.equal(await field.getAttribute("aria-pressed"), "true");
      assert.equal(await lock.isDisabled(), true);
      assert.equal(await page.locator("#card-actions [data-open-box]").count(), 0);
      assert.deepEqual(await questState(), beforePair, "a held partner cannot open a locked box");
      await clearSelection(page);
      await selectCard(page, "greek-guard");
      if (await page.locator('#card-actions [data-action="meet"]').count()) {
        await playAction("meet");
        await ready();
        await page.keyboard.press("Escape");
        await selectCard(page, "greek-guard");
      }
      await playAction("talk");
      await ready();
      await page.keyboard.press("Escape");
      await selectCard(page, FIELD);
      assert.equal(await page.locator('#hand .want-frame[data-quest-id="offer:0"]').count(), 0, "the shut box lays out no quest card");
      assert.equal(await page.locator('#card-actions [data-action="accept"]').count(), 0);
      assert.equal((await state()).actors.vale.want, null);
      await page.keyboard.press("Escape");
      await boxed();

      // The writ sends the guard away. His presence keeps the gate shut.
      await page.keyboard.press("Escape");
      await chooseWrit();
      await selectCard(page, "greek-guard");
      await playAction("give");
      assert.equal(
        (await state()).items["greek-creon-writ"].holder,
        "greek-guard",
      );
      await page.keyboard.press("Escape");
      await ready();
      for (let n = 0; n < 32 && (await state()).actors["greek-guard"].place === "greek-gate"; n++) {
        await boxed();
        await clearSelection(page);
        await selectCard(page, "vale");
        await playAction("wait");
        await ready();
        await page.keyboard.press("Escape");
      }
      assert.notEqual((await state()).actors["greek-guard"].place, "greek-gate", "the guard leaves to deliver the writ");
      assert.equal(await attr("data-revealing"), null);
      await revealCard(page, FIELD);
      await ready();
      await open();
      await shot("03-box-open");
      // Redraws and a reload keep it open and never turn it again.
      await selectCard(page, "vale");
      await page.keyboard.press("Escape");
      await open();
      assert.equal(await attr("data-revealing"), null);
      await page.reload();
      await ready();
      await open();
      assert.deepEqual(errors, []);
      const stackTable = `locked-stack-${width}-${reduced}`;
      const stackKey = `cosyworld.reflected-shore.v1.${stackTable}`;
      await page.addInitScript(([key, save]) => {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, save);
        localStorage.setItem(`${key}.seen.covered`, JSON.stringify(["attic", "greek-ship"]));
      }, [stackKey, pondSave]);
      await page.goto(`${at}/?table=${stackTable}`);
      await ready();
      const boxes = '#hand > .card-frame:not([hidden]) > [data-locked="true"]';
      const visible = page.locator(boxes);
      const top = visible.first();
      const tally = (count) =>
        page.waitForFunction(([selector, count]) => document.querySelectorAll(selector).length === count, [boxes, count]);
      const press = (card) => tapCard(card, { touch: width === 390 });
      const stackState = () => page.evaluate((key) => localStorage.getItem(key), stackKey);
      const snapshot = await stackState();
      await tally(1);
      assert.equal(await page.locator("#hand [data-pack]").count(), 0);
      assert.equal(await top.getAttribute("aria-expanded"), "false");
      assert.equal(await top.getAttribute("aria-label"), "2 locked boxes. Select to fan out.");
      assert.match(await top.locator("..").locator(".place-edge").getAttribute("style"), /card-back-locked/u);
      await shot("locked-stack-folded");
      await press(top);
      await tally(2);
      assert.equal(await top.getAttribute("aria-expanded"), "true");
      assert.equal(await top.getAttribute("aria-pressed"), "false");
      await page.waitForFunction((selector) =>
        [...document.querySelectorAll(selector)].every((card) => {
          const { left, top, width } = card.getBoundingClientRect();
          return card.contains(document.elementFromPoint(left + width / 2, top + 24));
        }), boxes);
      await shot("locked-stack-fanned");
      await press(top);
      assert.equal(await top.getAttribute("aria-pressed"), "true");
      await press(visible.last());
      assert.deepEqual(await visible.evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-pressed"))), ["false", "true"]);
      const picked = await visible.last().getAttribute("data-card");
      const canAccept = legalActions(pond).some((a) => a.kind === "accept" && a.box === picked && !a.curse);
      const action = page.locator("#card-actions button");
      assert.equal(await action.getAttribute("data-action"), canAccept ? "accept" : null);
      assert.equal(await action.isDisabled(), !canAccept);
      assert.notEqual(await action.getAttribute("aria-description"), "New card unlocked");
      const vale = page.locator('#hand [data-card="vale"]');
      await press(vale);
      await tally(1);
      assert.equal(await top.getAttribute("aria-expanded"), "false");
      assert.equal(await top.getAttribute("aria-pressed"), "false");
      assert.equal(await vale.getAttribute("aria-pressed"), "true");
      assert.equal(await stackState(), snapshot, "fanning and inspecting are UI-only");
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`Locked box: ${width}px, reduced motion ${reduced}, passed.`);
    }
} finally {
  await browser?.close();
  server.close();
}
