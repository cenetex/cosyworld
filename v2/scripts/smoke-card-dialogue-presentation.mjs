import assert from "node:assert/strict";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import * as W from "../card-game/world.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { newWant } from "../card-game/want.mjs";
import {
  clearSelection,
  readyActionButton,
  revealPersonCard,
  selectCard,
  smokeWidths,
  tapCard,
} from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await launchCardBrowser();
const LONG = (who) =>
  `${who} speaks slowly here. ` + "The water keeps its counsel. ".repeat(9);
const state = (page) =>
  page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      panel: !q("#action-beat").hidden,
      buttons: q("#card-actions").children.length,
      strip: q(".beat-stack").dataset.action === "true",
      front: q("#speech-row").hidden ? null : q("#speech-row").dataset.beat,
      typing: q("#dialogue-advance").dataset.revealing === "true",
      cooling: q("#hand").dataset.cooling === "true",
      thinking: !q("#story-status").hidden,
      caption: q("#beat-captions").lastElementChild?.textContent || "",
      note: q(".action-beat-note").hidden
        ? ""
        : q(".action-beat-note").textContent,
      selected: [
        ...document.querySelectorAll('#hand .card[aria-pressed="true"]'),
      ].map((c) => c.dataset.card),
    };
  });
// Unavailable replies use the dialogue status without a retry control.
async function noFailureUi(page) {
  assert.equal(await page.locator("#story-retry, #story-error").count(), 0);
  assert.equal(await page.locator("[data-retry-words]").count(), 0);
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /didn.t arrive|\bRetry\b/u,
  );
}
async function until(page, test, label, tries = 160) {
  let last;
  for (let i = 0; i < tries; i++) {
    if (test((last = await state(page)))) return last;
    await page.waitForTimeout(50);
  }
  throw new Error(`${label}: ${JSON.stringify(last)}`);
}
async function open(width, path, route) {
  const touch = width < 500;
  const page = await browser.newPage({
    viewport: { width, height: touch ? 844 : 900 },
    isMobile: touch,
    hasTouch: touch,
  });
  page.setDefaultTimeout(12000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await route(page);
  await page.goto(`${origin}/${path}`);
  await page.waitForFunction(
    () => document.querySelector("#hand").dataset.cooling === "false",
  );
  const tap = (locator) => (touch ? locator.tap() : locator.click());
  const choose = (id) => selectCard(page, id, { touch, exposedTop: touch });
  const shot = (name) =>
    page.screenshot({
      path: `${process.env.SHOTS || "output"}/${name}-${width}.png`,
    });
  const waits = (label) =>
    until(
      page,
      (s) => s.panel || (s.typing && s.front === "speech"),
      label,
    );
  const readAll = async (choice = true) => {
    const done = (s) => (choice ? s.panel : !s.cooling);
    for (let i = 0; i < 40 && !done(await state(page)); i++) {
      await tap(page.locator("#speaker-portrait")).catch(() => {});
      await page.waitForTimeout(250);
    }
    return until(page, done, "the line is read and the choice can continue");
  };
  const clickOff = async () => {
    await page.waitForFunction(() => {
      const spots = [...document.querySelectorAll("#cast .portrait")].map((el) => {
        const box = el.getBoundingClientRect();
        return [el.dataset.avatar, box.left, box.top];
      });
      const before = window.castSpots;
      window.castSpots = spots;
      return before?.length === spots.length && spots.every(([id, x, y], i) =>
        before[i][0] === id && Math.hypot(before[i][1] - x, before[i][2] - y) < 4);
    }, null, { polling: 250 });
    for (const part of [0.3, 0.4, 0.5, 0.6, 0.9]) {
      const x = Math.round(width * part);
      await page.mouse.move(x, 140);
      const taken = await page.evaluate(() => new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() =>
          done(document.querySelector("#stage").style.cursor === "pointer")))));
      if (!taken) return page.mouse.click(x, 140);
    }
    throw new Error("no empty spot in the scene");
  };
  return { page, tap, shot, choose, waits, readAll, clickOff };
}

