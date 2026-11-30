// Taking the Oil flask beside the empty Lamp pours nothing. Playing the two
// cards together fills the lamp, and the flask is spent for good.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { roomFuelFromTurns } from "../card-game/lamp-room-fuel.mjs";
import { selectCard } from "./card-browser-helpers.mjs";

const output = new URL("../../output/oil-return/", import.meta.url);
await mkdir(output, { recursive: true });
const start = createWorld();
start.actors.vale.place = "pond";
start.items.lamp.holder = "vale";
// Fuel is counted in rooms now; an empty tank is zero rooms.
Object.assign(start.items.lamp, roomFuelFromTurns(0, "pond"), { fuel: 0 });
start.actors.vale.heldItem = null;
start.items.lamp.lit = false;
start.items.oil.holder = "pond";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    const touch = width === 390;
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
      hasTouch: touch,
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/card-game/text", async (route) => {
      const c = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          revision: c.revision,
          model: "oil-return-fixture",
          entries: c.entities.map(({ id }) => ({ id, text: "The flame steadies." })),
        }),
      });
    });
    const key = `cosyworld.reflected-shore.v1.oil-return-${width}`;
    await page.addInitScript(
      ({ key, save }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem(
          "cosyworld.room-music",
          JSON.stringify({ enabled: false, volume: 0 }),
        );
      },
      { key, save: encodeSave(start) },
    );
    async function ready() {
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        if (await page.locator("#dialogue-advance").isVisible())
          await page.locator("#dialogue-advance").click();
        if ((await page.locator("#hand").getAttribute("data-cooling")) === "false")
          return;
        await page.waitForTimeout(30);
      }
      throw Error("hand remained busy");
    }
    async function cards(...ids) {
      await ready();
      for (const id of ids) await selectCard(page, id, { touch });
      await page.locator("#card-actions .card-primary").click();
      await ready();
    }
    const saved = () =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    const floor = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("#floor-items .floor-item")].map(
          (el) => el.dataset.item,
        ),
      );
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=oil-return-${width}`);
    await ready();
    assert((await floor()).includes("oil"), "the flask rests on the pond floor");
    // Taking the flask puts it in the hand that holds the empty lamp.
    await ready();
    await selectCard(page, "oil", { touch });
    assert.equal(await page.locator("#selection-name").textContent(), "Oil flask");
    assert.doesNotMatch(
      await page.locator("#action-beat").innerText(),
      /Fills an empty lamp|waits full again|twelve on its own/i,
      "selecting the flask does not reveal its catalog instructions",
    );
    await page.locator("#card-actions .card-primary").click();
    await ready();
    const carried = await saved();
    assert.equal(carried.items.oil.holder, "vale");
    assert.equal(carried.items.lamp.fuel, 0, "taking the flask pours nothing");
    await ready();
    for (const id of ["oil", "lamp"]) await selectCard(page, id, { touch });
    assert.equal(
      await page.locator("#card-actions .card-primary").innerText(),
      "Fill Lamp",
    );
    await page.locator("#card-actions .card-primary").click();
    await ready();
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem(key)).items.lamp.fuel === 12,
      key,
    );
    const world = await saved();
    assert(world.gone.includes("oil"), "the flask is spent for good");
    assert.equal(world.items.oil.doses, undefined);
    const refuel = world.log.find((e) => e.verb === "refuel");
    assert.deepEqual(
      {
        kind: refuel.kind,
        actorId: refuel.actorId,
        itemId: refuel.itemId,
        targetId: refuel.targetId,
      },
      {
        kind: "action",
        actorId: "vale",
        itemId: "oil",
        targetId: "lamp",
      },
    );
    assert.doesNotMatch(refuel.text, /full again/u);
    assert(!(await floor()).includes("oil"), "the flask leaves the pond");
    await page.screenshot({ path: new URL(`pond-${width}.png`, output).pathname });
    await cards("station");
    await page.waitForFunction(() =>
      document.querySelector("#backdrop").src.includes("station"),
    );
    assert(!(await floor()).includes("oil"), "no flask waits at the station");
    await page.screenshot({ path: new URL(`station-${width}.png`, output).pathname });
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Oil return browser check passed at desktop and phone widths: the empty lamp filled and the flask is spent.",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
