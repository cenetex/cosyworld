import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { clearSelection, readyActionButton, selectCard } from "./card-browser-helpers.mjs";

// One hidden avatar per world (#1936): ☰ shows the avatars this passkey has
// not found as card backs, and a Talk with the hidden one unlocks it. There
// is no "+ Find" button or `seek` command (rules 133).
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const locked = ["rue", "ash", "nell", "orin", "ada"];
const initial = dispatchShared({
  op: "create",
  seed: 7,
  hidden: "mara",
  absent: locked,
}).world;
delete initial.opening;
initial.actors.vale.place = initial.actors.mara.place;
let world;
// Seat order: vale, mara, ash, nell, tavi, rue, orin, ada.
const seats = (...held) => held.concat(Array(8 - held.length).fill(0));
const snapshot = () => ({
  ...dispatchShared({
    op: "view",
    world,
    actor: "vale",
    claimed: ["vale"],
    present: ["vale"],
  }),
  id: "here",
  version: "full-card-world/86",
  claimed: seats(1),
  present: seats(1),
  bound: seats(1),
  holders: seats(null),
  owner: true,
  now: Date.now(),
  queue: [],
  history: [],
});
try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    world = structuredClone(initial);
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: width <= 390,
      hasTouch: width <= 390,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const commands = [];
    await page.route("**/auth/account", (route) =>
      route.fulfill({ json: { authenticated: true, user_id: "smoke-user", account_revision: 0 } }),
    );
    await page.route(/\/card-game\/shared\/worlds$/, (route) =>
      route.fulfill({
        json: {
          worlds: [
            { id: "here", owner: true, actor: "vale", held: seats(1), seed: 1 },
          ],
          unlocked: ["vale", "tavi"],
        },
      }),
    );
    await page.route(/\/card-game\/shared\/worlds\/here\/command$/, (route) => {
      const body = route.request().postDataJSON();
      if (!["enter", "heartbeat"].includes(body.op)) commands.push(body);
      if (["play", "hold"].includes(body.op)) {
        const played = dispatchShared({
          ...body,
          choice: body.action,
          world,
          actor: "vale",
          claimed: ["vale"],
          present: ["vale"],
        });
        assert(played.ok);
        world = played.world;
      }
      route.fulfill({ json: snapshot() });
    });
    await page.route(/\/card-game\/shared\/worlds\/here$/, (route) =>
      route.fulfill({ json: snapshot() }),
    );
    await page.goto(`${origin}/?world=here`);
    await page.waitForFunction(() => document.body.inert === false);
    const menu = page.locator("#world-menu");
    await page.locator("#toolbar-menu-button").click();
    await menu.locator(".slot-cast").waitFor();
    assert.equal(await menu.locator("#avatar-find").count(), 0);
    // Not yet found: six card backs, Mara among them, and no names. The
    // menu shows seven until the list of found avatars arrives.
    await menu
      .locator('.slot-cast[aria-label="Your avatars, 6 still to find"]')
      .waitFor();
    const backs = menu.locator(".slot-back img");
    assert.equal(await backs.count(), 6);
    await page.waitForFunction(() =>
      [...document.querySelectorAll("#world-menu img")].every(
        (i) => i.complete,
      ),
    );
    await page.screenshot({ path: `output/card-find-hidden-${width}.png` });
    assert.deepEqual(commands.splice(0), []);
    await page.keyboard.press("Escape");
    // A later shared snapshot carries the Talk's unlock into the action
    // beat. Its portrait, name and dismiss button must all render.
    await clearSelection(page);
    await selectCard(page, "mara", { touch: width === 390 });
    await readyActionButton(page, "talk").click();
    const done = page.locator("#unlock-ok");
    await done.waitFor({ state: "visible" });
    assert.match(
      await page.locator(".action-beat-heading").innerText(),
      /Mara remembers you/,
    );
    assert.equal(await page.locator(".action-beat-cards img").count(), 1);
    await done.click();
    assert(await done.isHidden());
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Find hidden: no Find button, unfound avatars are card backs, and Talk unlocks, at 390 and 1440.",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