async function local(width, questAfterWait = false) {
  const world = W.createWorld();
  world.actors.vale.place =
    world.actors.moth.place =
    world.actors.keeper.place =
      "pond";
  world.items.oil.holder = "moth";
  world.items.lamp.holder = "vale";
  world.actors.moth.want = {
    kind: "item",
    target: "lamp",
    since: 0,
    refusals: 0,
  };
  world.actors.keeper.want = {
    kind: "item",
    target: "oil",
    since: 0,
    refusals: 0,
  };
  if (questAfterWait) {
    world.actors.moth.want = world.actors.keeper.want = null;
    world.actors.vale.want = newWant("item", "oil", world.turn);
  }
  const key = "cosyworld.reflected-shore.v1.present";
  let mode = "reply";
  const held = [];
  const t = await open(width, "?table=present", (page) =>
    Promise.all([
      page.addInitScript(
        ([key, save, seen]) => {
          localStorage.setItem(key, save);
          localStorage.setItem(`${key}.seen`, seen);
          localStorage.setItem("cosyworld.dialogue.sound", "off");
        },
        [key, W.encodeSave(world), JSON.stringify(availableCards(world))],
      ),
      page.route("**/card-game/text", (route) => {
        const { revision, entities } = route.request().postDataJSON();
        const entries = entities.map(({ id }) => ({ id, text: LONG(id) }));
        const reply = () =>
          mode === "fail"
            ? route.fulfill({ status: 503, body: "busy" })
            : route.fulfill({ json: { revision, model: "smoke", entries } });
        if (mode === "hold") held.push(reply);
        else reply();
      }),
    ]),
  );
  if (questAfterWait) {
    await t.choose("vale");
    await readyActionButton(t.page, "wait").click();
    await t.waits(`local ${width} Wait reply`);
    const quest = t.page.locator('#hand [data-quest-id="quest:0"].want-card');
    if (!await quest.isVisible()) await t.choose("vale");
    await tapCard(quest);
    await t.page
      .locator(".action-beat-heading:not([hidden])")
      .waitFor({ state: "visible" });
    assert.equal(await t.page.locator("#card-actions button").count(), 0);
    assert.deepEqual(t.page.errors, []);
    await t.page.close();
    return;
  }
  await revealPersonCard(t.page, "moth");
  await t.page.keyboard.press("Escape");
  await t.choose("pond");
  const chosen = await until(
    t.page,
    (s) => s.panel,
    `local ${width} choose while typing`,
  );
  await t.shot("local-choose-while-typing");
  assert.deepEqual(chosen.selected, ["pond"]);
  await t.clickOff();
  const off = await until(t.page, (s) => !s.panel && !s.strip, "click off");
  assert.deepEqual([off.selected, off.front], [[], "speech"]);
  await t.shot("local-clicked-off");
  if ((await state(t.page)).typing)
    await t.tap(t.page.locator("#speaker-portrait"));
  // Holding lights the lamp; stowing puts it out without a turn or beat.
  const speaker = await t.page.locator("#speaker").innerText();
  const saved = () =>
    t.page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const beforeHold = await saved();
  await t.choose("lamp");
  const holding = await saved();
  assert.equal(holding.actors.vale.heldItem, "lamp");
  assert.equal(holding.items.lamp.lit, true);
  assert.equal(holding.turn, beforeHold.turn);
  assert.deepEqual(holding.log, beforeHold.log, "holding makes no action beat");
  await t.shot("local-held-lamp");
  await clearSelection(t.page);
  const stowed = await saved();
  assert.equal(stowed.actors.vale.heldItem, null);
  assert.equal(stowed.items.lamp.lit, false);
  assert.equal(stowed.turn, beforeHold.turn);
  assert.deepEqual(stowed.log, beforeHold.log, "stowing makes no action beat");
  assert.equal((await state(t.page)).front, "speech");
  assert.equal(await t.page.locator("#speaker").innerText(), speaker);
  assert.equal(await t.page.locator("#live-line").isHidden(), true);
  await t.shot("local-stowed-lamp");
  // D3: a choice made after a play shows its action, with no Thinking card.
  mode = "hold";
  await revealPersonCard(t.page, "keeper");
  await t.page.keyboard.press("Escape");
  await t.choose("pond");
  await t.page.waitForTimeout(300);
  await until(
    t.page,
    (s) => s.panel && !s.thinking,
    "a fresh choice shows its panel",
  );
  await t.shot("local-thinking-after-play");
  mode = "reply";
  await until(t.page, () => held.length, "a reply was requested");
  await held.shift()();
  await t.waits(`local ${width} reply after a play`);
  await t.clickOff();
  await until(t.page, (s) => s.front === "speech", "the reply shows after the choice");
  // A new line never pulls a player who stepped back forward (#2017).
  await t.tap(t.page.locator("#speaker-portrait"));
  await t.page.waitForFunction(
    () => document.querySelector("#dialogue-text").textContent,
  );
  const unread = await t.page.locator("#dialogue-text").textContent();
  await t.page.locator("#beat-behind").click({ position: { x: 80, y: 6 } });
  const back = await t.page.locator("#dialogue-text").textContent();
  // Unread dialogue stays ahead; only returning Live can advance it.
  await t.page.waitForFunction(
    () => /·\s*[1-9]/.test(document.querySelector("#live-line").textContent),
    null,
    { timeout: 15000 },
  );
  assert.equal(await t.page.locator("#dialogue-text").textContent(), back);
  await t.page.locator("#live-line").click();
  await t.page.waitForFunction(
    (unread) => {
      const text = document.querySelector("#dialogue-text").textContent;
      return text && (text.startsWith(unread) || unread.startsWith(text));
    },
    unread,
    { timeout: 20000 },
  );
  // D5: a play chosen while the last line rests leaves at once, with no Thinking.
  await t.readAll(false);
  await t.choose("pond");
  await until(t.page, (s) => s.panel, "the choice shows");
  mode = "hold";
  await readyActionButton(t.page).click();
  await until(
    t.page,
    (s) => !s.thinking && !s.panel,
    "the play leaves at once",
    16,
  );
  // A failed reply shows a status on the speaker's beat before the next choice.
  mode = "fail";
  await until(t.page, () => held.length, "the pending play requested words");
  await held.shift()();
  await until(
    t.page,
    (s) => s.front === "silent" && !s.thinking && !s.typing,
    "silent reply after a failure",
  );
  assert.equal(await t.page.locator("#dialogue-text").innerText(), "…");
  await noFailureUi(t.page);
  await clearSelection(t.page);
  await t.choose("pond");
  const failed = await until(t.page, (s) => s.panel, "a choice after failure");
  assert.equal(failed.note, "");
  await noFailureUi(t.page);
  assert.deepEqual(t.page.errors, []);
  await t.page.close();
}

