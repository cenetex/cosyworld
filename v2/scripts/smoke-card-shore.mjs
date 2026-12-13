import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { availableCards } from "../card-game/cards.mjs";
import {
  createWorld,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "../card-game/world.mjs";
import {
  clearSelection,
  closeSettings,
  openSettings,
  pressSetting,
  readyActionButton,
  revealOpening,
  selectCard,
  settleHand,
} from "./card-browser-helpers.mjs";

const world = createWorld({ seed: 23, opening: true });
holdChoice(world, "vale", { item: null, revision: world.revision });
const pond = play(
  world,
  legalActions(world).find((a) => a.kind === "move" && a.target === "pond"),
).state;
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port + "/?table=shoretest";
const key = "cosyworld.reflected-shore.v1.shoretest";
const errors = [];
let browser;
async function scene(
  save = pond,
  seen = [
    ...availableCards(save),
    "pond",
    "attic",
    "station",
    "behind-station",
    "moth",
    "keeper",
    "lamp",
  ],
) {
  const page = await browser.newPage({
    viewport: { width: 960, height: 680 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    ({ key, save, seen }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, save);
        localStorage.setItem(key + ".seen", JSON.stringify(seen));
      }
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: false, volume: 0 }),
      );
    },
    { key, save: encodeSave(save), seen },
  );
  return page;
}
async function toggle(page) {
  await openSettings(page);
  await pressSetting(page, "shore3d");
  await page.locator("#setting-shore3d").waitFor({ state: "hidden" });
  await closeSettings(page);
}
try {
  browser = await chromium.launch({
    args:
      process.platform === "darwin"
        ? ["--use-angle=metal", "--enable-gpu"]
        : ["--enable-unsafe-swiftshader"],
  });
  const page = await scene();
  let loads = 0;
  page.on("request", (req) => {
    if (/shore-gpu\.wasm|vale\.glb/u.test(req.url())) loads++;
  });
  await page.goto(url);
  await page.locator("#hand .card").first().waitFor();
  await revealOpening(page);
  const stage = page.locator("#stage"),
    gpu = page.locator("#shore-canvas");
  const model = page.locator('[data-shore-model="vale"] canvas');
  const pip = page.locator('[data-shore-model="moth"] canvas');
  const keeper = page.locator('[data-shore-model="keeper"] canvas');
  const save = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const initial = await save();
  assert.equal(loads, 0);
  await toggle(page);
  await model.waitFor();
  await pip.waitFor();
  assert.equal(await keeper.count(), 0);
  assert(
    await pip.evaluate(
      (canvas) =>
        Math.abs(
          canvas.width / canvas.height -
            canvas.clientWidth / canvas.clientHeight,
        ) < 0.01,
    ),
    "Pip uses his full wingspan on the first still frame",
  );
  assert.equal(await stage.getAttribute("data-shore"), "pond");
  assert.equal(loads, 2);
  assert.equal(
    await gpu.evaluate((canvas) => {
      const gl = canvas.getContext("webgl2");
      const pixel = new Uint8Array(4);
      gl.readPixels(
        canvas.width >> 1,
        canvas.height >> 1,
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixel,
      );
      return pixel[0] + pixel[1] + pixel[2] > 0;
    }),
    true,
  );
  for (const attr of [
    "data-combat",
    "data-sleep",
    "data-blind",
    "data-place-covered",
  ]) {
    const previous = await stage.getAttribute(attr);
    await stage.evaluate((el, a) => el.setAttribute(a, "true"), attr);
    assert.equal(await gpu.isVisible(), attr === "data-combat", attr);
    assert.equal(await model.isVisible(), attr === "data-combat", attr);
    assert.equal(
      await stage
        .locator("[data-shore-model] .portrait-body > img")
        .first()
        .evaluate((el) => getComputedStyle(el).opacity),
      attr === "data-combat" ? "0" : "1",
      attr,
    );
    await stage.evaluate(
      (el, [a, v]) =>
        v === null ? el.removeAttribute(a) : el.setAttribute(a, v),
      [attr, previous],
    );
  }
  assert.equal(await model.isVisible(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(
    () => document.getElementById("shore-canvas").width <= 390,
  );
  assert.equal(await model.isVisible(), true);
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const top = document.querySelector(".dialogue").getBoundingClientRect().top;
      const pieces = [...document.querySelectorAll("[data-shore-actor]")];
      return pieces.length === 2 && pieces.every((el) => {
        const box = el.getBoundingClientRect();
        return box.height > 0 && box.top >= 0 && box.bottom <= top;
      });
    });
  }
  await page.setViewportSize({ width: 960, height: 680 });
  await toggle(page);
  assert.equal(await gpu.isVisible(), false);
  assert.equal(await model.count(), 0);
  assert.equal((await save()).revision, initial.revision);
  await toggle(page);
  await model.waitFor();
  assert.equal(loads, 2);
  await page.reload();
  await model.waitFor();
  console.log(
    "Settings, persistence, fallback artwork and phone layout passed.",
  );
  for (const target of ["station", "behind-station", "station", "pond"]) {
    await revealOpening(page);
    await clearSelection(page);
    if (target === "pond") await selectCard(page, "lamp");
    await selectCard(page, target);
    const move = readyActionButton(page, "move");
    await move.waitFor();
    assert.equal(await stage.getAttribute("data-shore-target"), target);
    await move.click();
    await page.waitForFunction(
      (place) => document.querySelector("#stage").dataset.shore === place,
      target,
    );
    assert.equal(await stage.getAttribute("data-shore-walking"), null);
    assert.equal((await save()).actors.vale.place, target);
    if (target === "station") {
      await keeper.waitFor();
      await pip.waitFor();
    }
    if (target === "behind-station") assert.equal(await keeper.count(), 0);
  }
  assert.equal(await stage.getAttribute("data-portable-light"), "true");
  assert.equal((await save()).turn, initial.turn + 4);
  await page.close();
  console.log(
    "Four legal moves under reduced motion and the Lamp return passed.",
  );
  async function marks(tab) {
    return tab.locator("#cast [data-shore-model] canvas[data-shore-actor]").evaluateAll(
      (canvases) => canvases.map((el)=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [el.dataset.shoreActor,...[x,y,width,height].map(Math.round)];
      }),
    );
  }
  const walk = await scene();
  await walk.setViewportSize({width:390,height:844});
  await walk.emulateMedia({reducedMotion:"no-preference"});
  await walk.goto(url + "&shore=3d");
  await walk.locator('[data-shore-model="moth"]').waitFor();
  await revealOpening(walk);
  await clearSelection(walk);
  await walk.locator('[data-shore-model="vale"]').waitFor();
  for (const [width,height] of [[1280,760],[390,844]]) {
    await walk.setViewportSize({width,height});
    await walk.waitForFunction(() => {
      const canvas = document.getElementById("shore-canvas");
      return Math.abs(canvas.width/canvas.height - innerWidth/innerHeight) < .005;
    });
    await settleHand(walk);
    const before=await marks(walk);
    assert.equal(before.length,2);
    await selectCard(walk,"station");
    await readyActionButton(walk,"move").waitFor();
    await settleHand(walk);
    assert.deepEqual(await marks(walk),before,"Selecting a route must keep the cast planted");
    if (width===1280) await clearSelection(walk);
  }
  await readyActionButton(walk,"move").click();
  await walk.locator('[data-traversing="moth"]').waitFor();
  assert.equal(await walk.locator("body").getAttribute("data-hand-away"), "true");
  await walk.waitForFunction(() => {
    const stage = document.querySelector("#stage");
    const walkers = [...stage.querySelectorAll("[data-traversing] canvas[data-shore-actor]")];
    if(walkers.length !== 2) return false;
    const [vale,pip] = ["vale","moth"].map(id=>
      walkers.find(el=>el.dataset.shoreActor===id).getBoundingClientRect());
    return vale.x+vale.width/2 > pip.x+pip.width/2+35 &&
      walkers.every(el=>{
        const box=el.getBoundingClientRect();
        return getComputedStyle(el).visibility==="visible" &&
          box.left+box.width/2 > 60 && box.right-box.width/2 < innerWidth-50 &&
          box.height>80 && box.height<190;
      });
  });
  await walk.locator("#stage[data-shore-walking]").waitFor({state:"detached"});
  assert.equal(await walk.locator("[data-traversing]").count(),0);
  await walk.locator('[data-shore-model="keeper"]').waitFor();
  const landed=await marks(walk);
  await settleHand(walk);
  assert.deepEqual(await marks(walk),landed,"Returning the hand must preserve the landing marks");
  await walk.waitForSelector("body[data-hand-away]",{state:"detached"});
  await walk.close();
  console.log("Pip and Vale followed the bank together in portrait.");
  const battle = await scene();
  await battle.goto(url + "&shore=3d");
  await battle.locator('[data-shore-model="moth"]').waitFor();
  await battle.evaluate(() => {
    const stage = document.querySelector("#stage");
    const samples = window.standoffSamples = [];
    stage.addEventListener("standoff", ({ detail }) => {
      if (detail?.beat.kind !== "attack") return;
      const { phase, beat: { actorId, targetId } } = detail;
      const chest = (id) => {
        const canvas = stage.querySelector(`[data-shore-actor="${id}"]`);
        const gl = canvas.getContext("webgl2");
        const program = gl.getParameter(gl.CURRENT_PROGRAM);
        const joint = id === "vale" ? 5 : 2;
        const bone = gl.getUniformLocation(program, `bones[${joint}]`);
        return Array.from(gl.getUniform(program, bone));
      };
      queueMicrotask(() => samples.push({
        actorId, phase, actor: chest(actorId), target: chest(targetId),
      }));
    });
  });
  await revealOpening(battle);
  await clearSelection(battle);
  await selectCard(battle, "moth");
  await selectCard(battle, "cloth");
  await readyActionButton(battle, "ask").click();
  await settleHand(battle);
  await clearSelection(battle);
  await selectCard(battle, "cloth");
  await readyActionButton(battle, "threaten").click();
  const fight = battle.locator("#stage[data-combat][data-recede]");
  await fight.locator("#combat-caption:not([hidden])").waitFor();
  const scenery = fight.locator("#shore-canvas");
  assert.equal(await scenery.isVisible(), true);
  assert.equal(
    await scenery.evaluate((el) => getComputedStyle(el).opacity),
    "0.45",
  );
  assert.equal(
    await fight.locator("#backdrop").evaluate((el) => getComputedStyle(el).opacity),
    "0",
  );
  assert.equal(await fight.locator("[data-shore-actor]:visible").count(), 2);
  await settleHand(battle);
  await battle.keyboard.press("Escape");
  await selectCard(battle, "moth");
  await readyActionButton(battle, "attack").click();
  await settleHand(battle);
  await battle.waitForFunction(() => window.standoffSamples.some(
    (s) => s.actorId === "vale" && s.phase === "impact",
  ));
  await battle.locator("#stage[data-combat]").waitFor({ state: "detached" });
  await battle.locator('#stage[data-shore="pond"][data-recede]').waitFor();
  const after = await battle.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    key,
  );
  assert.equal(after.turn, initial.turn + 3);
  assert.equal(after.standoffs.length, 1);
  const samples = await battle.evaluate(() => window.standoffSamples);
  for (const id of ["vale", "moth"]) {
    const phase = (name) => samples.find((s) => s.actorId === id && s.phase === name);
    assert.notDeepEqual(phase("telegraph").actor, phase("strike").actor, id + " strikes");
    assert.notDeepEqual(phase("strike").target, phase("impact").target, id + " causes recoil");
  }
  await battle.close();
  console.log("Pond standoff, skinned attack and recoil, and persistent 3D scenery passed.");
  const covered = await scene(pond, ["vale", "lamp", "attic"]);
  await covered.addInitScript(
    (key) => localStorage.setItem(key + ".seen.covered", '["pond"]'),
    key,
  );
  await covered.goto(url + "&shore=3d");
  await covered.locator("#hand .card").first().waitFor();
  assert.equal(
    await covered.locator("#stage").getAttribute("data-place-covered"),
    "true",
  );
  assert.equal(await covered.locator("#shore-canvas").isVisible(), false);
  await covered.close();
  const failed = await scene();
  await failed.route("**/shore-gpu.wasm", (route) => route.abort());
  await failed.goto(url + "&shore=3d");
  await failed.waitForFunction(() =>
    document.querySelector("#shore-status").textContent.includes("retry"),
  );
  assert.equal(await failed.locator("#shore-canvas").isVisible(), false);
  assert.equal(await failed.locator("#backdrop").isVisible(), true);
  await failed.unroute("**/shore-gpu.wasm");
  await toggle(failed);
  await failed.locator('[data-shore-model="vale"]').waitFor();
  assert.deepEqual(errors, []);
  console.log("Covered Pond, unavailable Wasm and retry passed.");
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
