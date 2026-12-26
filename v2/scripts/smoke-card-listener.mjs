import assert from "node:assert/strict";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { TAP_GUARD_MS } from "../card-game/card-travel.mjs";
import { profiles } from "../card-game/memory.mjs";
import { createServer } from "../card-game/serve.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import {
  actionLabel,
  choosePersonCard,
  readyActionButton,
  fanQuests,
  selectCard,
  tapCard,
} from "./card-browser-helpers.mjs";

function calledWorld() {
  const world = createWorld({ seed: 5 });
  world.actors.vale.place = "pond";
  world.actors.vale.visited.push("pond");
  world.actors.vale.arcana = { proved: [], did: [], calls: 3, dreamt: true };
  return world;
}
const words = {
  vale: "What have you heard?",
  listener: "Water holds a reflection only while you stand still.",
};
const read = (page, text) =>
  page.waitForFunction(
    (text) =>
      document.querySelector("#dialogue-text").textContent.includes(text),
    text,
  );
const questFold = (page) => page.locator("#hand .quest-fold:not([data-owner])");
const tarotCard = (page, face) =>
  page.locator(`#hand .want-card[data-face="${face}"]`);
const listenerCard = (page) => tarotCard(page, "offered");

async function waitingForReading(page) {
  assert.equal(await page.locator('#hand .want-card[data-quest-id="quest:0"]').count(), 1,
    "the level quest stays available during the reading");
  assert.equal(await tarotCard(page, "down").count(), 0);
  assert.equal(await tarotCard(page, "reward").count(), 0);
  assert.equal(await listenerCard(page).count(), 0);
  assert.equal(await page.locator('#cast [data-avatar="listener"] img[data-source*="listener-offering"]').count(), 0);
}

async function turnAndCollect(page, touch = false) {
  const size = (card) => card.evaluate((el) => [el.offsetWidth, el.offsetHeight]);
  const shot = (face) => page.screenshot({
    path: `output/card-listener/${face}-${page.viewportSize().width}.png`,
  });
  const offer = listenerCard(page);
  await offer.waitFor();
  assert.equal(await offer.locator("..").getAttribute("data-holder"), "listener");
  assert.equal(await offer.getAttribute("aria-label"), "Accept card from the Listener");
  assert.equal(await tarotCard(page, "down").count(), 0);
  const offeredBack = offer.locator(".art img");
  assert.match(await offeredBack.getAttribute("src"), /tarot-back-locked/u);
  await offeredBack.evaluate((img) => img.decode());
  await page.locator('#cast [data-avatar="listener"] img[data-source*="listener-offering"]').waitFor();
  await fanQuests(page, "listener", { touch });
  const talk = page.locator('#hand .want-card[data-quest-id="offer:listener:talk"]');
  assert.deepEqual(await size(offer), await size(talk), "the Listener offers a small quest card");
  if ((await offer.getAttribute("aria-pressed")) !== "true") await tapCard(offer, { touch });
  const accept = readyActionButton(page, "accept");
  await accept.waitFor();
  assert.equal(await offer.getAttribute("aria-pressed"), "true");
  assert.equal(await accept.textContent(), "Accept card");
  assert.equal(await tarotCard(page, "down").count(), 0);
  if (touch) await accept.tap();
  else await accept.press("Enter");
  await offer.waitFor({ state: "detached" });
  const held = tarotCard(page, "down");
  await held.waitFor({ state: "attached" });
  assert.equal(await held.getAttribute("aria-pressed"), "false", "the dealt card waits for a tap");
  await selectCard(page, "vale", { touch });
  if (await questFold(page).isVisible()) await tapCard(questFold(page), { touch });
  await fanQuests(page, "vale", { touch });
  const front = page.locator('#hand .want-card[data-quest-id="quest:0"]');
  assert.equal(await front.isVisible(), true, "the level card stays beside the dealt card");
  await held.waitFor();
  await shot("dealt");
  assert.deepEqual(await size(held), await size(front), "the dealt Major matches the level quest");
  await tapCard(front, { touch });
  assert.equal(await front.getAttribute("aria-pressed"), "true");
  const raisedSize = await size(front);
  if ((await held.getAttribute("aria-pressed")) !== "true") await tapCard(held, { touch });
  assert.equal(await held.locator("..").getAttribute("data-holder"), "vale");
  const preview = page.locator('#action-beat [data-kind="arcanum"] > img');
  await preview.waitFor();
  assert.equal(await held.getAttribute("aria-pressed"), "true");
  assert.deepEqual(await size(held), raisedSize, "the selected Major matches the selected level quest");
  const back = await held.locator(".card-back").getAttribute("src");
  assert.match(back, /tarot-back\.(?:avif|webp)/u);
  assert.equal(await preview.getAttribute("src"), back);
  await preview.evaluate((img) => img.decode());

  const button = readyActionButton(page, "accept");
  const press = async () => {
    await page.waitForTimeout(TAP_GUARD_MS);
    return touch ? button.tap() : button.click();
  };
  await button.waitFor();
  assert.equal(await actionLabel(button), "Reveal");
  await press();
  const reward = tarotCard(page, "reward");
  await reward.waitFor();
  const art = reward.locator(".art > img");
  assert.match(await art.getAttribute("src"), /arcanum-0/u);
  await art.evaluate((img) => img.decode());
  await button.waitFor();
  await page.locator("#hand [data-revealing]").first().waitFor({ state: "detached" });
  await shot("reward");
  assert.deepEqual(await size(reward), raisedSize, "the revealed Major stays quest-sized");
  assert.equal(await actionLabel(button), "Collect");
  await press();
  await reward.waitFor({ state: "detached" });
}

