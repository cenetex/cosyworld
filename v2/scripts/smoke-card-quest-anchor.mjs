import assert from "node:assert/strict";
import { launchCardBrowser } from "./card-interaction-browser.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { learnTold } from "../card-game/quest-learn.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { clearSelection, fanQuests, selectCard, tapCard } from "./card-browser-helpers.mjs";

const world = createWorld({ opening: false, seed: 17 });
world.actors.vale.place = world.actors.moth.place = "pond";
world.actors.vale.visited.push("pond");
world.items.lamp.holder = "vale";
world.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
world.actors.moth.trust.vale = 2;
learnTold(world, "moth", "vale");

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await launchCardBrowser();
try {
  for (const [width, height, reducedMotion] of [[1440, 900, "no-preference"], [390, 844, "no-preference"], [320, 568, "reduce"]]) {
    const touch = width < 700;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.addInitScript(([save, seen]) => {
      const key = "cosyworld.reflected-shore.v1.anchor";
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, [encodeSave(world), availableCards(world)]);
    await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=anchor`);
    await page.locator('#hand[data-cooling="false"]').waitFor();
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      const tracked = window.tracked = { worst: 0, samples: 0, states: {} };
      const reachByOwner = new Map();
      const sample = () => {
        for (const el of document.querySelectorAll("#hand .quest-fold:not([hidden]), #hand .want-frame:not([hidden]) > .want-card")) {
          const fold = el.classList.contains("quest-fold");
          const frame = el.parentElement;
          const owner = fold ? frame.querySelector(":scope > .card") : document.querySelector(`#hand [data-card="${frame.dataset.holder}"]`);
          const q = el.getBoundingClientRect(), o = owner.getBoundingClientRect();
          if (!q.width || !o.width) continue;
          const state = owner.dataset.card + "-" + (fold ? "folded" : el.dataset.picked === "true" ? "picked" : "open");
          tracked.states[state] = el.offsetWidth;
          tracked.samples++;
          const expected = Math.min(20, Math.max(10, owner.offsetHeight * .08));
          // Remove the quest's own tilt and slide to check its attachment to the owner.
          const pose = new DOMMatrix(getComputedStyle(fold ? el : frame).transform);
          // The last visible quest in hand order sits closest to its owner.
          if (!fold) reachByOwner.set(owner.dataset.card, frame.offsetWidth + 4 - pose.m41);
          if (frame.dataset.fanCount) {
            const center = new DOMPoint(0, -el.offsetHeight / 2).matrixTransform(pose);
            const gap = (q.left + q.right) / 2 - center.x - o.left;
            const inset = (q.top + q.bottom) / 2 - center.y - el.offsetHeight - o.top;
            const drift = Math.max(Math.abs(inset - expected),
              Math.abs(gap - (frame.offsetLeft + el.offsetWidth / 2 - owner.parentElement.offsetLeft)));
            if (drift > tracked.worst) Object.assign(tracked, { worst: drift, state, gap, inset, expected });
            continue;
          }
          const inset = fold ? el.offsetTop : q.top - o.top - pose.m42;
          const right = fold ? q.right : Math.max(q.right, ...Array.from(frame.querySelectorAll(".place-edge"), e => e.getBoundingClientRect().right));
          const gap = fold ? pose.m41 : o.left - right + pose.m41 + pose.m21 * el.offsetHeight;
          const rim = el.dataset.owner ? 8 : 18;
          const reach = reachByOwner.get(owner.dataset.card) ?? rim;
          const horizontal = !fold ? Math.abs(gap - 4) : el.getAnimations().length
            ? Math.max(0, -reach - gap, gap + rim) : Math.abs(gap + rim);
          const drift = Math.max(horizontal, Math.abs(inset - expected));
          if (drift > tracked.worst) Object.assign(tracked, { worst: drift, state, gap, inset, expected });
        }
        requestAnimationFrame(sample);
      };
      sample();
    });
    for (const [id, quest] of [["vale", "quest:0"], ["moth", "offer:moth"]]) {
      await clearSelection(page);
      const tucked = await page.evaluate(() => {
        const hand = document.querySelector("#hand");
        const folds = [...hand.querySelectorAll(".quest-fold:not([hidden])")];
        const row = () => [hand.scrollWidth, hand.clientWidth,
          ...Array.from(hand.querySelectorAll(".card-frame:not([hidden])"), f => f.offsetLeft)];
        const withQuests = row();
        folds.forEach(f => { f.hidden = true; });
        const withoutQuests = row();
        folds.forEach(f => { f.hidden = false; });
        return { withQuests, withoutQuests, count: hand.querySelectorAll(".want-frame:not([hidden])").length };
      });
      assert.deepEqual(tucked.withQuests, tucked.withoutQuests);
      assert.equal(tucked.count, 0);
      assert.equal(await page.locator("#hand .quest-fold:not([data-owner])").textContent(), "Level II");
      assert.equal(await page.locator('#hand .quest-fold[data-owner="moth"]').textContent(), "");
      await selectCard(page, id, { touch });
      const small = page.locator(`#hand .want-card[data-quest-id="${quest}"]`);
      await small.waitFor();
      const shown = page.locator("#hand .want-frame:not([hidden]) > .want-card");
      const checkFan = async () => {
        assert.equal(await shown.count(), id === "moth" ? 2 : 1);
        assert(await shown.evaluateAll(cards => cards.every(el => {
          const rect = el.getBoundingClientRect();
          const box = document.querySelector("#hand").getBoundingClientRect();
          const owner = document.querySelector(`#hand [data-card="${el.parentElement.dataset.holder}"]`);
          const o = owner.getBoundingClientRect();
          const hit = x => document.elementFromPoint(x, rect.top + rect.height / 2)?.closest(".card");
          return rect.left >= box.left - 1 && o.right <= box.right + 1 && rect.right <= o.left + 1 &&
            el.offsetWidth >= 44 && hit(rect.left + rect.width / 2) === el && hit(o.left + 8) === owner;
        })), id + " and each quest have distinct touch targets");
      };
      const checkStack = async () => {
        assert.equal(await shown.count(), 1);
        assert.equal(await small.getAttribute("aria-expanded"), "false");
        assert.ok(await small.locator("..").locator(".place-edge").first().isVisible());
      };
      if (id === "moth") {
        await checkStack();
        const actions = () => page.locator("#card-actions button").evaluateAll(buttons => buttons.map(b => b.dataset.action));
        const before = await actions();
        await fanQuests(page, id, { touch });
        assert.equal(await small.getAttribute("aria-expanded"), "true");
        assert.equal(await page.locator('#hand .want-card[aria-pressed="true"]').count(), 0);
        assert.deepEqual(await actions(), before, "opening the stack does not choose a quest action");
      }
      await page.waitForTimeout(460);
      await checkFan();
      assert.ok(await small.locator(".quest-head").isVisible());
      const name = page.locator(`#hand [data-card="${id}"] > .name`);
      const namePosition = () => name.evaluate(el => [el.offsetLeft, el.offsetTop, el.offsetHeight, getComputedStyle(el).paddingLeft]);
      const before = await namePosition();
      if (!touch) await small.hover();
      await tapCard(small, { touch });
      await page.waitForTimeout(360);
      assert.deepEqual(await namePosition(), before, "the name stays in place when its quest opens");
      if (id === "moth") await checkFan();
      else assert(await small.evaluate(el => {
        const owner = document.querySelector(`#hand [data-card="${el.parentElement.dataset.holder}"]`);
        const q = el.getBoundingClientRect();
        const o = owner.getBoundingClientRect();
        const cover = q.right - o.left;
        const text = document.createRange();
        text.selectNodeContents(owner.querySelector(".name"));
        const hit = x => document.elementFromPoint(x, q.top + q.height / 2)?.closest(".card");
        const frame = el.parentElement;
        let left = frame.previousElementSibling;
        while (left?.hidden) left = left.previousElementSibling;
        const edge = Math.min(q.left, ...Array.from(frame.querySelectorAll(".place-edge"), e => e.getBoundingClientRect().left));
        return (!left || edge - left.getBoundingClientRect().right >= 4) &&
          Math.abs(cover - q.width / 2) < 1 && Math.abs(q.width - el.offsetWidth) < 1 &&
          hit(o.left + cover / 2) === el && hit(q.right + 8) === owner &&
          q.top > text.getBoundingClientRect().bottom;
      }), "the upright quest owns the overlap and leaves the owner's name and tap target clear");
      await tapCard(small, { touch });
      assert.equal(await small.getAttribute("aria-pressed"), "false");
      if (id === "moth") assert.equal(await shown.count(), 2, "deselecting leaves the fan open");
      assert.equal(await page.locator('#hand .want-card[aria-pressed="true"]').count(), 0);
      await tapCard(small, { touch });
      assert.equal(await small.getAttribute("aria-pressed"), "true");
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await clearSelection(page);
      await page.waitForTimeout(420);
      if (id === "moth") {
        await selectCard(page, id, { touch });
        await checkStack();
        const edge = small.locator("..").locator(".place-edge").first();
        const box = await edge.boundingBox();
        if (touch) await edge.tap({ position: { x: box.width - 3, y: 18 } });
        else await small.press("Enter");
        assert.equal(await shown.count(), 2);
        assert.equal(await small.getAttribute("aria-pressed"), "false");
      }
    }
    const result = await page.evaluate(() => window.tracked);
    console.log(width, result);
    for (const id of ["vale", "moth"])
      for (const state of ["folded", "open", "picked"]) assert(result.states[id + "-" + state]);
    assert(result.worst < 1, "the quest must stay attached throughout the hand motion");
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
