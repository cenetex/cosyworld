import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { TAP_GUARD_MS } from "../card-game/card-travel.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createLandingWorld } from "../card-game/pack-landing.mjs";
import { decodeSave, encodeSave } from "../card-game/world.mjs";
import { SAVE_BASE, PLAYING_KEY } from "../card-game/avatar-world.mjs";
import { choosePersonCard, fanQuests, openPack, pinSeed, readyActionButton, revealPersonCard } from "./card-browser-helpers.mjs";

async function continueFromPip(page) {
  const next = page.locator('#dialogue-advance[aria-label="Continue to the next beat"]');
  await next.waitFor();
  await page.waitForTimeout(TAP_GUARD_MS + 16);
  assert.equal(await page.locator(".page-fade").count(), 0);
  await next.click();
}

async function walkToGivenLamp(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await pinSeed(page, SEED);
  await page.route("**/card-game/text", (route) => route.fulfill({ status: 503, body: "Unavailable" }));
  const { choose, buttonReads, press, button } = helpers(page);
  await page.goto(`${base}/pip?c=PIP-TEST-0001`);
  // Behind the box the table is out of reach, and the tab is named for the game.
  assert.equal(await page.title(), "Lonely Forest");
  assert.equal(await page.evaluate(() => document.body.inert), true);
  await page.locator('.title-intro[data-phase="card"] .card').click();
  await page.locator(".title-intro").waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => document.body.inert), false);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.card), "moth");
  await revealPersonCard(page, "moth");
  await continueFromPip(page);
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).knowledge?.known?.vale?.["quest:moth:lamp"], key, { timeout: 4000 });
  assert.equal(await page.locator('#hand .want-frame').count(), 0, "the prelude lays no offer card");
  await page.locator('.title-intro[data-phase="ack"]').waitFor({ timeout: 8000 });
  await page.getByRole("button", { name: "Continue to the table" }).tap();
  await page.locator(".title-intro").waitFor({ state: "detached", timeout: 2500 });
  await page.locator('#hand [data-card="vale"]').waitFor();
  const carried = decodeSave(await page.evaluate((key) => localStorage.getItem(key), key));
  assert.equal(carried.run.seed, SEED);
  assert.equal(carried.actors.vale.place, "attic");
  assert.equal(carried.actors.vale.want ?? null, null);
  assert.equal(carried.knowledge.known.vale["quest:moth:lamp"].teller, "moth");
  // The opening: each face-down card chosen shows its own Reveal.
  for (const id of ["attic", "lamp"]) {
    await choose(id);
    await buttonReads(/new card unlocked/iu);
    await press(() => page.waitForFunction((id) =>
      document.querySelector(`#hand [data-card="${id}"]`)?.dataset.unrevealed === "false", id, { timeout: 1500 }));
  }
  const travel = async (place, name) => {
    await page.keyboard.press("Escape");
    await openPack(page, place);
    await choose(place);
    if ((await page.locator(`#hand [data-card="${place}"]`).getAttribute("data-unrevealed")) === "true") {
      await buttonReads(/new card unlocked/iu);
      await press(() => page.waitForFunction((id) =>
        document.querySelector(`#hand [data-card="${id}"]`)?.dataset.unrevealed === "false", place, { timeout: 1500 }));
    }
    await buttonReads(new RegExp(`(goes|carries the Lamp) to ${name}`, "iu"));
    await press(() => page.waitForFunction((name) => document.getElementById("place-title")?.textContent === name, name, { timeout: 2500 }));
  };
  await page.keyboard.press("Escape");
  for (let tries = 0; tries < 6; tries++) {
    if (!decodeSave(await page.evaluate((key) => localStorage.getItem(key), key)).items.lamp.lit) break;
    await page.locator('#hand [data-card="lamp"]').click();
    await page.waitForTimeout(400);
  }
  assert.equal(decodeSave(await page.evaluate((key) => localStorage.getItem(key), key)).items.lamp.lit, false);
  await travel("pond", "Black pond");
  await choose("moth");
  await fanQuests(page, "moth");
  await page.locator('#hand [data-quest-id="offer:moth"] > .want-card[data-unrevealed="false"]').click();
  if (await page.locator('#hand [data-card="cloth"]').getAttribute("data-unrevealed") === "true") {
    const reveal = page.locator('#card-actions [data-open-box="cloth"]:not([data-revealing="true"])');
    assert.equal(await reveal.textContent(), "Reveal");
    await reveal.click();
  }
  await page.waitForFunction(() => document.querySelector(".action-beat-text")?.textContent === "Trade Lamp for Black cloth", null, { timeout: 8000 });
  await readyActionButton(page, "trade").waitFor();
  assert.equal(await button.count(), 1, "Pip's price can be paid directly");
  await page.keyboard.press("Escape");
  await choose("vale");
  await choose("lamp");
  await choose("moth");
  await buttonReads(/gives the Lamp to Pip/iu);
  await button.first().click();
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).items.lamp.holder === "moth", key, { timeout: 8000 });
  const saved = decodeSave(await page.evaluate((key) => localStorage.getItem(key), key));
  assert.equal(saved.items.lamp.holder, "moth");
  assert.notEqual(saved.actors.vale.want?.from, "quest:from:moth");
  assert(saved.log.some((e) => e.verb === "want_met" && e.actorId === "vale" && e.ownerId === "moth"));
  assert.equal(saved.actors.vale.xp, 0);
  assert.equal(saved.actors.vale.under, undefined);
  assert.equal(saved.actors.vale.place, "pond");
  assert.deepEqual(errors, []);
  console.log("Pip first quest: box, Talk, fade, opening, Pip's card at the pond and Give passed.");
  await page.close();
}
// Choosing and pressing, waiting on what the screen shows. A press soon after
// a box opens is held back by the table, so press again until it has moved on.
function helpers(page) {
  const button = page.locator('#card-actions button:not([data-revealing="true"])');
  const label = async () => (await button.first().textContent()).trim();
  const choose = async (id) => {
    const target = page.locator(`#hand [data-card="${id}"]`);
    for (let tries = 0; tries < 4; tries++) {
      await target.click();
      if (await page.waitForFunction((cardId) => document.querySelector(`#hand [data-card="${cardId}"]`)?.getAttribute("aria-pressed") === "true", id, { timeout: 1500 }).then(() => true, () => false)) return;
    }
    throw new Error(`card ${id} never became the chosen card`);
  };
  const buttonReads = (pattern) => page.waitForFunction(([source, flags]) => new RegExp(source, flags).test(document.querySelector(".action-beat-text")?.textContent ?? ""), [pattern.source, pattern.flags]);
  const press = async (settled) => {
    for (let tries = 0; tries < 4; tries++) {
      await button.first().click();
      if (await settled().then(() => true, () => false)) return;
    }
    throw new Error(`the button "${await label()}" never took effect`);
  };
  return { choose, buttonReads, press, button };
}
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launchCardBrowser();
const output = new URL("../../output/card-pip/", import.meta.url);
await mkdir(output, { recursive: true });
const key = `${SAVE_BASE}.entry.pip`;
const SEED = 17;
const save = encodeSave(createLandingWorld(null, 17));
try {
  for (const path of ["/pip", "/pip/"])
    for (const method of ["GET", "HEAD"])
      assert.equal((await fetch(`${base}${path}`, { method })).status, 200);
  for (const [width, height] of [[1440, 900], [390, 844], [320, 568]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 700, reducedMotion: width === 320 ? "reduce" : "no-preference" });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await pinSeed(page, SEED);
    await page.route("**/card-game/text", (route) => route.fulfill({ status: 503, body: "Unavailable" }));
    await page.addInitScript(({ baseKey, playing, save }) => {
      if (!localStorage.getItem(baseKey)) {
        localStorage.setItem(baseKey, save);
        localStorage.setItem(`${baseKey}.night`, save);
        localStorage.setItem(playing, JSON.stringify({ avatar: "mara", world: "existing-world" }));
      }
    }, { baseKey: SAVE_BASE, playing: PLAYING_KEY, save });
    await page.goto(`${base}/pip`);
    const talk = readyActionButton(page, "talk");
    const box = page.locator('.title-intro[data-phase="card"] .card');
    await box.waitFor();
    if (width === 320) {
      await page.locator('.title-reveal[data-idle="hint"]').waitFor();
      assert.equal(await page.locator(".title-hint").textContent(), "open it");
      const hint = await page.locator(".title-hint").boundingBox();
      assert(hint.y > 16 && hint.y + hint.height <= height);
    }
    await page.screenshot({ path: new URL(`box-${width}.png`, output).pathname });
    await box.click();
    await page.locator(".title-intro").waitFor({ state: "detached" });
    await page.screenshot({ path: new URL(`revealed-${width}.png`, output).pathname });
    await choosePersonCard(page, "moth");
    await talk.waitFor();
    const initial = await page.evaluate((key) => localStorage.getItem(key), key);
    assert(initial, "arrival is saved before the first action");
    await page.reload();
    await choosePersonCard(page, "moth");
    await talk.waitFor();
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), key), initial);
    assert.equal(await page.locator(".title-intro").count(), 0);
    assert.equal(await page.locator("#stage").getAttribute("data-place-covered"), "true");
    assert.equal(await page.locator(".play-dock").isVisible(), true);
    assert.deepEqual(await page.locator("#hand .card[data-card]").evaluateAll((cards) => cards.map((card) => card.dataset.card)), ["moth"]);
    console.log(`Pip visible at ${width}`);
    await page.locator('#cast [data-avatar="moth"] img').evaluate(async (img) => img.decode());
    await page.waitForTimeout(1200);
    const pip = await page.locator('#cast [data-avatar="moth"]').boundingBox();
    assert(pip.width > 80 && pip.x >= 0 && pip.x + pip.width <= width);
    await page.screenshot({ path: new URL(`pip-${width}.png`, output).pathname });
    await talk.click();
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).knowledge?.known?.vale?.["quest:moth:lamp"], key, { timeout: 4000 });
    assert.equal(await page.locator('#hand .want-frame').count(), 0);
    await page.waitForTimeout(2500);
    assert.equal(await page.locator(".page-fade, .title-intro").count(), 0);
    await page.reload();
    await page.locator('#speech-row[data-beat="silent"]').waitFor();
    assert.equal(await page.locator("#dialogue-knowledge").textContent(), "Want card: Lamp");
    assert.equal(await page.locator("#beat-captions").textContent(), "");
    await page.locator('#cast [data-avatar="moth"] img').evaluate((img) => img.decode());
    await page.screenshot({ path: new URL(`pip-resumed-${width}.png`, output).pathname });
    await continueFromPip(page);
    await page.locator('.title-intro[data-phase="ack"]').waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".title-intro").waitFor({ state: "detached" });
    const journey = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    assert.equal(journey.actors.vale.place, "attic");
    assert.equal(journey.knowledge.known.vale["quest:moth:lamp"].teller, "moth");
    assert.equal(journey.actors.vale.want ?? null, null);
    await page.reload();
    await page.locator('#hand [data-card="vale"]').waitFor();
    assert.equal(await talk.count(), 0);
    assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).run.seed, key), journey.run.seed);
    console.log(`Pip quest and Vale intro passed at ${width}`);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), SAVE_BASE), save);
    assert.equal(await page.evaluate((key) => localStorage.getItem(`${key}.night`), SAVE_BASE), save);
    assert.equal(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), PLAYING_KEY)).world, "existing-world");
    assert.deepEqual(errors, []);
    await page.close();
  }
  const other = await browser.newPage();
  await pinSeed(other, SEED);
  await other.goto(`${base}/pip`);
  await other.locator('.title-intro[data-phase="card"] .card').click();
  await other.locator(".title-intro").waitFor({ state: "detached" });
  await revealPersonCard(other, "moth");
  await continueFromPip(other);
  await other.locator(".page-fade").waitFor({ timeout: 8000 });
  await other.evaluate(({ key, save }) => {
    localStorage.setItem(key, save);
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: save }));
  }, { key, save });
  await other.locator(".page-fade").waitFor({ state: "detached" });
  assert.equal(await other.evaluate((key) => localStorage.getItem(key), key), save);
  assert.equal(await other.locator(".title-intro").count(), 0);
  await other.close();
  await walkToGivenLamp(browser, base);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Blocked", "SecurityError"); } }));
  await page.goto(`${base}/pip`);
  await page.locator('.title-intro[data-phase="card"] .card').click();
  await page.locator(".title-intro").waitFor({ state: "detached" });
  await revealPersonCard(page, "moth");
  await continueFromPip(page);
  await page.locator(".page-fade").waitFor({ timeout: 8000 });
  console.log("Pip arrival: routes, black stage, Talk, Vale intro, reload, quest, save isolation and blocked storage passed.");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
