import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { greekBeforeFuneral } from "../../test/journeys/greek-before-funeral.mjs";
import { journeyWorlds } from "../../test/helpers/journey.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { createServer } from "../card-game/serve.mjs";
import { encodeSave, exits } from "../card-game/world.mjs";
import { readyActionButton, selectCard, settleHand } from "./card-browser-helpers.mjs";

const writ = "greek-creon-writ", guard = "greek-guard", gate = "greek-gate";
const give = greekBeforeFuneral.steps.findIndex(step => step.kind === "give" && step.item === writ);
assert(give >= 0);
const { atGate } = journeyWorlds({
  ...greekBeforeFuneral,
  name: "writ-at-gate",
  steps: [...greekBeforeFuneral.steps.slice(0, give), { at: "atGate" }],
});
assert.equal(atGate.items[writ].holder, "vale");
assert.equal(atGate.actors.vale.heldItem, writ);

const browserType = { chromium, webkit }[process.env.CARD_BROWSER || "chromium"];
const browser = await browserType.launch();
const server = createServer();
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  for (const reducedMotion of ["reduce", "no-preference"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion });
    page.setDefaultTimeout(45_000);
    const table = "writ-receipt";
    const key = `cosyworld.reflected-shore.v1.${table}`;
    await page.addInitScript(({ key, save, seen }) => {
      // Record the native effect as it starts, including any replay on reload.
      window.receipts = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (animation.id === "custody-arrival")
          window.receipts.push(this.querySelector("[data-card]")?.dataset.card);
        return animation;
      };
      if (!localStorage.getItem(key)) localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false }));
    }, { key, save: encodeSave(atGate), seen: availableCards(atGate) });
    await page.route("**/card-game/text", route => route.fulfill({ status: 503, json: { error: "fixture" } }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=${table}`);
    const guardCard = page.locator(`#hand [data-card="${guard}"]`);
    const painting = page.locator("#backdrop");
    await guardCard.waitFor();
    await settleHand(page);
    assert.match(await painting.getAttribute("src"), /city-gate-closed/);
    await selectCard(page, guard, { touch: true });
    const action = readyActionButton(page, "give");
    await action.waitFor();
    await action.click();
    await page.waitForFunction(guard => window.receipts.includes(guard), guard);
    assert.deepEqual(await page.evaluate(() => window.receipts), [guard]);
    const readSave = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    const committed = await readSave();
    assert.equal(committed.items[writ].holder, guard);
    assert.equal(committed.actors[guard].place, gate);
    assert.equal(exits(committed, gate, "vale").includes("greek-battlefield"), false);
    assert.match(await painting.getAttribute("src"), /city-gate-closed/);
    await page.reload();
    await guardCard.waitFor();
    await settleHand(page);
    assert.deepEqual(await page.evaluate(() => window.receipts), []);
    assert.equal((await readSave()).items[writ].holder, guard);
    assert.match(await painting.getAttribute("src"), /city-gate-closed/);
    await page.close();
    console.log(`Writ handover and resume passed (${reducedMotion})`);
  }
} finally {
  await browser.close();
  server.close();
}
