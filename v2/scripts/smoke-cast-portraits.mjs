import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { actionCaption } from "../card-game/beats.mjs";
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
const landing = arrival.log.find(entry => entry.verb === move.kind && entry.actorId === move.actor && entry.locationId === move.target);
const caption = actionCaption(landing, { viewer: move.actor, here: move.target });
const plays = legalActions(arrival).filter(action => action.cards.length === 1 && action.cards[0] === shipmaster);
const server = createServer(), errors = [];
const key = "cosyworld.reflected-shore.v1.harbor";
let browser;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ args: process.platform === "darwin"
    ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader"] });
  for (const graphics of [true, false]) {
    const page = await browser.newPage({ viewport: { width: 1672, height: 844 }, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(graphics => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        if (!graphics && type.startsWith("webgl")) return null;
        return get.call(this, type, ...options);
      };
    }, graphics);
    await page.addInitScript(({ key, save, seen }) => {
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
    }, { key, save: encodeSave(arrival), seen: [...availableCards(arrival), "greek-courtyard"] });
    await page.goto("http://127.0.0.1:" + server.address().port + "/?table=harbor");
    const hand = page.locator("#hand"), casts = hand.locator("canvas[data-cast-bust]");
    const card = hand.locator('[data-card="greek-shipmaster"]');
    if (graphics) {
      await page.waitForFunction(() => document.querySelectorAll("#hand canvas[data-cast-bust]").length === 5);
      const painted = await casts.evaluateAll(nodes => nodes.map(canvas => {
        const ctx = canvas.getContext("2d");
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let warm = 0;
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 115 && pixels[i] > pixels[i + 2]) warm++;
        return [canvas.closest(".card").dataset.card, canvas.dataset.castBust, warm];
      }));
      for (const [id, role, warm] of painted) {
        assert.equal(id, role);
        assert(warm > 500, role + " has no painted face");
      }
      assert.equal(new Set(painted.map(row => row[0])).size, 5);
      assert.equal(await card.getAttribute("data-sleeping"), "true");
    } else {
      await card.locator("[data-portrait-missing]").waitFor();
      assert.equal(await casts.count(), 0);
      assert.equal(await card.locator(".name").evaluate(node => getComputedStyle(node).opacity), "1");
    }
    await settleHand(page);
    const message = page.locator('#beat-captions [data-kind="move"]');
    assert(await message.isVisible());
    assert((await message.innerText()).includes(caption.text));
    assert.equal(await page.locator("#card-actions button:visible").count(), 0);
    assert.equal(await card.locator(".art > img").isVisible(), false);
    await card.click();
    await page.locator('#hand [data-card="greek-shipmaster"][aria-pressed="true"]').waitFor();
    await settleHand(page);
    const controls = page.locator("#card-actions button:visible");
    assert.deepEqual(await controls.evaluateAll(buttons => buttons.map(b => b.dataset.action)), plays.map(a => a.kind));
    assert.equal(await page.locator("#action-beat .action-beat-text").innerText(), plays[0].text);
    assert.equal(await casts.count(), graphics ? 5 : 0);
    assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).turn, key), arrival.turn);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("Five 3D portraits, sleeping pose, card selection and missing graphics passed.");
} finally {
  await browser?.close();
  server.close();
}
