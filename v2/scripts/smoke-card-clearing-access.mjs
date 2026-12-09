import { clearSelection, holdItem, selectCard } from "./card-browser-helpers.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import {
  createWorld,
  encodeSave,
  legalActions,
  play,
} from "../card-game/world.mjs";
import { enableMotives } from "../card-game/motives.mjs";

const act = (s, kind, target) => {
  const action = legalActions(s).find(
    (a) => a.kind === kind && (!target || a.target === target),
  );
  const result = play(s, action);
  assert.ok(result.ok);
  return result.state;
};
let fixture = enableMotives(createWorld({ opening: true }));
// The opening starts lit: douse it to open the mirror, then relight it at
// the pond (#1653).
fixture = holdItem(fixture, null);
fixture = act(fixture, "move", "pond");
fixture = holdItem(fixture, "lamp");
fixture.actors.moth.place = "attic";
fixture.items.lamp.holder = "moth";
fixture.items.bell.holder = "vale";
const save = encodeSave(fixture);
const key = "cosyworld.reflected-shore.v1.clearing-access-check";
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const errors = [],
      requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(
      ({ key, save }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
        localStorage.setItem(
          `${key}.seen`,
          JSON.stringify([
            "vale",
            "moth",
            "keeper",
            "badger",
            "lamp",
            "oil",
            "cloth",
            "bell",
            "attic",
            "pond",
            "station",
            "clearing",
          ]),
        );
      },
      { key, save },
    );
    await page.route("**/card-game/text", async (route) => {
      const input = route.request().postDataJSON();
      requests.push(input);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          revision: input.revision,
          model: "browser-fixture",
          entries: input.entities.map(({ id }) => ({
            id,
            text: `${id} fixture text.`,
          })),
        }),
      });
    });
    const ready = async () => {
      for (let i = 0; i < 250; i++) {
        if (
          (await page.locator("#hand").getAttribute("data-cooling")) === "false"
        )
          return;
        if (await page.locator("#dialogue-advance").isVisible())
          await page.locator("#dialogue-advance").click();
        await page.waitForTimeout(40);
      }
      throw new Error("The hand stayed busy.");
    };
    const state = () =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    const card = (id) => page.locator(`#hand [data-card="${id}"]`);
    await page.goto(
      `http://127.0.0.1:${server.address().port}/?table=clearing-access-check`,
    );
    await card("clearing").waitFor({ state: "attached" });
    await ready();
    const use = async (id) => {
      // A held item stays raised after its play; lower it to start fresh.
      await clearSelection(page);
      await selectCard(page, id);
      await page.locator("#card-actions .card-primary").click();
      await ready();
    };
    const inject = async (world) => {
      await page.evaluate(
        ({ key, value }) => {
          localStorage.setItem(key, value);
          window.dispatchEvent(
            new StorageEvent("storage", { key, newValue: value }),
          );
        },
        { key, value: encodeSave(world) },
      );
      await ready();
    };
    // Holding the Bell shows the clearing; it survives a reload.
    await page.reload();
    await ready();
    assert.equal(await card("clearing").count(), 1);
    // A save arriving from another tab closes a selected, now-stale route.
    await selectCard(page, "clearing");
    const dropped = await state();
    dropped.items.bell.holder = "pond";
    await inject(dropped);
    assert.equal(await card("clearing").count(), 0);
    assert.equal((await state()).actors.vale.place, "pond");
    dropped.items.bell.holder = "vale";
    await inject(dropped);
    await use("clearing");
    assert.equal((await state()).actors.vale.place, "clearing");
    // Vale came by the pond, so the way back stays open without the Bell.
    const left = await state();
    left.items.bell.holder = "clearing";
    await inject(left);
    assert.equal(await card("pond").count(), 1);
    // A traveler who never stood at the pond needs the clock's own bell.
    left.actors.vale.visited = ["clearing"];
    await inject(left);
    assert.equal(await card("pond").count(), 0);
    await page.reload();
    await ready();
    await clearSelection(page);
    await selectCard(page, "clearing");

    await page
      .getByRole("button", { name: "Ring the Steam Clock", exact: true })
      .click();
    await ready();
    assert.equal(await card("pond").count(), 1);
    await use("pond");
    assert.equal((await state()).actors.vale.place, "pond");
    assert.equal(await card("clearing").count(), 0);
    assert.ok(requests.length > 0);
    assert.deepEqual(errors, []);
    console.log(
      `Clearing by the Bell, reload, stale selection, way back, clock bell and return passed at ${width}px.`,
    );
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