async function shared(width) {
  let world = dispatchShared({
    op: "create",
    save: W.encodeSave(W.createWorld()),
  }).world;
  world.items.lamp.holder = "vale";
  let queue = [],
    history = [],
    notice = null;
  const seat = { actor: "vale", claimed: ["vale"], present: ["vale"] };
  const view = () => ({
    ...dispatchShared({ op: "view", world, ...seat }),
    id: "present",
    version: "full-card-world/9",
    claimed: [1, 0, 0, 0, 0, 0, 0, 0],
    present: [1, 0, 0, 0, 0, 0, 0, 0],
    now: Date.now(),
    queue: queue.map(({ action, ...entry }) => entry),
    history,
    notice,
  });
  // Commit the queued play with a long line; `as` names another play, so
  // the player's own reads as refused.
  const commit = (as) => {
    const [entry] = queue;
    world = dispatchShared({
      op: "play",
      world,
      ...seat,
      action: entry.action,
    }).world;
    const place = world.actors.vale.place;
    const speech = { generated: true, kind: "dialogue", actorId: "vale" };
    W.addLog(world, "Vale", LONG("Vale"), { ...speech, locationId: place });
    const at = Date.now();
    const lines = [world.log.at(-1)];
    history = [{ play: as || entry.id, room: place, actor: "vale", lines }];
    Object.assign(history[0], { turn: world.turn, starts_at: at });
    history[0].until_at = at + 30000;
    queue = [];
    if (as) notice = "That play has changed. Check the cards.";
  };
  const t = await open(width, "?world=present", (page) =>
    Promise.all([
      page.addInitScript(
        (seen) => {
          localStorage.setItem(
            "cosyworld.reflected-shore.v1.shared.present.vale.seen",
            JSON.stringify(seen),
          );
          localStorage.setItem("cosyworld.dialogue.sound", "off");
        },
        [
          ...availableCards(world),
          ...availableCards(
            dispatchShared({
              op: "play",
              world,
              ...seat,
              action: W.legalActions(world, "vale").find(
                (a) => a.kind === "wait",
              ),
            }).world,
          ),
        ],
      ),
      page.route("**/auth/account", (r) =>
        r.fulfill({
          json: {
            authenticated: true,
            user_id: "smoke-user",
            account_revision: 0,
          },
        }),
      ),
      page.route(/shared\/worlds\/present(?:\/command)?$/, (route) => {
        const body = route.request().postDataJSON();
        if (body?.op === "play")
          queue = [{ id: body.key, actor: "vale", status: "waiting", ...body }];
        route.fulfill({ json: view() });
      }),
    ]),
  );
  const playWait = async () => {
    await t.choose("vale");
    await readyActionButton(t.page).click();
    await until(t.page, () => queue.length, "the shared play was queued");
  };
  // A reply under a choice hides the panel until it is read.
  await playWait();
  await t.choose("lamp");
  await until(
    t.page,
    (s) => !s.thinking && s.panel,
    "a choice shows while the shared play waits",
  );
  commit();
  await t.waits(`shared ${width} reply under a choice`);
  await t.shot("shared-reply-under-choice");
  const back = await t.readAll();
  assert(back.selected.includes("lamp") && back.buttons > 0);
  await t.clickOff();
  await until(t.page, (s) => !s.panel && !s.selected.length, "click off");
  // A refusal after its cards were let go says nothing.
  await t.readAll(false);
  await playWait();
  await t.clickOff();
  commit("another-play");
  await t.waits(`shared ${width} refusal while typing`);
  await t.tap(t.page.locator("#speaker-portrait"));
  await until(
    t.page,
    (s) => !s.panel && !s.typing && !s.thinking,
    "refusal after line",
  );
  await t.shot("shared-refusal-after-line");
  assert.deepEqual(t.page.errors, []);
  await t.page.close();
}

