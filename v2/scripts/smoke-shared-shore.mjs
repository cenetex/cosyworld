import assert from "node:assert/strict";
import { chromium } from "playwright";
import { humanAvatarIds } from "../card-game/human-cast.mjs";
import { createServer } from "../card-game/serve.mjs";
import { dispatchShared } from "../card-game/shared-world.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { readyActionButton, selectCard, settleHand } from "./card-browser-helpers.mjs";
import { measureCast } from "./shore-pixels.mjs";

async function check(browser, origin, actor, motion, touch) {
  const players = [actor, actor === "vale" ? "mara" : "vale"];
  const occupied = humanAvatarIds.map((id) => Number(players.includes(id)));
  let { world } = dispatchShared({
    op: "create",
    save: encodeSave(createWorld({ seed: 31 })),
  });
  for (const id of players) world.actors[id].place = "pond";
  world.items.lamp.holder = actor;
  const dispatch = (op, options) =>
    dispatchShared({ world, actor, claimed: players, present: players, op, ...options });
  world = dispatch("hold", { choice: { item: null, revision: world.revision } }).world;
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 960, height: 680 },
    reducedMotion: "reduce",
    hasTouch: touch,
  });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const born = Date.now();
  page.on("console", (m) => { if (m.type() !== "log") console.log("[diag console]", actor, Date.now() - born, m.type(), m.text().slice(0, 400)); });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 1000 });
  await cdp.send("Profiler.start");
  try {
    await page.addInitScript(
      ({ actor, seen }) => {
        const context = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, options) {
          return context.call(
            this,
            type,
            this.id === "shore-canvas" && type === "webgl2"
              ? { ...options, preserveDrawingBuffer: true }
              : options,
          );
        };
        localStorage.setItem(
          "cosyworld.reflected-shore.v1.shared.shore-test." + actor + ".seen",
          JSON.stringify(seen),
        );
        localStorage.setItem("cosyworld.dialogue.sound", "off");
        localStorage.setItem("cosyworld.room-music", JSON.stringify({ enabled: false }));
      },
      {
        actor,
        seen: [
          ...Object.keys(world.actors),
          ...Object.keys(world.items),
          ...Object.keys(world.locations),
        ],
      },
    );
    await page.route("**/auth/account", (route) =>
      route.fulfill({
        json: { authenticated: true, user_id: "smoke-user", account_revision: 0 },
      }),
    );
    await page.route("**/card-game/shared/worlds/shore-test{,/command}", async (route) => {
      const req = route.request();
      const command = req.method() === "POST" && req.postDataJSON();
      if (command?.op === "play" || command?.op === "hold") {
        const field = command.op === "hold" ? "choice" : "action";
        const result = dispatch(command.op, { [field]: command.action });
        if (!result.ok) return route.fulfill({ status: 409, json: result });
        world = result.world;
      }
      return route.fulfill({
        json: {
          ...dispatch("view"),
          id: "shore-test",
          actor,
          now: Date.now(),
          claimed: occupied,
          present: occupied,
          history: [],
          queue: [],
        },
      });
    });
    await page.goto(origin + "/?world=shore-test&shore=3d");
    const gpu = page.locator('#shore-canvas[data-terrain="reflected-shore"]');
    const model = (id) =>
      page.locator(`#cast [data-avatar="${id}"][data-grounded][data-shore-model="${id}"]`);
    const figure = model(actor);
    await gpu.waitFor();
    for (const id of players) await model(id).waitFor();
    const differences = await gpu.evaluate(measureCast);
    for (const id of players) {
      const rendered = differences.find((entry) => entry.id === id);
      assert(rendered?.body > 300, id + " draws a visible body in the shared canvas");
      assert(rendered.reflection > 100, id + " reflects at the Pond");
      assert.equal(
        await model(id)
          .locator(".portrait-body > img")
          .first()
          .evaluate((img) => getComputedStyle(img).opacity),
        "0",
        id + " hides its flat portrait",
      );
    }
    if (motion) await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const target of ["station", "pond"]) {
      await settleHand(page);
      const before = world.turn;
      if (target === "pond") await selectCard(page, "lamp", { touch });
      await selectCard(page, target, { touch });
      const travel = readyActionButton(page, "move");
      await travel.waitFor();
      await page.locator('#stage[data-shore-target="' + target + '"]').waitFor();
      await travel.click();
      if (motion) {
        await page
          .locator(
            '#stage[data-shore-walking] [data-shore-model="' + actor + '"][data-traversing]',
          )
          .waitFor();
      }
      await page
        .locator('#stage[data-shore="' + target + '"]:not([data-shore-walking])')
        .waitFor();
      await figure.waitFor();
      assert.equal(world.actors[actor].place, target);
      assert.equal(world.turn, before + 1);
      assert.equal(world.actors[actor].heldItem === "lamp", target === "pond");
      assert.equal(world.actors[players[1]].place, "pond");
      if (target === "pond") await model(players[1]).waitFor();
      assert.equal(
        await figure.locator("canvas.greek-model, canvas[data-shore-actor]").count(),
        0,
      );
    }
    assert.deepEqual(errors, []);
    console.log(actor, "completed both Shore moves", { motion, touch });
  } catch (error) {
    const { profile } = await cdp.send("Profiler.stop");
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const self = new Map();
    profile.samples.forEach((id, i) => {
      const f = byId.get(id).callFrame;
      const key = f.functionName + " " + f.url.split("/").slice(-2).join("/") + ":" + (f.lineNumber + 1);
      self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
    });
    console.log("[diag profile]", actor, "ms", Math.round([...self.values()].reduce((a, b) => a + b, 0)), "since start", Date.now() - born);
    for (const [k, t] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log("[diag self]", Math.round(t), k);
    throw error;
  } finally {
    await page.close();
  }
}

const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({
    args:
      process.platform === "darwin"
        ? ["--use-angle=metal", "--enable-gpu"]
        : ["--enable-unsafe-swiftshader"],
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  for (const actor of humanAvatarIds) {
    const motion = actor === "mara" || actor === "ada";
    await check(browser, origin, actor, motion, ["ada", "nell", "rue"].includes(actor));
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
