import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";

const world = createWorld({ seed: 41 });
Object.assign(world.actors.vale, {
  curse: { fate: "raving", by: "greek-rhapsode", turn: 0, landed: 0 },
  doom: { by: "greek-tiresias", turn: 0, tier: 0, want: true },
  fateCards: { raving: 0, death: 0 },
});
const save = encodeSave(world);
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const page = await browser.newPage({ viewport });
    const table = `fates-${viewport.width}`;
    await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
      key: `cosyworld.reflected-shore.v1.${table}`, save,
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=${table}`);
    const tray = page.getByRole("group", { name: "Permanent Fate cards" });
    await tray.getByRole("img", { name: "Raving" }).waitFor();
    const rectangles = await tray.locator("img").evaluateAll(async (images) =>
      Promise.all(images.map(async (image) => {
        await image.decode();
        const { x, right, width, height } = image.getBoundingClientRect();
        return { name: image.alt, x, right, width, height, fixed: !image.draggable };
      })),
    );
    assert.deepEqual(rectangles.map(({ name }) => name), ["Death", "Raving"]);
    for (const card of rectangles) {
      assert(card.fixed && card.x >= 0 && card.right <= viewport.width);
      assert(card.width > 0 && card.height / card.width > 4);
    }
    assert(rectangles[0].right <= rectangles[1].x);
    assert.equal(await page.locator(".fate-arriving").count(), 0);
    assert.equal(await page.locator("#fate-announcement").textContent(), "");
    assert.equal(await tray.getByRole("button").count(), 0);
    console.log(`${viewport.width}px: saved Fate cards visible, face-up, inert and quiet`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
