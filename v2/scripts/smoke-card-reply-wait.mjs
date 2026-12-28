import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import {
  createWorld,
  encodeSave,
  legalActions,
  play,
  addLog,
  nameOf,
} from "../card-game/world.mjs";
import { availableCards } from "../card-game/cards.mjs";
import {
  choosePersonCard,
  clearSelection,
  readyActionButton,
  selectCard,
} from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await launchCardBrowser();
const app = await readFile(
  new URL("../card-game/app.mjs", import.meta.url),
  "utf8",
);
const scenePlace = () => "pond";
function fixture(actor) {
  const place = scenePlace(actor);
  const world = createWorld();
  world.playerActorId = actor;
  world.sharedVersion = 1;
  world.controlledActors = [actor];
  world.presentActors = [actor];
  for (const id of [actor, "moth", "keeper"]) world.actors[id].place = place;
  world.items.lamp.holder = "moth";
  addLog(world, nameOf(actor), "An earlier line.", {
    generated: true,
    kind: "dialogue",
    actorId: actor,
    locationId: place,
  });
  const settled = play(
    world,
    legalActions(world).find((action) => action.kind === "wait"),
  ).state;
  settled.actors.moth.want = {
    kind: "item",
    target: "oil",
    since: settled.turn,
    refusals: 0,
  };
  settled.items.oil.holder = "station";
  return settled;
}
async function seed(page, key, world) {
  await page.addInitScript(
    ({ key, save, seen }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, save);
      localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: false }),
      );
    },
    {
      key,
      save: encodeSave(world),
      seen: availableCards(world),
    },
  );
}
async function waitingFor(page) {
  await page.waitForFunction(
    () =>
      document.querySelector("#speaker").textContent === "" &&
      document.querySelector("#story-status").hidden &&
      document.querySelector("#speech-hint").textContent === "" &&
      document.querySelector("#speech-row").getAttribute("aria-busy") !==
        "true",
  );
  assert.equal(await page.locator("#dialogue-text").innerText(), "");
  assert.equal(await page.locator("#speech-row").isVisible(), false);
  const previous = await page.locator("#beat-behind").boundingBox();
  assert(previous?.height >= 44, "history stays tappable until the first reply");
  await page.locator("#reply-status[data-pending]").waitFor({ state: "attached" });
  assert.equal(await page.locator("#reply-status").isVisible(), false);
  assert.doesNotMatch(await page.locator("#speech-row").innerText(), /Thinking|Stop waiting/);
}
async function reviewsEarlierLine(page, id) {
  for (
    let step = 0;
    step < 10 &&
    (await page.locator("#dialogue-text").innerText()) !== "An earlier line.";
    step++
  ) {
    const previous = page.locator("#beat-behind");
    const position = { x: 80, y: 6 };
    if (page.viewportSize().width < 500) await previous.tap({ position });
    else await previous.click({ position });
    if (await page.locator('#dialogue-advance[data-revealing="true"]').count())
      await page.locator("#dialogue-advance").click();
  }
  assert.equal(await page.locator("#speaker").innerText(), nameOf(id));
  assert.equal(
    await page.locator("#dialogue-text").innerText(),
    "An earlier line.",
  );
  assert.equal(await page.locator("#reply-status").isVisible(), false);
  await page.getByRole("button", { name: /^Return to live dialogue/ }).click();
  await waitingFor(page);
}
const reports = [];
const output = new URL("../../output/card-reply-wait/", import.meta.url);
await mkdir(output, { recursive: true });
async function keepsReply(page, text, tap = true) {
  await page.waitForFunction(
    (text) =>
      document.querySelector("#dialogue-text").textContent === text &&
      document.querySelector("#dialogue-advance").dataset.revealing === "false",
    text,
  );
  assert.equal(await page.locator("#speech-hint").textContent(), "");
  await page.locator("#reply-status[data-pending]").waitFor({ state: "attached" });
  assert.doesNotMatch(await page.locator("#dialogue-text").innerText(), /Thinking/);
  assert.equal(await page.locator("#reply-status").isVisible(), false);
  const before = await page.locator("#speech-row").innerText();
  assert.equal(await page.locator("#dialogue-text").innerText(), text);
  assert.equal(await page.locator("#story-status").isVisible(), false);
  if (tap) {
    await page.locator("#dialogue-advance").click();
    await page.locator("#speech-row").click();
    await page.locator("#dialogue-advance").click();
  }
  assert.equal(await page.locator("#speech-row").innerText(), before);
}
function storyStream() {
  const fetch = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    if (!String(url).endsWith("/card-game/text")) return fetch(url, options);
    let controller;
    const body = new ReadableStream({ start: (value) => (controller = value) });
    const encoder = new TextEncoder();
    const send = (event) =>
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
    globalThis.story = {
      input: JSON.parse(options.body),
      line: (id, text) =>
        send({ type: "delta", text: `${JSON.stringify({ id, text })}\n` }),
      complete: (value) => send({ type: "complete", ...value }),
    };
    return Promise.resolve(
      new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
    );
  };
}
async function desktopApp(page) {
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "<head>",
        '<head><meta name="cosy-local-app" content="1">',
      );
      await route.fulfill({ response, body });
    },
  );
  await page.route("**/card-game/local", (route) =>
    route.fulfill({
      json: {
        schema: 1,
        dialogueModel: "reply-wait-fixture",
        voiceModel: "off",
        voiceTimeoutMs: 1000,
      },
    }),
  );
}
const words = (id) => `Accepted words for ${id}.`;
async function shows(page, id) {
  await page.waitForFunction(
    ({ id, text }) =>
      document.querySelector("#speaker-portrait").dataset.entity === id &&
      document.querySelector("#dialogue-text").textContent.includes(text),
    { id, text: words(id) },
  );
  assert.equal(await page.locator("#speaker").innerText(), nameOf(id));
}
async function localCheck(width, actor, kind, mode) {
  console.log(`Reply wait: ${actor} ${kind} ${mode} at ${width}px`);
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 900 },
    hasTouch: width < 500,
    reducedMotion: width < 500 ? "reduce" : "no-preference",
  });
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  const world = fixture(actor),
    table = `reply-${actor}-${mode}-${width}`;
  const key = `cosyworld.reflected-shore.v1.${table}`;
  await seed(page, key, world);
  await page.addInitScript(storyStream);
  if (mode === "streamed") await desktopApp(page);
  await page.goto(`${origin}/?table=${table}`);
  if (kind === "talk") await choosePersonCard(page, "moth");
  else await selectCard(page, "moth");
  if (kind === "ask") await selectCard(page, "lamp");
  await readyActionButton(page, kind).first().click();
  await page.waitForFunction(() => globalThis.story);
  const speakers = await page.evaluate(() => globalThis.story.input.speakers);
  assert.deepEqual(speakers.slice(0, 2), [actor, "moth"]);
  const finish = (from) =>
    page.evaluate(
      ({ speakers, from }) => {
        const entries = globalThis.story.input.entities.map(({ id }) => ({
          id,
          text: `Accepted words for ${id}.`,
        }));
        for (const id of speakers.slice(from))
          globalThis.story.line(id, `Accepted words for ${id}.`);
        globalThis.story.complete({
          revision: globalThis.story.input.revision,
          model: "reply-wait-fixture",
          entries,
        });
      },
      { speakers, from },
    );
  await waitingFor(page);
  await page.locator(".beat-ghost").first().waitFor({ state: "detached" });
  await page.screenshot({ path: new URL(`waiting-${actor}-${width}.png`, output).pathname });
  await reviewsEarlierLine(page, actor);
  if (mode === "streamed") {
    await page.evaluate(
      ([id, text]) => globalThis.story.line(id, text),
      [actor, words(actor)],
    );
    await shows(page, actor);
    if (width === 1440) {
      assert.equal(
        await page.locator("#speech-hint").innerText(),
        "Finish",
      );
      await page.locator("#dialogue-advance").click();
    }
    await keepsReply(page, words(actor), width === 1440);
    await page.screenshot({
      path: new URL(`local-${actor}-${width}.png`, output).pathname,
    });
    await page.locator("#beat-behind").click({ position: { x: 80, y: 6 } });
    assert.equal(
      await page.locator("#speech-hint").innerText(),
      "Continue",
    );
    await page
      .getByRole("button", { name: /^Return to live dialogue/ })
      .click();
    await keepsReply(page, words(actor), false);
    await finish(1);
  } else {
    await finish(speakers.length);
    await shows(page, actor);
  }
  await page.waitForFunction(
    () =>
      document.querySelector("#speech-hint").textContent === "Continue",
  );
  assert.equal(await page.locator("#reply-status").isVisible(), false);
  assert.equal(await page.locator("#dialogue-text").innerText(), words(actor));
  await page.waitForTimeout(200);
  assert.equal(await page.locator("#dialogue-text").innerText(), words(actor));
  const caption = await page.locator("#dialogue-text").boundingBox();
  const cue = await page.locator("#speech-hint").boundingBox();
  const panel = await page.locator("#speech-row").boundingBox();
  assert(panel.height >= 44 && panel.width >= 120, "the entire speech row is a touch target");
  assert(cue && cue.height >= 24 && await page.locator("#speech-hint[data-advance]").evaluate(el =>
    parseFloat(getComputedStyle(el, "::after").height) > 0 && getComputedStyle(el).fontSize === "0px"),
  "Continue shows a chevron");
  assert(Math.abs(cue.x + cue.width / 2 - panel.x - panel.width / 2) <= 2, "Continue is centered");
  assert(cue.y >= caption.y + caption.height && cue.y + cue.height <= panel.y + panel.height);
  const target = mode === "hosted" ? cue : caption;
  const x = target.x + target.width / 2, y = target.y + target.height / 2;
  if (width < 500) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await shows(page, "moth");
  assert.deepEqual(errors, []);
  reports.push({ width, actor, kind, [mode]: "passed" });
  await page.close();
}
async function takeHolds(width, reducedMotion) {
  console.log(`Reply wait: take holds at ${width}px ${reducedMotion}`);
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 900 },
    reducedMotion,
    hasTouch: width === 390,
  });
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  const world = createWorld(),
    table = `reply-take-${width}-${reducedMotion}`;
  await seed(page, `cosyworld.reflected-shore.v1.${table}`, world);
  await page.addInitScript(storyStream);
  await page.goto(`${origin}/?table=${table}`);
  await selectCard(page, "lamp");
  await readyActionButton(page, "take").first().click();
  const held = await page.waitForFunction(
    () => {
      const card = document.querySelector('#hand .card[data-card="lamp"]'),
        frame = card?.closest(".card-frame"),
        hand = document.querySelector("#hand");
      if (frame?.dataset.holder !== "vale") return false;
      // Where the row lays it out, before any slide into place.
      const left = frame.offsetLeft - hand.offsetLeft - hand.scrollLeft;
      return {
        hidden: frame.hidden,
        covered: card.dataset.covered === "true",
        unrevealed: card.dataset.unrevealed === "true",
        inView: left >= -1 && left + frame.offsetWidth <= hand.clientWidth + 1,
        replied: document
          .querySelector("#dialogue-text")
          .textContent.includes("Accepted words"),
      };
    },
    null,
    { timeout: 1000, polling: "raf" },
  );
  assert.deepEqual(await held.jsonValue(), {
    hidden: false,
    covered: false,
    unrevealed: false,
    inView: true,
    replied: false,
  });
  assert.deepEqual(errors, []);
  reports.push({ width, reducedMotion, take: "passed" });
  await page.close();
}
try {
  await localCheck(320, "vale", "talk", "streamed");
  for (const width of [1440, 390])
    for (const motion of ["reduce", "no-preference"])
      await takeHolds(width, motion);
  for (const width of [1440, 390]) {
    for (const [actor, kind] of [
      ["vale", "talk"],
      ["rue", "talk"],
    ]) {
      for (const mode of ["hosted", "streamed"])
        await localCheck(width, actor, kind, mode);
      const world = fixture(actor);
      const shared = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      const sharedErrors = [];
      shared.on("pageerror", (e) => sharedErrors.push(e.message));
      const committed = play(
        world,
        legalActions(world).find((a) => a.kind === kind && a.target === "moth"),
      ).state;
      let snapshot = {
        actor,
        world: committed,
        now: Date.now(),
        actions: [],
        queue: [{ id: "reply", actor, status: "working" }],
        history: [],
        claimed: [true, true, true, true, true, true, true, true],
        present: [true, true, true, true, true, true, true, true],
      };
      await seed(
        shared,
        `cosyworld.reflected-shore.v1.shared.reply-wait.${actor}`,
        committed,
      );
      await shared.route("**/app.mjs", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: app + "\nglobalThis.syncReply = () => sharedSession.sync();\n",
        }),
      );
      await shared.route("**/auth/account", (route) =>
        route.fulfill({
          json: {
            authenticated: true,
            user_id: "smoke-user",
            account_revision: 0,
          },
        }),
      );
      await shared.route("**/card-game/shared/worlds/reply-wait**", (route) =>
        route.fulfill({ json: snapshot }),
      );
      addLog(snapshot.world, nameOf(actor), words(actor), {
        generated: true,
        kind: "dialogue",
        actorId: actor,
        locationId: scenePlace(actor),
      });
      const first = snapshot.world.log.at(-1);
      snapshot.history = [
        {
          play: "reply",
          room: scenePlace(actor),
          starts_at: snapshot.now - 1,
          until_at: snapshot.now + 60000,
          lines: [first],
        },
      ];
      // Open the shared reader on its first published line; the room is
      // still generating the partner's reply.
      await shared.goto(`${origin}/?world=reply-wait`);
      await shows(shared, actor);
      await keepsReply(shared, words(actor), width === 1440);
      await shared.screenshot({
        path: new URL(`shared-${actor}-${width}.png`, output).pathname,
      });
      await shared.locator("#beat-behind").click({ position: { x: 80, y: 6 } });
      await shared
        .getByRole("button", { name: /^Return to live dialogue/ })
        .click();
      await keepsReply(shared, words(actor), false);
      await selectCard(shared, actor);
      await shared.locator("#action-beat").waitFor();
      await clearSelection(shared);
      snapshot = structuredClone(snapshot);
      snapshot.queue = [];
      snapshot.now++;
      if (width === 390) {
        snapshot.history[0].silent = ["moth"];
        snapshot.history[0].after = first.seq;
      } else {
        for (const [id, text] of [
          [scenePlace(actor), "The pond holds the echo."],
          ["lamp", "The lamp rests in Pip's hand."],
        ]) {
          addLog(snapshot.world, nameOf(id), text, {
            generated: true,
            kind: "narration",
            entityId: id,
            locationId: scenePlace(actor),
          });
          snapshot.history[0].lines.push(snapshot.world.log.at(-1));
        }
        addLog(snapshot.world, nameOf("moth"), words("moth"), {
          generated: true,
          kind: "dialogue",
          actorId: "moth",
          locationId: scenePlace(actor),
        });
        snapshot.history[0].lines.push(snapshot.world.log.at(-1));
      }
      await shared.evaluate(() => { void globalThis.syncReply(); });
      await shared.waitForFunction(
        () =>
          document.querySelector("#speech-hint").textContent ===
          "Continue",
      );
      assert.equal(
        await shared.locator("#dialogue-text").innerText(),
        words(actor),
      );
      await shared.locator("#dialogue-advance").click();
      if (width === 1440)
        for (const text of [
          "The pond holds the echo.",
          "The lamp rests in Pip's hand.",
        ]) {
          await shared.waitForFunction(
            (text) =>
              document.querySelector("#dialogue-text").textContent === text,
            text,
          );
          assert.equal(await shared.locator("#action-beat").isVisible(), false);
          await shared.locator("#speech-row").click();
        }
      await shared.waitForFunction(
        (text) => document.querySelector("#dialogue-text").textContent === text,
        width === 390 ? "…" : words("moth"),
      );
      assert.equal(await shared.locator("#story-status").isVisible(), false);
      assert.equal(await shared.locator("#action-beat").isVisible(), false);
      await shared.locator("#speech-row").click();
      await selectCard(shared, actor);
      await readyActionButton(shared, "wait").waitFor();
      assert.deepEqual(sharedErrors, []);
      reports.push({ width, actor, kind, shared: "passed" });
      await shared.close();
    }
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(JSON.stringify({ replyWait: reports }));
