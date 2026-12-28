import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { appeal, electra, orestes } from "../../test/fixtures/card-appeal.mjs";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave, legalActions, play } from "../card-game/world.mjs";
import { settleHeldItems } from "../card-game/held-item.mjs";
import { learnTold } from "../card-game/quest-learn.mjs";
import { availableCards } from "../card-game/cards.mjs";
import {
  choosePersonCard,
  clearSelection,
  readyActionButton,
  fanQuests,
  selectCard,
  tapCard,
} from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await launchCardBrowser();
const output = new URL("../../output/quest/", import.meta.url);
const pond = createWorld({ opening: false, seed: 17 });
pond.actors.vale.place = pond.actors.moth.place = "pond";
pond.actors.vale.visited.push("pond");
pond.items.lamp.holder = "vale";
pond.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
Object.assign(pond.actors.moth, { level: 9, xp: 36 });
pond.actors.moth.trust.vale = 2;
learnTold(pond, "moth", "vale");
await mkdir(output, { recursive: true });

async function personalReturn(name) {
  const farm = "greek-argive-farm", yard = "greek-argive-jury", road = "greek-road-argos-mycenae", shore = "greek-argos-sanctuary";
  const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
  const king = "greek-story-aeschylus-suppliant-women-first", cheese = "greek-agora-cheese";
  const recipient = name === "Electra" ? electra : orestes;
  const suffix = name === "Electra" ? "" : "-orestes";
  const gift = `I gave ${name} the Cheese.`;
  let s = createWorld({ seed: 7 });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.actors.vale.place = farm;
  s.actors.vale.visited.push("pond", "greek-harbor", yard, farm);
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  for (const id of [electra, orestes, king]) s.actors[id].trust.vale = 2;
  s.items[cheese].holder = "vale";
  settleHeldItems(s);
  function take(kind, target, extra = () => true) {
    const action = legalActions(s).find(a => a.kind === kind && (!target || a.target === target) && extra(a));
    assert.ok(action, `${kind} ${target}`);
    const result = play(s, action, s.revision, "vale");
    assert.ok(result.ok, result.error);
    s = result.state;
  }
  take("talk", electra);
  take("talk", orestes);
  take("assist", recipient);
  take("give", recipient, a => a.item === cheese);
  take("wait", null, a => !a.sleep && !a.guards);
  take("move", yard, a => !a.item);
  take("move", road, a => !a.item);
  take("move", shore, a => !a.item);
  take("talk", king);
  take("assist", king);
  take("accompany", king, a => a.destination === road);
  take("accompany", king, a => a.destination === yard);
  const { personal } = s.actors.vale.levelQuest;
  assert.equal(personal.want.target, farm);
  assert.equal(personal.source, recipient);
  assert.equal(personal.reason, gift);
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion: "reduce" });
  const key = "cosyworld.reflected-shore.v1.personal-return";
  await page.addInitScript(([key, save, seen]) => {
    localStorage.setItem(key, save);
    localStorage.setItem(key + ".seen", JSON.stringify(seen));
    localStorage.setItem("cosyworld.dialogue.sound", "off");
    localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
  }, [key, encodeSave(s), [...availableCards(s), farm, electra, orestes, king, cheese]]);
  await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
  await page.goto(`http://127.0.0.1:${server.address().port}/?table=personal-return`);
  await page.locator('#hand[data-cooling="false"]').waitFor();
  await page.locator("#toolbar-menu-button").click();
  await page.locator("#history-button").click();
  assert.equal(await page.getByRole("region", { name: "Journal" }).count(), 0);
  const memories = page.getByRole("region", { name: "Vale's memories" });
  const bonds = page.getByRole("region", { name: "Relationships" });
  assert.equal(await bonds.locator("h3").getAttribute("data-suit"), "scarf");
  assert.equal(await bonds.locator("p").innerText(), "None yet.");
  const items = page.getByRole("region", { name: "Items", exact: true });
  assert.equal(await items.locator("h3").getAttribute("data-suit"), "lamp");
  assert.equal(await items.locator("p").innerText(), "Empty hands.");
  const card = memories.locator("article");
  await card.waitFor();
  assert.equal(await card.count(), 1);
  const next = memories.getByRole("button", { name: "Next postcard" });
  const previous = memories.getByRole("button", { name: "Previous postcard" });
  const entries = new Map();
  for (let i = 0; i < 4; i++) {
    const key = await card.getAttribute("data-postcard");
    const text = await card.innerText();
    assert.doesNotMatch(text, /citizens raise|promised to hear|refused to plan/iu);
    entries.set(key, text);
    await next.click();
  }
  assert.equal(entries.size, 4);
  assert.equal(await card.getAttribute("data-postcard"), entries.keys().next().value);
  assert.equal([...entries.values()].filter(text => /Level II/iu.test(text)).length, 2);
  await previous.click();
  await card.getByText(gift, { exact: true }).waitFor();
  assert.equal(await card.locator(".minor-title").innerText(), "Two of Bells");
  await previous.press("Home");
  assert.equal(await card.getAttribute("data-postcard"), entries.keys().next().value);
  await next.press("ArrowLeft");
  await card.getByText(gift, { exact: true }).waitFor();
  assert.equal(await memories.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  assert.equal(await card.locator(".postcard-art img").evaluateAll(async images => {
    await Promise.all(images.map(image => image.decode()));
    return images.length;
  }), 2);
  await memories.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: new URL(`postcard${suffix}-320.png`, output).pathname });
  const collection = page.getByRole("region", { name: "The Minor Arcana" });
  assert.equal(await page.locator("dialog:modal").count(), 0);
  assert.equal(await memories.evaluate(el => el.previousElementSibling?.getAttribute("aria-label")), "Current quests");
  assert.equal(await memories.locator("h3").getAttribute("data-suit"), "lamp");
  assert.equal(await page.getByRole("region", { name: "Current quests" }).locator("h3").count(), 0);
  assert.equal(await page.getByRole("region", { name: "Vale's dreams" }).locator("h3").getAttribute("data-suit"), "bell");
  assert.equal(await page.locator(".sheet-deck").count(), 0, "an empty tarot collection shows only the count");
  const chart = collection.locator(".minor-chart");
  assert.deepEqual(await chart.locator("tbody th").allTextContents(), ["Moth", "Lamp", "Scarf", "Bell"]);
  assert.equal(await chart.locator("tbody td").count(), 56);
  const found = await chart.locator("button").count();
  assert.ok(found > 0 && found < 56);
  assert.equal(await chart.locator('td[aria-label="Undiscovered"]:empty').count(), 56 - found);
  await chart.getByRole("button", { name: "Two of Bells" }).click();
  assert.equal(await collection.locator(".minor-grade").innerText(), "Level I · Common");
  assert.equal(await collection.locator(".minor-meter").getAttribute("max"), "3");
  assert.equal(await chart.locator(".minor-level").count(), found);
  assert.match(await collection.locator(".minor-reading").innerText(), /who should it be/);
  assert.equal(await collection.evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await collection.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: new URL(`minor-chart${suffix}-320.png`, output).pathname });
  await page.locator('[data-close="history-dialog"]').click();
  await selectCard(page, "vale", { touch: true });
  await fanQuests(page, "vale", { touch: true });
  const goal = page.locator('#hand .want-frame[data-phase="personal"]');
  await goal.waitFor();
  assert.equal(await goal.locator(".level-base").textContent(), "Level II");
  assert.equal(await goal.getAttribute("data-layers"), null);
  await tapCard(goal.locator(".want-card"), { touch: true });
  assert.equal(await goal.locator(".quest-verb").textContent(), "Return");
  const move = readyActionButton(page, "move");
  await move.waitFor();
  await page.screenshot({ path: new URL(`personal-return${suffix}-320.png`, output).pathname });
  const note = await page.locator(".action-beat-note").innerText();
  assert.equal(note, gift);
  await move.click();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.levelQuest.phase === "rest", key);
  const vale = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).actors.vale, key);
  assert.equal(vale.place, farm);
  assert.equal(vale.levelQuest.receipts.length, 2);
  await page.close();
  console.log(`${name}’s gift, postcards, personal return and separate rest passed at 320px.`);
}