async function checkShared(browser, origin) {
  const id = "listener-shared";
  let { world } = dispatchShared({
    op: "create",
    save: encodeSave(calledWorld()),
  });
  let playId,
    history = [];
  const request = (op, extra) =>
    dispatchShared({
      world,
      op,
      actor: "vale",
      claimed: ["vale"],
      present: ["vale"],
      ...extra,
    });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(15000);
  await page.addInitScript(
    ({ id, seen }) => {
      localStorage.setItem(
        `cosyworld.reflected-shore.v1.shared.${id}.vale.seen`,
        JSON.stringify(seen),
      );
      localStorage.setItem("cosyworld.dialogue.sound", "off");
    },
    { id, seen: Object.keys(profiles) },
  );
  await page.route("**/auth/account", (route) =>
    route.fulfill({
      json: {
        authenticated: true,
        user_id: "listener-test",
        account_revision: 0,
      },
    }),
  );
  await page.route(
    new RegExp(`/card-game/shared/worlds/${id}(?:/command)?$`),
    (route) => {
      const command = route.request().postDataJSON();
      if (command?.op === "play") {
        const played = request("play", { action: command.action });
        assert(played.ok, played.error);
        world = played.world;
        playId = command.key;
      }
      return route.fulfill({
        json: {
          id,
          actor: "vale",
          world,
          now: Date.now(),
          actions: request("view").actions,
          claimed: [true],
          present: [true],
          history,
          queue:
            playId && !history.length
              ? [{ id: playId, actor: "vale", status: "working" }]
              : [],
        },
      });
    },
  );
  await page.goto(`${origin}/?world=${id}`);
  await choosePersonCard(page, "listener");
  const committed = page.waitForResponse(
    (reply) =>
      reply.url().endsWith("/command") &&
      reply.request().postDataJSON()?.op === "play",
  );
  await readyActionButton(page, "talk").click();
  const reply = await (await committed).json();
  assert.equal(reply.queue[0]?.status, "working");
  await waitingForReading(page);
  const speech = request("speech", {
    room: "pond",
    lines: Object.entries(words).map(([actorId, text]) => ({ actorId, text })),
  });
  world = speech.world;
  history = [
    {
      play: playId,
      actor: "vale",
      room: "pond",
      starts_at: Date.now(),
      lines: speech.lines,
    },
  ];
  await read(page, words.vale);
  await waitingForReading(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Continue to the next beat", exact: true }).click();
  await read(page, words.listener);
  await turnAndCollect(page);
  assert(world.actors.vale.upgrades.includes("arcanum-0"));
  await page.close();
}

async function checkPaidSpread(browser, origin) {
  const world = calledWorld();
  world.actors.vale.upgrades = ["arcanum-0"];
  world.actors.vale.arcana = { proved: [], did: [], level: 1, sale: true, dreamt: true };
  world.items.bell.holder = "vale";
  const key = "cosyworld.reflected-shore.v1.listener-sale";
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(15000);
  await page.addInitScript(({ key, save }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
    localStorage.setItem("cosyworld.dialogue.sound", "off");
  }, { key, save: encodeSave(world) });
  await page.route("**/card-game/text", (route) => route.fulfill({
    json: { revision: route.request().postDataJSON().revision, model: "listener-sale", entries: [] },
  }));
  await page.goto(`${origin}/?table=listener-sale`);
  const offer = listenerCard(page);
  await offer.waitFor();
  await fanQuests(page, "listener", { touch: true });
  await tapCard(offer, { touch: true });
  await page.locator("#action-beat").getByText("Give the Listener something to keep for good", { exact: true }).waitFor();
  assert.equal(await offer.getAttribute("data-ready"), "false");
  assert.equal(await readyActionButton(page, "accept").count(), 0);
  await selectCard(page, "bell", { touch: true, exposedTop: true });
  await selectCard(page, "listener", { touch: true, exposedTop: true });
  await readyActionButton(page, "give").tap();
  const ready = page.locator('#hand .want-card[aria-label="Accept spread from the Listener"]');
  await ready.waitFor();
  const sale = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  assert.ok(sale.actors.vale.arcana.paid);
  assert.equal(sale.actors.vale.arcana.spread?.length ?? 0, 0);
  assert.equal(await ready.locator("..").getAttribute("data-holder"), "listener");
  await fanQuests(page, "listener", { touch: true });
  if ((await ready.getAttribute("aria-pressed")) !== "true") await tapCard(ready, { touch: true });
  const accept = readyActionButton(page, "accept");
  await accept.waitFor();
  assert.equal(await accept.textContent(), "Accept spread");
  await accept.tap();
  await ready.waitFor({ state: "detached" });
  const accepted = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  assert.ok(accepted.actors.vale.arcana.spread.length > 0);
  assert.equal(accepted.turn, sale.turn);
  await page.close();
}

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await launchCardBrowser();
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    const world = calledWorld();
    const table = `listener-${width}`;
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
      hasTouch: width === 390,
    });
    page.setDefaultTimeout(15000);
    await page.addInitScript(
      ({ key, save }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem("cosyworld.dialogue.sound", "off");
      },
      { key: `cosyworld.reflected-shore.v1.${table}`, save: encodeSave(world) },
    );
    const response = Promise.withResolvers();
    let requests = 0;
    await page.route("**/card-game/text", async (route) => {
      if (++requests === 1 && width === 390) return;
      await response.promise;
      await route.fulfill({
        json: {
          revision: route.request().postDataJSON().revision,
          model: "listener-fixture",
          entries: Object.entries(words).map(([id, text]) => ({ id, text })),
        },
      });
    });
    await page.goto(`${origin}/?table=${table}`);
    await choosePersonCard(page, "listener");
    const request = page.waitForRequest("**/card-game/text");
    await readyActionButton(page, "talk").click();
    const input = (await request).postDataJSON();
    assert.deepEqual(input.speakers, ["vale", "listener"]);
    assert.match(
      input.events.join(" "),
      /gives a short reading and offers a face-down card/u,
    );
    await page.locator('#speech-row[data-beat="action"]').waitFor();
    await page.locator('#cast [data-avatar="listener"]').waitFor();
    await waitingForReading(page);
    if (width === 390) {
      const resumed = page.waitForRequest("**/card-game/text");
      await page.reload();
      assert.deepEqual((await resumed).postDataJSON().speakers, input.speakers);
      await page.locator('#speech-row[data-beat="action"]').waitFor();
      await waitingForReading(page);
    }
    response.resolve();
    await read(page, words.vale);
    await waitingForReading(page);
    const advance = page.locator('#dialogue-advance[aria-label="Continue to the next beat"]');
    const continueReading = async () => {
      await advance.waitFor();
      await page.waitForTimeout(TAP_GUARD_MS);
      return width === 390 ? advance.tap() : advance.click();
    };
    await continueReading();
    await read(page, words.listener);
    assert.equal(
      await page.locator("#speaker-portrait").getAttribute("data-entity"),
      "listener",
    );
    await waitingForReading(page);
    await continueReading();
    await turnAndCollect(page, width === 390);
    await page.close();
  }
  await checkShared(browser, origin);
  await checkPaidSpread(browser, origin);
  console.log(
    "The Listener finishes the reading before the player can take, turn over and collect the first Fool on desktop, mobile, and a shared table.",
  );
} finally {
  await browser.close();
  server.close();
}
