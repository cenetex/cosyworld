import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { selectCard, finishActionCaption, withoutWebGL } from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: process.platform === "darwin"
    ? ["--use-angle=metal", "--enable-gpu"]
    : ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const world = createWorld({ opening: false, seed: 17 });
world.crossings["pond-greek-harbor"].discovered = true;
world.actors.vale.place = "pond";
world.actors.vale.visited.push("pond");
world.items.lamp.holder = "vale";
world.items.lamp.lit = true;
world.actors.vale.heldItem = "lamp";
world.turn = world.revision = 28;
const key = "cosyworld.reflected-shore.v1.gestures";
try {
  for (const [width, reduced, noWebGL] of [
    [1440, false, false],
    [390, false, false],
    [390, true, false],
    [1440, false, true],
    [390, false, true],
    [390, true, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(noWebGL ? 15000 : 30000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (noWebGL) await page.addInitScript(withoutWebGL);
    await page.addInitScript(
      ([key, save, seen]) => {
        localStorage.setItem(key, save);
        localStorage.setItem(key + ".seen", JSON.stringify(seen));
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
      },
      [key, encodeSave(world), [...availableCards(world), "lamp", "pond"]],
    );
    await page.route("**/card-game/text", (route) => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=gestures&shore=painted`);
    await page.locator('#hand[data-cooling="false"]').waitFor();
    await selectCard(page, "moth");
    const give = await finishActionCaption(page, "give");
    await page.waitForFunction(() => !document.getElementById("cast")
      .getAnimations({ subtree: true }).some(a => a instanceof CSSTransition));

    await page.evaluate(() => {
      const cast = document.getElementById("cast");
      const lamp = '#cast [data-item="lamp"]';
      const x = (el) => {
        const box = el.getBoundingClientRect();
        return box.x + box.width / 2;
      };
      let origin;
      document.addEventListener("pointerdown", () => {
        origin = x(document.querySelector(lamp));
      }, { once: true, capture: true });
      const observer = new MutationObserver(() => {
        const prop = cast.querySelector('[data-avatar="moth"] [data-item="lamp"]');
        if (!prop) return;
        observer.disconnect();
        const flight = prop.getAnimations().find((a) => a.id === "stage-give");
        const result = {
          count: document.querySelectorAll(lamp).length, origin,
        };
        if (!flight) {
          window.stagedGift = result;
          return;
        }
        const exiting = cast.querySelector('[data-avatar="keeper"]');
        result.inFront = !exiting || +getComputedStyle(prop.closest(".portrait")).zIndex >
          +getComputedStyle(exiting).zIndex;
        result.path = [];
        function sample() {
          result.path.push(Math.round(x(prop)));
          if (flight.playState === "running") requestAnimationFrame(sample);
          else window.stagedGift = result;
        }
        sample();
      });
      observer.observe(cast, { subtree: true, attributes: true, childList: true });
    });
    await give.click();
    const transfer = await page.waitForFunction(() => window.stagedGift);
    const { count, origin, path, inFront } = await transfer.jsonValue();
    assert.equal(count, 1);
    if (reduced) assert.equal(path, undefined);
    else {
      assert(inFront, "Pip receives the Lamp in front of the departing Keeper");
      const start = path[0], end = path.at(-1);
      assert(Math.abs(origin - start) < 24, "The Lamp starts at Vale's hand");
      const middle = path.filter(x => x > end + 3 && x < start - 3);
      assert(new Set(middle).size >= 3, "The Lamp travels through visible intermediate positions");
    }
    await page.waitForFunction(() => !document.getAnimations().some((a) => a.id === "stage-give"));
    assert.equal(await page.locator('#cast [data-item="lamp"]').count(), 1);
    assert.equal(await page.locator('#cast [data-avatar="moth"] [data-item="lamp"]').count(), 1);
    const palm = page.locator('#cast [data-avatar="moth"][data-pip-frame="happy-2"] [data-item="lamp"]');
    const [dx, dy] = await palm.evaluate((el) => {
      const box = el.getBoundingClientRect(), body = el.parentElement.getBoundingClientRect();
      const handle = box.top + box.height;
      return [(box.left + box.width / 2 - body.left) / body.width - .835,
        (handle - body.top) / body.height - .325];
    });
    assert(Math.abs(dx) < .02 && Math.abs(dy) < .02, "Lamp rests on Pip's hand");
    assert.equal(await page.locator("#cast .greek-model").count(), 0);
    assert.deepEqual(errors, []);
    console.log("One Lamp, Vale to Pip", noWebGL ? "no-webgl" : "painted", width, reduced ? "reduced motion" : "animated", path?.length || 0, "frames");
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