async function witnessTalk(target, width, height) {
  const s = appeal(3, true, 3, true);
  const key = "cosyworld.reflected-shore.v1.farm-witness";
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, reducedMotion: "reduce" });
  await page.addInitScript(([key, save, seen]) => {
    localStorage.setItem(key, save);
    localStorage.setItem(key + ".seen", JSON.stringify(seen));
    localStorage.setItem("cosyworld.dialogue.sound", "off");
    localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
  }, [key, encodeSave(s), [...availableCards(s), "greek-muster-seal", electra, orestes]]);
  await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
  await page.goto(`http://127.0.0.1:${server.address().port}/?table=farm-witness`);
  await page.locator('#hand[data-cooling="false"]').waitFor();
  await choosePersonCard(page, target);
  const panel = page.locator("#action-beat");
  await panel.locator(".minor-title").waitFor();
  assert.equal(await panel.locator(".minor-title").innerText(),
    target === electra ? "Three of Bells" : "Seven of Bells");
  assert.equal(await page.locator('[data-account], [data-phase="aftermath"]').count(), 0);
  assert.doesNotMatch(await panel.innerText(), /I asked once|I kept asking/);
  const talk = page.locator('#card-actions [data-action="talk"]');
  assert.equal(await talk.count(), 1);
  await page.screenshot({ path: new URL(`witness-talk-${width}.png`, output).pathname });
  await talk.click();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).turn === 9, key);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.equal(saved.actors[orestes].trust.vale, target === electra ? 2 : 3);
  await page.close();
  console.log(`Ordinary Talk and witness consequences passed at ${width}px.`);
}