// A reload shows a line already begun in full (D8) and never asks again for
// words it interrupted (#2951). A reply over 400 characters is unavailable.
async function reloads(width) {
  const world = W.createWorld();
  world.actors.vale.place =
    world.actors.moth.place =
    world.actors.keeper.place =
      "pond";
  world.items.lamp.holder = "vale";
  world.items.oil.holder = "vale";
  world.actors.moth.want = {
    kind: "item",
    target: "lamp",
    since: 0,
    refusals: 0,
  };
  world.actors.keeper.want = {
    kind: "item",
    target: "oil",
    since: 0,
    refusals: 0,
  };
  const key = "cosyworld.reflected-shore.v1.reload";
  let length = 280,
    asked = 0;
  const held = [];
  const t = await open(width, "?table=reload", (page) =>
    Promise.all([
      page.addInitScript(
        ([key, save, seen]) => {
          if (sessionStorage.getItem("seeded")) return;
          sessionStorage.setItem("seeded", "1");
          localStorage.setItem(key, save);
          localStorage.setItem(`${key}.seen`, seen);
          localStorage.setItem("cosyworld.dialogue.sound", "off");
        },
        [key, W.encodeSave(world), JSON.stringify(availableCards(world))],
      ),
      page.route("**/card-game/text", (route) => {
        asked++;
        const { revision, entities } = route.request().postDataJSON();
        const text = "Slowly. ".repeat(length / 8);
        const entries = entities.map(({ id }) => ({ id, text }));
        held.push(() =>
          route.fulfill({ json: { revision, model: "smoke", entries } }),
        );
      }),
    ]),
  );
  const play = async (target, kind = "talk") => {
    if (kind === "talk") await revealPersonCard(t.page, target);
    else {
      await t.choose(target);
      await readyActionButton(t.page, kind).click();
    }
    await until(t.page, () => held.length, "a reply was requested");
  };
  await play("moth");
  const before = asked;
  await t.page.reload();
  await until(
    t.page,
    (s) => !s.thinking && !s.cooling,
    "the caption alone after reload",
  );
  assert.equal(asked, before, "a reload does not ask again");
  await noFailureUi(t.page);
  await t.shot("reload-caption");
  held.length = 0;
  await play("keeper");
  await held.shift()();
  await t.waits(`reload ${width} typing`);
  await t.page.reload();
  await until(t.page, (s) => s.front === "speech", "line");
  await until(
    t.page,
    (s) => s.front === "speech" && !s.typing,
    "a line begun before reload shows whole",
    30,
  );
  await t.shot("reload-whole-line");
  length = 504;
  // Reload cleared the choice, so finish reading without expecting a panel.
  await t.readAll(false);
  await t.page.keyboard.press("Escape");
  held.length = 0;
  await play("vale", "wait");
  await held.shift()();
  await until(
    t.page,
    (s) => s.front === "silent",
    "silent reply over the character limit",
  );
  await noFailureUi(t.page);
  assert.deepEqual(t.page.errors, []);
  await t.page.close();
}

try {
  for (const width of smokeWidths([1440, 390])) {
    await reloads(width);
    await local(width, true);
    await local(width);
    await shared(width);
    console.log(`Dialogue presentation passed at ${width}px.`);
  }
} finally {
  await browser.close();
  server.close();
}
