import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { createLandingWorld } from "../card-game/pack-landing.mjs";
import { packDefinition } from "../card-game/pack-registry.mjs";
import { encodeSave, legalActions, play } from "../card-game/world.mjs";
import { settleHand } from "./card-browser-helpers.mjs";

const shipmaster = "greek-shipmaster";
const start = createLandingWorld(packDefinition("greek-drama"), 17);
start.turn = start.revision = 80;
const sleeper = start.actors[shipmaster];
sleeper.sleeping = { since: 78, place: sleeper.place, until: 93 };
sleeper.slept = 78;
for (const fate of ["fate-blind", "fate-death"]) {
  start.actors[fate].place = sleeper.place;
  start.packs["shared-homes"].met[fate] = 20;
}
start.actors.vale.place = "greek-ship";
Object.assign(start.transports["greek-ship"], { phase: "arrived", riders: ["vale"], since: 80 });
const move = legalActions(start).find(a => a.kind === "move" && a.target === "greek-harbor");
const arrival = play(start, move).state;
const server = createServer(), errors = [];
const key = "cosyworld.reflected-shore.v1.harbor";
let browser;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ args: process.platform === "darwin"
    ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader"] });
  for (const width of [1672, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(({ key, save, seen }) => {
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
    }, { key, save: encodeSave(arrival), seen: [...availableCards(arrival), "greek-courtyard"] });
    await page.goto("http://127.0.0.1:" + server.address().port + "/?table=harbor");
    const sit = page.getByRole("button", { name: "Sit beside them" });
    await sit.waitFor();
    await settleHand(page);
    const target = page.locator('#cast [data-avatar="greek-shipmaster"]');
    await page.locator('[data-shore-model="greek-shipmaster"]').waitFor();
    assert.equal(await page.locator("#hand [data-harbor-focus]").getAttribute("data-card"), shipmaster);
    if (width > 1000) {
      await page.locator('#hand [data-card="greek-rhapsode"]').focus();
      assert.equal(await page.locator("#cast [data-harbor-focus]").getAttribute("data-avatar"), "greek-rhapsode");
      const box = await target.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * .7);
      await page.locator("#card-actions [data-harbor-sit]").waitFor();
      await page.locator("#card-actions").getByRole("button", { name: /talk/i }).waitFor();
      const talk = await page.locator("#card-actions button:not([data-harbor-sit])").first().boundingBox();
      const beside = await sit.boundingBox();
      assert(talk.x + talk.width <= beside.x + 1 || talk.y + talk.height <= beside.y + 1);
    }
    await sit.click();
    await page.waitForFunction(({ key, turn }) => JSON.parse(localStorage.getItem(key)).turn > turn,
      { key, turn: arrival.turn });
    await settleHand(page);
    assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).turn, key), arrival.turn + 1);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("Harbor arrival, linked focus and one turn beside Myrto passed.");
} finally {
  await browser?.close();
  server.close();
}
