import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, decodeSave, encodeSave, legalActions } from "../card-game/world.mjs";
import { profiles } from "../card-game/memory.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { selectCard, readyActionButton, settleHand, clearSelection } from "./card-browser-helpers.mjs";

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const key = "cosyworld.reflected-shore.v1.realmtest";
const output = process.env.COSYWORLD_REALM_EVIDENCE;
const browser = await chromium.launch({
  args:
    process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader"],
});
const errors = [];

async function journey(start, stops, width = 1080) {
  const touch = width < 500;
  const world = createWorld({ seed: 31 });
  world.turn = world.revision = 9;
  world.actors.vale.place = start;
  if (!world.actors.vale.visited.includes(start)) world.actors.vale.visited.push(start);
  if (start.startsWith("ruby-high-")) world.crossings["station-ruby-high-courtyard"].discovered = true;
  const page = await browser.newPage({ viewport: { width, height: touch ? 844 : 684 }, hasTouch: touch });
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (/Could not (draw|prepare) 3D/.test(m.text())) errors.push(m.text());
  });
  await page.route("**/*", (r) => {
    const url = r.request().url();
    if (!url.startsWith(origin + "/")) return r.abort();
    if (url.includes("/card-game/text")) return r.fulfill({ json: { revision: 9, entries: [] } });
    return r.continue();
  });
  await page.addInitScript(
    ({ key, save, seen }) => {
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false }));
      window.walksSeen = [];
      new MutationObserver(() => {
        const stage = document.querySelector("#stage[data-shore-walking]");
        if (!stage?.querySelector('[data-traversing="vale"][data-shore-model="vale"]')) return;
        if (window.walksSeen.some((walk) => walk.place === stage.dataset.shore)) return;
        window.walksSeen.push({
          place: stage.dataset.shore,
          veils: document.querySelectorAll(".travel.travelling[data-shore-walk]").length,
          handAway: document.body.hasAttribute("data-hand-away"),
          canvas: !!stage.querySelector("#shore-canvas")?.checkVisibility(),
        });
      }).observe(document, { subtree: true, attributeFilter: ["data-traversing", "data-shore-model"] });
    },
    {
      key,
      save: encodeSave(world),
      seen: [...new Set([...Object.keys(profiles), ...availableCards(world)])],
    },
  );
  const read = async () => decodeSave(await page.evaluate((key) => localStorage.getItem(key), key));
  const capture = async (name) => {
    if (output)
      await page.screenshot({ path: output + "/" + start + "-" + width + "-" + name + ".jpg", quality: 92 });
  };
  await page.goto(origin + "/?table=realmtest&shore=3d");
  await page.waitForSelector(
    '#stage[data-shore="' + start + '"]:is([data-rite], :has([data-shore-model="vale"]))',
    { state: "attached" },
  );
  await settleHand(page);
  await capture("start");
  for (const target of stops) {
    const before = await read();
    assert(
      legalActions(before).some((a) => a.kind === "move" && a.target === target),
      target,
    );
    await clearSelection(page);
    await selectCard(page, target, { touch });
    await page.waitForSelector('#stage[data-shore-target="' + target + '"]');
    await readyActionButton(page, "move").click();
    const walking = page.locator('#stage[data-shore-walking][data-shore="' + target + '"]');
    await page.waitForFunction((place) => window.walksSeen.some((walk) => walk.place === place), target);
    assert.deepEqual(
      await page.evaluate((place) => window.walksSeen.find((walk) => walk.place === place), target),
      { place: target, veils: 1, handAway: true, canvas: true },
    );
    await page.waitForTimeout(2480);
    await capture("cross-" + target);
    await walking.waitFor({ state: "detached" });
    await page.waitForSelector("body[data-hand-away]", { state: "detached" });
    await settleHand(page);
    const after = await read();
    assert.equal(after.turn, before.turn + 1);
    assert.equal(after.actors.vale.place, target);
    assert.equal(
      await page
        .locator('#stage[data-shore="' + target + '"] #shore-canvas')
        .evaluate((c) => c.getContext("webgl2").getError()),
      0,
    );
    assert.equal(await page.locator("#hand [data-portrait-missing]").count(), 0);
    await capture("arrive-" + target);
    console.log(before.actors.vale.place, "to", target, width, after.turn);
  }
  await page.close();
}

try {
  if (output) await mkdir(output, { recursive: true });
  await journey("ruby-high-homeroom", ["ruby-high-library", "ruby-high-homeroom"]);
  await journey("ruby-high-courtyard", ["ruby-high-greenhouse", "ruby-high-courtyard"], 390);
  await journey("elysium-void-001", ["elysium-void-002"]);
  await journey("greek-piraeus", ["greek-road-athens-piraeus"]);
  await journey("greek-polynices-hollow", ["greek-battlefield"]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
