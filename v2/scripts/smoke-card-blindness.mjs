import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { profiles } from "../card-game/memory.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { readyActionButton, selectCard, smokeWidths } from "./card-browser-helpers.mjs";

const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch();
const origin = `http://127.0.0.1:${server.address().port}`;
const curse = "fate:vale:blind";
const slot = "blindness";
const key = `cosyworld.reflected-shore.v1.${slot}`;

function atThebanGate() {
  const world = createWorld({ seed: 31, packScopes: { "greek-drama": "full" } });
  Object.assign(world, { sharedVersion: 1, controlledActors: ["vale"], presentActors: ["vale"] });
  world.crossings["pond-greek-harbor"].discovered = true;
  world.items.shears.holder = "vale";
  world.actors.vale.place = world.actors.moth.place = world.actors["fate-blind"].place = "greek-gate";
  world.actors.vale.visited.push("greek-gate");
  world.actors.moth.curses = { blind: { by: "greek-tiresias", turn: 0 } };
  world.actors.moth.fateCards = { blind: 0 };
  world.actors["fate-blind"].fateStack = [{ fate: "blind", for: "vale", by: "greek-tiresias", turn: 0 }];
  return world;
}

async function ready(page) {
  await page.locator("#hand [data-card='vale']").waitFor();
  await page.getByRole("button", { name: "Continue to the next beat" })
    .click({ timeout: 500 }).catch(() => {});
  await page.locator("#hand[data-cooling='false']").waitFor();
}

async function playCard(page, kind, id) {
  await ready(page);
  await page.keyboard.press("Escape");
  await selectCard(page, id, { touch: page.viewportSize().width === 390 });
  const next = readyActionButton(page, kind).first();
  await next.waitFor();
  const turn = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).turn, key);
  await page.waitForTimeout(550);
  await next.click();
  await page.waitForFunction(({ key, turn }) => JSON.parse(localStorage.getItem(key)).turn > turn, { key, turn });
  await ready(page);
}

try {
  for (const width of smokeWidths([1440, 390])) {
    const world = atThebanGate();
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      reducedMotion: "reduce", hasTouch: width === 390,
    });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      await page.addInitScript(({ key, save, seen }) => {
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, save);
          localStorage.setItem(key + ".seen", JSON.stringify(seen));
        }
        localStorage.setItem("cosyworld.dialogue.sound", "off");
      }, { key, save: encodeSave(world), seen: [...Object.keys(profiles), ...availableCards(world), curse] });
      await page.goto(origin + "/?table=" + slot);
      await ready(page);
      const stage = page.locator("#stage");
      const screenshot = async name => {
        if (output) await page.screenshot({ path: join(output, `blindness-${name}-${width}.png`), animations: "disabled" });
      };
      assert.equal(await stage.getAttribute("data-blind"), null);
      await screenshot("sighted");
      await playCard(page, "wait", "vale");
      assert.equal(await stage.getAttribute("data-blind"), "");
      assert.equal(await page.locator("#backdrop").getAttribute("alt"), "");
      assert.equal(await stage.locator("[data-lit-edge]").count(), 0);
      assert.equal(await stage.getAttribute("data-portable-light"), "false");
      assert.equal(await page.locator("#cast").getAttribute("aria-hidden"), "true");
      assert.equal(await stage.evaluate(el => getComputedStyle(el, "::before").pointerEvents), "none");
      await page.reload();
      await ready(page);
      assert.equal(await stage.getAttribute("data-blind"), "");
      await selectCard(page, curse, { touch: width === 390 });
      await screenshot("cursed");
      await playCard(page, "move", "greek-courtyard");
      assert.equal(await stage.getAttribute("data-blind"), "");
      await page.keyboard.press("Escape");
      await selectCard(page, "shears", { touch: width === 390 });
      await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).actors.vale.heldItem === "shears", key);
      await playCard(page, "cut", curse);
      assert.equal(await stage.getAttribute("data-blind"), null);
      assert.equal(await stage.getAttribute("aria-label"), "Current scene");
      assert.notEqual(await page.locator("#backdrop").getAttribute("alt"), "");
      await screenshot("cured");
      assert.deepEqual(errors, []);
      console.log(`Blindness: delivery, reload, travel and cure passed at ${width}px.`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