try {
  await witnessTalk(electra, 320, 568);
  await witnessTalk(orestes, 1024, 768);
  for (const recipient of ["Electra", "Orestes"]) await personalReturn(recipient);
  const late = createWorld({ opening: false, seed: 17 });
  const vale = late.actors.vale;
  vale.place = "greek-harbor";
  late.items.lamp.holder = "vale";
  late.actors.moth.trust.vale = 1;
  vale.levelQuest = { level: 5, since: 0, target: vale.place, earned: [] };
  vale.visited = [...new Set([...vale.visited, vale.place])];
  vale.arcana = { proved: [], did: [], questCount: 12, readings: 0 };
  for (const id of ["moth", "keeper", "badger", "greek-baker", "greek-shipmaster"]) learnTold(late, id, "vale");
  const mobile = await browser.newPage({ viewport: { width: 390, height: 688 }, hasTouch: true });
  const storage = "cosyworld.reflected-shore.v1.level-v";
  await mobile.addInitScript(([key, save, seen]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, save);
    localStorage.setItem(key + ".seen", JSON.stringify(seen));
    localStorage.setItem("cosyworld.dialogue.sound", "off");
    localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
  }, [storage, encodeSave(late), availableCards(late)]);
  await mobile.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
  await mobile.goto(`http://127.0.0.1:${server.address().port}/?table=level-v`);
  await mobile.locator('#hand[data-cooling="false"]').waitFor();
  const visible = mobile.locator("#hand .want-frame:not([hidden])");
  for (const size of [{ width: 390, height: 688 }, { width: 320, height: 568 }, { width: 1440, height: 900 }]) {
    await mobile.setViewportSize(size);
    await clearSelection(mobile);
    const tucked = mobile.locator("#hand .quest-fold:not([data-owner])");
    assert.equal(await tucked.textContent(), "Level V");
    assert.match(await mobile.locator('#hand [data-card="vale"]').getAttribute("aria-description"), /Level V quest/);
    await selectCard(mobile, "vale", { touch: true });
    await readyActionButton(mobile, "wait").waitFor();
    assert.equal(await visible.count(), 1);
    assert.equal(await visible.getAttribute("data-quest-id"), "quest:0");
    assert.equal(await visible.locator(".place-edge").count(), 0);
    assert.equal(await visible.locator(".level-base").textContent(), "Level V");
    const top = visible.locator("button");
    assert.equal(await top.getAttribute("data-unrevealed"), "false");
    assert.ok(await top.locator(".card-back").isHidden());
    assert.ok(await top.locator(".quest-head").isVisible());
    await mobile.waitForFunction(() => {
      const card = document.querySelector("#hand .want-frame:not([hidden]) .want-card");
      const rect = card.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && card.offsetWidth >= 44 &&
        document.elementFromPoint(rect.x + 15, rect.y + 15)?.closest(".card") === card;
    });
    await mobile.screenshot({ path: new URL(`harbor-stack-${size.width}.png`, output).pathname });
    await tapCard(top, { touch: true });
    assert.ok(await top.locator(".card-back").isHidden());
    assert.ok(await top.locator(".quest-head").isVisible());
    assert.equal(await top.getAttribute("aria-pressed"), "true");
    assert.match(await top.getAttribute("aria-label"), /^Select .+, then tap the small card/u);
    await mobile.locator('.action-beat-text:not([data-revealing="true"])').filter({ hasText: /^Select .+, then tap the small card/u }).waitFor();
    assert.equal(await mobile.locator("#card-actions button").count(), 0);
    assert.doesNotMatch(await mobile.locator("#action-beat").textContent(), /Go to|Locked|seals|unlock|destination|level/iu);
    await mobile.screenshot({ path: new URL(`harbor-reveal-${size.width}.png`, output).pathname });
    await tapCard(top, { touch: true });
    assert.equal(await top.getAttribute("aria-pressed"), "false");
    assert.ok(await top.isVisible());
    await mobile.keyboard.press("Escape");
    assert.ok(await mobile.locator('#hand .quest-fold:not([data-owner])').isVisible());
    assert.equal(await visible.count(), 0);
    assert.equal(await mobile.evaluate(k => JSON.parse(localStorage.getItem(k)).turn, storage), late.turn);
  }
  vale.levelQuest.level = 21;
  vale.arcana.questCount = 210;
  await mobile.setViewportSize({ width: 320, height: 568 });
  await mobile.evaluate(([key, save]) => localStorage.setItem(key, save), [storage, encodeSave(late)]);
  await mobile.reload();
  await mobile.locator('#hand[data-cooling="false"]').waitFor();
  assert.equal(await mobile.locator("#hand .quest-fold:not([data-owner])").textContent(), "Level XXI");
  await selectCard(mobile, "vale", { touch: true });
  await readyActionButton(mobile, "wait").waitFor();
  assert.equal(await visible.locator(".place-edge").count(), 0);
  assert.equal(await visible.getAttribute("data-seals"), "0/21");
  await tapCard(visible.locator("button"), { touch: true });
  const tag = visible.locator(".level-base");
  assert.equal(await tag.textContent(), "Level XXI");
  assert.ok(await tag.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
  }), "the level tag stays on screen at Level XXI");
  await mobile.screenshot({ path: new URL("full-fan-320.png", output).pathname });
  await mobile.close();
  console.log("Level V hint and stack regression passed at 390, 320 and 1440px.");
  for (const [width, height, motion] of [
    [390, 844, "no-preference"],
    [320, 568, "reduce"],
    [768, 1024, "reduce"],
    [1440, 900, "reduce"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: motion,
      hasTouch: width < 700,
    });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: false }),
      );
    });
    await page.route("**/card-game/text", (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: "{}",
      }),
    );
    const table = `quest-${width}`,
      key = `cosyworld.reflected-shore.v1.${table}`;
    const ready = async () => {
      for (let i = 0; i < 500; i++) {
        if ((await page.locator("#hand").getAttribute("data-cooling")) === "false")
          return;
        if (await page.locator("#dialogue-advance").isVisible())
          await page.locator("#dialogue-advance").click();
        await page.waitForTimeout(40);
      }
      throw new Error("Quest hand stayed busy");
    };
    await page.addInitScript(([key, save, seen]) => {
      localStorage.setItem(key, save);
      localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
    }, [key, encodeSave(pond), availableCards(pond)]);
    const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).actors.vale, key);
    const quest = page.locator('#hand .want-frame[data-quest-id="quest:0"]');
    const card = quest.locator(".want-card");
    const head = () =>
      card.locator(".quest-head")
        .evaluate((el) => {
          const verb = el.querySelector(".quest-verb");
          const label = document.createRange();
          label.selectNodeContents(verb);
          return {
            name: verb.textContent,
            lines: label.getClientRects().length,
            color: getComputedStyle(el).color,
          };
        });
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?table=${table}`,
    );
    await ready();
    await selectCard(page, "moth", { touch: width < 700 });
    assert.equal(await page.locator('#card-actions [data-action="assist"]').count(), 0);
    assert(await page.locator('#hand .quest-fold:not([data-owner])').evaluate(fold => {
      return fold.offsetLeft === 0 && fold.tabIndex === -1 && fold.parentElement.offsetWidth === fold.parentElement.querySelector(".card").offsetWidth;
    }), "the unselected quest is tucked into the owner’s frame");
    await page.waitForFunction(() => {
      const owner = document.querySelector('#hand [data-card="moth"]').getBoundingClientRect();
      const request = document.querySelector('#hand .want-card[data-quest-id="offer:moth"]').getBoundingClientRect();
      return request.left >= 0 && request.left < owner.left && owner.right <= innerWidth;
    });
    await page.screenshot({ path: new URL(`pip-${width}.png`, output).pathname });
    const offer = page.locator('#hand .want-card[data-quest-id="offer:moth"]');
    assert.match(await offer.locator(".card-back").getAttribute("src"), /tarot-back\.(?:avif|webp)/u);
    if (width === 320) {
      assert.equal(await offer.getAttribute("aria-pressed"), "false");
      const title = offer.locator(".quest-verb");
      const previous = await title.evaluate(verb => {
        document.documentElement.style.fontSize = "125%";
        const text = verb.textContent;
        verb.textContent = "Find a guide to the Clockmaker’s Tower";
        return text;
      });
      await page.screenshot({ path: new URL("pip-title-320.png", output).pathname });
      assert(await title.evaluate(verb => {
        const card = verb.closest(".card").getBoundingClientRect();
        const text = document.createRange();
        text.selectNodeContents(verb);
        const lines = [...text.getClientRects()];
        return verb.checkVisibility({ visibilityProperty: true }) && lines.length > 1 &&
          verb.scrollWidth <= verb.clientWidth + 1 && verb.scrollHeight <= verb.clientHeight + 1 &&
          lines.every(r => r.left >= card.left && r.right <= card.right && r.top >= card.top && r.bottom <= card.bottom);
      }), "all lines of the unselected request fit on the 320px card at 125% type");
      await title.evaluate((verb, text) => {
        verb.textContent = text;
        document.documentElement.style.removeProperty("font-size");
      }, previous);
    }
    await fanQuests(page, "moth", { touch: width < 700 });
    await page.screenshot({ path: new URL(`pip-fan-${width}.png`, output).pathname });
    const target = offer;
    if (motion === "no-preference") await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const button = document.querySelector('#card-actions [data-action="assist"][data-revealing="true"]');
        if (!button) return;
        observer.disconnect();
        window.firstCue = button.textContent;
        for (const detail of [1, 2]) button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail }));
      });
      observer.observe(document.querySelector("#card-actions"), { subtree: true, childList: true, attributes: true });
    });
    if (width < 700) await tapCard(target, { touch: true });
    else await target.press("Enter");
    const help = readyActionButton(page, "assist");
    await help.waitFor();
    assert.equal(await page.locator("#action-beat[data-card-tap] #card-actions > :only-child").count(), 1);
    assert.equal(await help.textContent(), "Help Pip");
    assert.equal(await help.getAttribute("aria-label"), "Help Pip");
    await page.waitForTimeout(700);
    assert(await offer.evaluate(el => {
      const box = el.getBoundingClientRect(), frame = el.parentElement;
      return el === document.activeElement && box.left >= 0 && box.right <= innerWidth &&
        frame.parentElement.querySelector(".want-frame:not([hidden]) ~ .card-frame:not([hidden],.want-frame)").querySelector('[data-card="moth"]') !== null;
    }), "Pip’s selected request stays beside Pip and within the screen");
    assert(await quest.isHidden(), "the player's stack stays folded");
    if (motion === "no-preference") {
      assert.equal(await page.evaluate(() => window.firstCue), "Finish");
      assert.equal((await saved()).levelQuest?.assist, undefined);
    }
    const comfortable = () => help.evaluate(button => {
      const panel = button.closest("#action-beat");
      const text = panel.querySelector(".action-beat-text");
      const box = button.getBoundingClientRect(), beat = panel.getBoundingClientRect();
      const style = getComputedStyle(button), body = getComputedStyle(text);
      return parseFloat(style.fontSize) >= 16 && parseFloat(body.fontSize) >= 16 &&
        Math.abs(box.left + box.right - beat.left - beat.right) <= 2 &&
        beat.height >= 44 && box.height >= 28 && box.width >= 120 && button.scrollWidth <= button.clientWidth + 1 &&
        box.top >= text.getBoundingClientRect().bottom && box.bottom <= beat.bottom;
    });
    assert(await comfortable(), "Help is centered below the caption on a full touch target");
    if (width === 320) {
      await page.evaluate(() => { document.documentElement.style.fontSize = "125%"; });
      assert(await comfortable(), "larger type keeps the cue separate");
      assert(await offer.locator(".quest-verb").evaluate(verb => {
        const previous = verb.textContent;
        verb.textContent = "Find a guide to the Clockmaker’s Tower";
        const fits = verb.scrollWidth <= verb.clientWidth + 1 &&
          verb.getBoundingClientRect().bottom <= verb.closest(".card").getBoundingClientRect().bottom;
        verb.textContent = previous;
        return fits;
      }), "long quest titles wrap on a small screen");
      await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    }
    await page.screenshot({ path: new URL(`help-pip-${width}.png`, output).pathname });
    if (width === 320) {
      const text = await page.locator("#action-beat .action-beat-text").boundingBox();
      await page.touchscreen.tap(text.x + text.width / 2, text.y + text.height / 2);
    } else await help.click();
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).actors.vale.levelQuest?.assist?.source === "moth", key);
    await ready();
    await page.keyboard.press("Escape");
    await quest.waitFor({ state: "hidden" });
    assert.equal(await quest.count(), 1, "one quest card for one quest");
    assert.equal(await quest.isHidden(), true, "the quest folds behind Vale");
    const fold = page.locator('#hand .quest-fold[data-glow="near"]');
    assert.equal(await fold.count(), 1);
    assert.equal(await page.locator("#hand .quest-tab").count(), 0);
    const [foldBox, valeBox] = await page.evaluate(() =>
      [".quest-fold:not([data-owner])", '[data-card="vale"]'].map((s) => {
        const el = document.querySelector(`#hand ${s}`);
        return [el.offsetWidth, el.offsetHeight];
      }),
    );
    assert.ok(foldBox.every((d, i) => Math.abs(d * 2 - valeBox[i]) <= 1), "the folded quest is half size");
    assert.match(
      await fold.evaluate((el) => getComputedStyle(el).backgroundImage),
      /tarot-back\.(?:avif|webp)/u,
    );
    assert.equal(await fold.getAttribute("aria-hidden"), "true");
    const vale = page.locator('#hand [data-card="vale"]');
    assert.match(await vale.getAttribute("aria-description"), /quest on the left/u);
    await page.screenshot({
      path: new URL(`folded-${width}.png`, output).pathname,
    });
    assert.equal(await card.getAttribute("data-unrevealed"), "false");
    await page.locator('#hand [data-card="vale"]').click();
    await quest.waitFor();
    await quest.locator('.want-card[data-unrevealed="false"]').waitFor();
    assert.equal(await card.count(), 1);
    assert.deepEqual(
      await head(),
      { name: "Trade", lines: 1, color: "rgb(255, 240, 130)" },
      "the verb and the Legendary lamp's tier",
    );
    assert.equal(await page.locator("#hand .quest-fold:not([data-owner])").isHidden(), true);
    assert.equal(
      await quest.locator('.want-card[data-near="true"]').isVisible(),
      true,
    );
    for (let i = 0; i < 2; i++) {
      await page.locator('#hand [data-card="vale"]').click();
      await quest.waitFor({ state: "hidden" });
      await page.locator('#hand [data-card="vale"]').click();
      await quest.waitFor();
      assert.equal(
        await card.getAttribute("data-unrevealed"),
        "false",
      );
    }
    await page.screenshot({
      path: new URL(`expanded-${width}.png`, output).pathname,
    });
    await page.locator('#hand [data-card="vale"]').click();
    await quest.waitFor({ state: "hidden" });
    await vale.press("Enter");
    await quest.waitFor();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await card.waitFor();
    assert.equal(await card.evaluate((el) => el === document.activeElement), true);
    await page.waitForFunction(() => {
      const rect = document.activeElement.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth;
    });
    assert.equal(await card.getAttribute("aria-pressed"), "true");
    assert.match(await card.getAttribute("aria-label"), /Trade Lamp for Black cloth, near/u);
    assert.equal(await quest.locator(".place-edge").count(), 0);
    assert.equal(await quest.getAttribute("data-seals"), "0/2");
    assert.equal(await quest.locator(".level-base").textContent(), "Level II");
    assert.equal(await card.locator(".quest-verb").textContent(), "Trade");
    const aside = readyActionButton(page, "unassist");
    await aside.waitFor();
    assert.equal(await aside.textContent(), "Set aside");
    assert.equal(await page.locator("#action-beat .action-beat-text").textContent(), "Trade Lamp for Black cloth");
    assert.equal(await page.locator("#card-actions [data-drop-quest]").count(), 0);
    assert.equal(
      await card.locator('.quest-screen[data-parts="3"] > img')
        .evaluateAll((imgs) =>
          imgs
            .filter((img) => !img.matches(".quest-ground"))
            .map((img) => img.className)
            .join(" | "),
        ),
      "quest-figure quest-left | quest-thing | quest-figure quest-right quest-to",
    );
    await page.screenshot({
      path: new URL(`give-${width}.png`, output).pathname,
    });
    const xp = (await saved()).xp;
    const pipTier = () =>
      page.locator('#hand [data-card="moth"]').evaluate((el) => [el.dataset.tier, getComputedStyle(el).getPropertyValue("--tier-color").trim()]);
    assert.deepEqual(await pipTier(), ["common", "#c8dce6"]);
    await clearSelection(page);
    await selectCard(page, "lamp");
    await selectCard(page, "moth");
    const give = readyActionButton(page, "give");
    await give.waitFor();
    const turn = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).turn, key);
    const before = await turn();
    await tapCard(page.locator('#hand [data-card="moth"]'), { touch: width < 700 });
    assert.equal(await page.locator('#hand [data-card="lamp"]').getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator('#hand [data-card="moth"]').getAttribute("aria-pressed"), "false");
    await selectCard(page, "moth");
    await give.waitFor();
    assert.equal(await turn(), before);
    await give.click();
    await page.waitForFunction(
      (k) => JSON.parse(localStorage.getItem(k)).actors.vale.arcana.questCount === 2,
      key,
    );
    await ready();
    assert.equal((await saved()).levelQuest.assist, undefined);
    assert.deepEqual(await pipTier(), ["uncommon", "#8cdcff"], "a kept card takes its new tier colour");
    assert.equal(
      (await saved()).xp,
      xp,
      "the Give paid a traveler no XP, with no claim",
    );
    assert.equal(await quest.count(), 1);
    assert.equal(await quest.getAttribute("data-phase"), "helping");
    assert.equal(await quest.getAttribute("data-seals"), "1/2");
    assert.match(await card.getAttribute("aria-label"), /1 of 2 seals/u);
    assert.equal(await quest.locator(".place-edge").count(), 0);
    assert.equal(await page.locator(".quest-seal, .quest-xp").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      `Quest fold, keyboard focus, Give and seal progress passed at ${width}px (${motion}).`,
    );
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
