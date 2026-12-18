import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { LANDING, FARE, FAR_BANK, AETHER_DOOR } from "../card-game/world/aether.mjs";
import { readyActionButton, revealOpening, selectCard } from "./card-browser-helpers.mjs";

const world = createWorld({ opening: false, seed: 17, packScopes: { "greek-drama": "full" } });
world.actors.vale.place = LANDING;
world.actors.vale.visited.push(LANDING);
world.items[FARE].holder = "vale";
world.opened = { [LANDING]: ["vale"] };

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader"],
});
try {
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    const touch = width < 700;
    const page = await browser.newPage({
      viewport: { width, height }, hasTouch: touch, reducedMotion: touch ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const born = Date.now();
    page.on("console", m => { if (m.type() !== "log") console.log("[diag console]", width, Date.now() - born, m.type(), m.text().slice(0, 400)); });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 1000 });
    await cdp.send("Profiler.start");
    async function report(label) {
      const { profile } = await cdp.send("Profiler.stop");
      const self = new Map();
      const dt = profile.timeDeltas;
      const byId = new Map(profile.nodes.map(n => [n.id, n]));
      const ms = new Map();
      profile.samples.forEach((id, i) => ms.set(id, (ms.get(id) ?? 0) + (dt[i] ?? 0) / 1000));
      for (const [id, t] of ms) {
        const f = byId.get(id).callFrame;
        const key = f.functionName + " " + f.url.split("/").slice(-2).join("/") + ":" + (f.lineNumber + 1);
        self.set(key, (self.get(key) ?? 0) + t);
      }
      const total = [...self.values()].reduce((a, b) => a + b, 0);
      console.log("[diag profile]", label, width, "total ms", Math.round(total));
      for (const [k, t] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log("[diag self]", Math.round(t), k);
      const info = await page.evaluate(() => {
        const st = document.getElementById("stage"), cv = document.getElementById("shore-canvas");
        return { stage: Object.assign({}, st?.dataset), hidden: cv?.hidden, terrain: cv?.dataset.terrain, w: cv?.width, h: cv?.height };
      }).catch(e => "evaluate failed " + e.message);
      console.log("[diag state]", label, width, JSON.stringify(info).slice(0, 1500));
      await cdp.send("Profiler.start");
    }
    async function checkScene(id) {
      await revealOpening(page);
      const canvas = page.locator('#stage[data-shore="' + id + '"] #shore-canvas');
      const t0 = Date.now();
      try {
        await canvas.waitFor({ state: "visible", timeout: 60000 });
      } catch (error) {
        await report("timeout " + id);
        throw error;
      }
      console.log("[diag scene]", width, id, Date.now() - t0, "ms");
      await report("scene " + id);
      if (process.env.OUTPUT) {
        await mkdir(process.env.OUTPUT, { recursive: true });
        await page.waitForTimeout(900);
        await page.screenshot({ path: process.env.OUTPUT + "/" + width + "-" + id + ".png" });
      }
    }
    page.setDefaultTimeout(12000);
    const table = "ferry-" + width;
    const key = "cosyworld.reflected-shore.v1." + table;
    await page.addInitScript(([key, save]) => {
      localStorage.setItem(key, save);
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, [key, encodeSave(world)]);
    await page.route("**/card-game/text", route => route.fulfill({ status: 400, json: {} }));
    await page.goto(`http://127.0.0.1:${server.address().port}/?table=${table}`);
    await checkScene(LANDING);
    await selectCard(page, FAR_BANK, { touch });
    const cross = readyActionButton(page, "expedition");
    const fare = page.locator("#action-beat").getByRole("group", { name: "Underworld ferry" });
    await fare.waitFor();
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.match(await page.locator(".action-beat-note").innerText(), /spends the Obols.*free/);
    await page.keyboard.press("Escape");
    await fare.waitFor({ state: "hidden" });
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    assert.equal((await saved()).items[FARE].holder, "vale");
    await selectCard(page, FAR_BANK, { touch });
    await cross.click();
    await page.waitForFunction(([key, bank]) =>
      JSON.parse(localStorage.getItem(key)).actors.vale.place === bank, [key, FAR_BANK]);
    assert.notEqual((await saved()).items[FARE].holder, "vale");
    await checkScene(FAR_BANK);
    async function travel(target) {
      await selectCard(page, target, { touch });
      await cross.click();
      await page.waitForFunction(([key, id]) =>
        JSON.parse(localStorage.getItem(key)).actors.vale.place === id, [key, target]);
      await checkScene(target);
    }
    await travel(AETHER_DOOR);
    const fields = (await saved()).wilderness.active.vale.stops.slice(1).map(stop => stop.room);
    assert.deepEqual(fields.toSorted(), ["greek-aether-asphodel", "greek-aether-reeds"]);
    for (const id of fields) await travel(id);
    await travel(FAR_BANK);
    await travel(LANDING);
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Underworld ferry passed at", width);
  }
} finally {
  await browser.close();
  server.close();
}
