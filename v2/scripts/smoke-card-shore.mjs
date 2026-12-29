import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";
import { combatRange, strikeStep } from "../card-game/shore-combat.mjs";
import { checkTerrainBatches } from "./smoke-shore-batches.mjs";
import { measureCast } from "./shore-pixels.mjs";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import { scenes } from "../card-game/shore-scenes.mjs";
import { TAP_GUARD_MS } from "../card-game/card-travel.mjs";
import { wideFrame } from "../card-game/realms/pond-camera.mjs";
import { actorHeight, groupClose, projectFoot, shoreFloor } from "../card-game/shore-route.mjs";
import { availableCards } from "../card-game/cards.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "../card-game/world.mjs";
import {
  choosePersonCard,
  clearSelection,
  closeSettings,
  openSettings,
  pressSetting,
  finishActionCaption,
  playReadyAction,
  readyActionButton,
  revealOpening,
  revealCard,
  selectCard,
  settleHand,
} from "./card-browser-helpers.mjs";

import { createLandingWorld } from "../card-game/pack-landing.mjs";
import { packDefinition } from "../card-game/pack-registry.mjs";
import { ismeneOpening } from "../shore/ismene.mjs";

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
const softwareGpu = Boolean(process.env.SHORE_SOFTWARE_GPU || (process.env.CI && process.platform === "linux"));
const patience = softwareGpu ? 90000 : 20000;
const stillMs = softwareGpu ? 1500 : 180;
const guard = "greek-guard", wine = "greek-wine-skin";
let browser;
function canvasFitsViewport() {
  const canvas = document.getElementById("shore-canvas");
  return canvas?.width > 0 && canvas.height > 0 &&
    Math.abs(canvas.width / canvas.height - innerWidth / innerHeight) < 0.005;
}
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
    "oil",
    "bell",
    "elysium-wayfinder",
  ],
  light = false,
) {
  const page = await browser.newPage({
    viewport: { width: 960, height: 680 },
    deviceScaleFactor: softwareGpu ? 0.4 : 1,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(patience);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    ({ key, save, seen, light }) => {
      if (light) Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 2 });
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
      window.shoreStrokes = 0;
      const api = WebGL2RenderingContext.prototype;
      const draw = api.drawElements;
      api.drawElements = function (...args) {
        if (this.canvas.id === "shore-canvas" && args[0] === this.TRIANGLE_STRIP)
          window.shoreStrokes++;
        return draw.apply(this, args);
      };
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
    { key, save: encodeSave(save), seen, light },
  );
  return page;
}
async function toggle(page) {
  await openSettings(page);
  await pressSetting(page, "shore3d");
  await page.locator("#setting-shore3d").waitFor({ state: "hidden" });
  await closeSettings(page);
}
async function pondTable() {
  const page = await scene(undefined, undefined, softwareGpu);
  await page.goto(url);
  await page.locator("#hand .card").first().waitFor();
  await revealOpening(page);
  const [vale, pip, keeper] = ["vale", "moth", "keeper"].map(id => page.locator(`[data-shore-model="${id}"]`));
  await vale.waitFor();
  await pip.waitFor();
  const save = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  return { page, vale, pip, keeper, save, stage: page.locator("#stage"), gpu: page.locator("#shore-canvas") };
}
async function station() {
  await checkTerrainBatches(browser, url);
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
  const model = page.locator('[data-shore-model="vale"]');
  const pip = page.locator('[data-shore-model="moth"]');
  const keeper = page.locator('[data-shore-model="keeper"]');
  const save = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  const initial = await save();
  assert.equal(await page.locator("#shore-toggle").getAttribute("aria-pressed"), "true");
  await model.waitFor();
  await pip.waitFor();
  assert(await page.evaluate(() => window.shoreStrokes > 0), "surface ink in the shared scene");
  assert.equal(await stage.locator(".greek-model").count(), 0);
  assert.equal(await keeper.count(), 0);
  assert.equal(await stage.locator("canvas[data-shore-actor]").count(),0);
  await page.waitForSelector('#shore-canvas[data-terrain="reflected-shore"]');
  const differences = await gpu.evaluate(measureCast);
  console.log("Changed pixels in the shared scene",differences);
  assert.equal(differences.length,2);
  for(const {id,body,reflection} of differences){
    assert(body>300,id+" has a visible body");
    assert(reflection>100,id+" reflects below the waterline");
  }
  assert.equal(await stage.getAttribute("data-shore"), "pond");
  assert.equal(await stage.locator("[data-ink-pond]").count(), 0, "only the travelling Pond camera is mounted");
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
    if(attr==="data-combat")await model.locator("canvas").waitFor();
    else assert.equal(await model.locator("canvas").count(),0,attr);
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
    await model.waitFor();
  }
  assert.equal(await model.isVisible(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(canvasFitsViewport);
  assert(await gpu.evaluate((canvas) => canvas.width <= 390));
  assert.equal(await model.isVisible(), true);
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const top = document.querySelector(".dialogue").getBoundingClientRect().top;
      const pieces = [...document.querySelectorAll("[data-shore-model]")];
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
  assert.equal(await page.locator("#shore-toggle").isEnabled(), true);
  assert.equal(await page.locator("#shore-toggle").getAttribute("aria-pressed"), "true");
  assert.equal((await save()).revision, initial.revision);
  console.log(
    "Settings, persistence, fallback artwork and phone layout passed.",
  );
  await page.close();
}
async function figureTap() {
  const { page, pip, save } = await pondTable();
  await settleHand(page);
  await selectCard(page, "lamp");
  const lit = await save();
  assert.equal(lit.items.lamp.lit, true);
  await page.reload();
  await pip.waitFor();
  await settleHand(page);
  const body = await pip.boundingBox();
  await page.mouse.click(body.x + body.width / 2, body.y + body.height * .36);
  await page.locator('#hand [data-card="moth"][aria-pressed="true"]').waitFor();
  assert.deepEqual(await save(), lit);
  await page.close();
}
async function moves() {
  const { page, vale, pip, keeper, save, stage, gpu } = await pondTable();
  const initial = await save();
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
    await page.waitForSelector(`#stage[data-shore="${target}"] #shore-canvas[data-terrain="reflected-shore"]`);
    assert.equal((await save()).actors.vale.place, target);
    if (target === "station") {
      await keeper.waitFor();
      await pip.waitFor();
      await vale.waitFor();
      const station = await gpu.evaluate(measureCast);
      console.log("Station paint", station);
      assert.deepEqual(station.map(actor => actor.id).sort(), ["keeper","moth","vale"]);
      for (const {id,body,pigment} of station)
        assert(body > 300 && pigment > body * .15, id + " retains painted colour under the ink");
    }
    if (target === "behind-station") assert.equal(await keeper.count(), 0);
  }
  assert.equal(await stage.getAttribute("data-portable-light"), "true");
  assert.equal((await save()).turn, initial.turn + 4);
  await page.close();
  console.log(
    "Four legal moves under reduced motion and the Lamp return passed.",
  );
}
const framing = {
  async marks(tab) {
    return tab.locator("#cast [data-shore-model]").evaluateAll(
      (figures) => figures.map((el)=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [el.dataset.shoreModel,...[x,y,width,height].map(Math.round)];
      }),
    );
  },
  async settledMarks(tab, frames = 1) {
    await tab.waitForFunction(({ frames, stillMs }) => {
      const sample = () => {
        const dock = document.querySelector(".play-dock");
        if (!dock || document.querySelector("#stage[data-shot-queued]") || document.body.dataset.handAway === "true" || dock.dataset.covered === "true")
          return null;
        const { top, bottom, height } = dock.getBoundingClientRect();
        if (!height || bottom > innerHeight + 1 || top >= innerHeight) return null;
        const cast = [...document.querySelectorAll("#cast [data-shore-model]")];
        if (!cast.length) return null;
        return JSON.stringify([top, bottom, document.querySelector("#stage").dataset.cardShot,
          ...cast.map(el => {
            const box = el.getBoundingClientRect();
            return [el.dataset.shoreModel, box.x, box.y, box.width, box.height];
          })]);
      };
      const current = sample(), previous = window.shoreSmokeMarks;
      if (!current || current !== previous?.value) {
        window.shoreSmokeMarks = { value: current, since: performance.now(), frames: 0 };
        return false;
      }
      if (++previous.frames < frames || performance.now() - previous.since < stillMs) return false;
      delete window.shoreSmokeMarks;
      return true;
    }, { frames, stillMs }, { polling: "raf", timeout: patience });
    return this.marks(tab);
  }
};
async function crossings() {
  const walk = await scene();
  await walk.clock.install();
  await walk.setViewportSize({width:390,height:844});
  await walk.emulateMedia({reducedMotion:"no-preference"});
  await walk.goto(url + "&shore=3d");
  await walk.locator('[data-shore-model="moth"]').waitFor();
  await revealOpening(walk);
  await clearSelection(walk);
  await walk.locator('[data-shore-model="vale"]').waitFor();
  async function pondMarks(width, height, where = "pond", ids = ["vale", "moth"]) {
    await walk.waitForFunction(() => !document.querySelector(".play-dock").getAnimations({ subtree: true })
      .some(a => a.transitionProperty === "height" && a.playState === "running"));
    const top = await walk.locator(".play-dock").evaluate(el => el.getBoundingClientRect().top);
    const floor = Math.max(.5, Math.min(shoreFloor(height), top / height - .03));
    const site = scenes.get(where);
    const base = wideFrame(site.region.camera(site, width, height, floor),
      site.region.mark("vale", site.leg, site.u).y, width, height);
    const mark = id => site.region.mark(id, site.leg, site.u, groupClose(width, height, floor));
    const camera = [...base.slice(0, 4), base[4] ?? 1];
    const expected = ids.map(id => {
      const foot = projectFoot(mark(id), camera, width, height, floor);
      return { id, x: foot.left, y: foot.top, h: foot.pixels * actorHeight(id) / .815 };
    });
    await walk.waitForFunction(targets => targets.every(({ id, x, y, h }) => {
      const box = document.querySelector('#cast [data-shore-model="' + id + '"]')?.getBoundingClientRect();
      return box && Math.abs(box.height - h) < 2 && Math.abs(box.x + box.width / 2 - x) < 2 &&
        Math.abs(box.y + .88 * box.height - y) < 2;
    }), expected);
    return framing.marks(walk);
  }
  for (const [width,height] of [[1280,760],[390,844]]) {
    await walk.setViewportSize({width,height});
    await walk.waitForFunction(canvasFitsViewport);
    await settleHand(walk);
    const before = await pondMarks(width, height);
    assert.equal(before.length,2);
    await selectCard(walk,"station");
    await readyActionButton(walk,"move").waitFor();
    await settleHand(walk);
    await walk.waitForSelector('#stage[data-card-shot="vista"]');
    const held = await framing.settledMarks(walk);
    assert.equal(held.length, before.length);
    for (const [i, mark] of held.entries()) {
      assert.equal(mark[0], before[i][0]);
      assert(mark.slice(1).every((n, j) => Math.abs(n - before[i][j + 1]) <= 4), "Choosing a route holds the shot");
    }
    assert.equal(await walk.locator("[data-traversing]").count(), 0);
    if (width===1280) {
      await clearSelection(walk);
      const folded = await pondMarks(width, height);
      assert.deepEqual(folded.map(a => a[0]), before.map(a => a[0]));
      for (const [i, mark] of folded.entries())
        assert(mark.slice(1).every((n, j) => Math.abs(n - before[i][j + 1]) <= 4),
          "Folding the hand restores the original marks");
    }
  }
  // Sample the same moving frame for both avatars and the surrounding UI.
  const crossing = await stepUntil(walk, "move", () => {
    const walkers = [...document.querySelectorAll("#stage [data-traversing][data-shore-model]")];
    if (walkers.length !== 2) return false;
    const [vale, pip] = ["vale", "moth"].map(id =>
      walkers.find(el => el.dataset.shoreModel === id && el.dataset.traversing === id)?.getBoundingClientRect());
    if (!vale || !pip || vale.x + vale.width / 2 <= pip.x + pip.width / 2 + 35) return false;
    if (!walkers.every(el => {
      const box = el.getBoundingClientRect(), center = box.left + box.width / 2;
      return getComputedStyle(el).visibility === "visible" && center > 60 &&
        center < innerWidth - 50 && box.height > 80 && box.height < innerHeight * .3;
    })) return false;
    const visible = selector => {
      const el = document.querySelector(selector), box = el.getBoundingClientRect();
      return getComputedStyle(el).visibility === "visible" && box.width > 0 && box.height > 0;
    };
    return { travel: visible("#travel-name"), shots: document.querySelectorAll("[data-shore-shot]").length,
      dialogue: visible(".dialogue"), away: document.body.dataset.handAway };
  });
  assert.deepEqual(crossing, { travel: true, shots: 0, dialogue: false, away: "true" });
  await walk.locator("#stage[data-shore-walking]").waitFor({state:"detached"});
  assert.equal(await walk.locator("[data-traversing]").count(),0);
  await walk.locator('[data-shore-model="keeper"]').waitFor();
  await walk.waitForSelector('#shore-canvas[data-terrain="reflected-shore"]');
  const landed = await framing.marks(walk);
  await settleHand(walk);
  await framing.settledMarks(walk);
  const returned = await pondMarks(390, 844, "station", ["vale", "moth", "keeper"]);
  assert.deepEqual(returned.map(a => a[0]), landed.map(a => a[0]));
  await walk.waitForSelector("body[data-hand-away]",{state:"detached"});
  await walk.locator(".dialogue").waitFor();
  await walk.close();
  console.log("Pip and Vale followed the bank together in portrait.");
  const forest = createLandingWorld(packDefinition("lonely-forest"), 23);
  const cottage = await scene(forest, availableCards(forest));
  await cottage.emulateMedia({reducedMotion:"no-preference"});
  await cottage.goto(url + "&shore=3d");
  const room = cottage.locator('#stage[data-shore="forest-cottage"] #shore-canvas[data-terrain="realm"]');
  await room.waitFor();
  for (const id of ["forest-garden", "forest-cottage"]) {
    await revealOpening(cottage);
    await clearSelection(cottage);
    await selectCard(cottage, id);
    await cottage.waitForSelector(`#stage[data-shore-target="${id}"]`);
    await playReadyAction(cottage, "move");
    await cottage.locator('[data-traversing="vale"]').waitFor();
    await cottage.waitForSelector("#stage[data-shore-walking]", {state:"detached"});
    await cottage.waitForSelector("body[data-hand-away]", {state:"detached"});
    if (id === "forest-garden") await cottage.waitForSelector('#stage[data-shore="forest-garden"]');
    else await room.waitFor();
  }
  assert.equal(await room.evaluate(canvas=>canvas.getContext("webgl2").getError()),0);
  await cottage.close();
  const wild = createLandingWorld(packDefinition("wilderness"), 23);
  const valley = await scene(wild, availableCards(wild));
  await valley.setViewportSize({width: 390, height: 844});
  await valley.emulateMedia({reducedMotion:"no-preference"});
  await valley.goto(url + "&shore=3d");
  const valleyCanvas = valley.locator('#shore-canvas[data-terrain="wilderness-valley"]');
  await valleyCanvas.waitFor();
  await valley.locator('[data-shore-model="vale"]').waitFor();
  await revealOpening(valley);
  for (const id of ["wilderness-willowbrook-bridge", "wilderness-mossy-crossroads"]) {
    await clearSelection(valley);
    await selectCard(valley, id);
    await playReadyAction(valley, "move");
    await valley.locator('[data-traversing="vale"]').waitFor();
    await valley.waitForSelector("#stage[data-shore-walking]", {state:"detached"});
    await valley.waitForSelector(`#stage[data-shore="${id}"]`);
    await valley.waitForSelector("body[data-hand-away]", {state:"detached"});
    await revealOpening(valley);
    assert.equal(await valleyCanvas.evaluate(canvas=>canvas.getContext("webgl2").getError()),0);
  }
  await valley.close();
  console.log("Vale crossed Willowbrook and returned in portrait.");
}
async function coastWalk() {
  const harbor = createLandingWorld(packDefinition("greek-drama"),17);
  const coast = await scene(harbor,[...availableCards(harbor),"greek-courtyard"]);
  if (softwareGpu) await coast.setViewportSize({ width: 600, height: 680 });
  coast.on("console", msg => {
    if (msg.type() === "warning" || /WebGL|terrain|scenery/i.test(msg.text())) console.log(msg.text().slice(0, 240));
  });
  await coast.emulateMedia({reducedMotion:"no-preference"});
  await coast.route("**/black-pond/vale.glb", async route => {
    await new Promise(resolve => setTimeout(resolve, 5200));
    await route.continue();
  });
  await coast.goto(url + "&shore=3d");
  const shore = coast.locator('#shore-canvas[data-terrain="theban-coast"]');
  await Promise.all([shore, coast.locator('[data-shore-model="vale"]')].map(el => el.waitFor()));
  await coast.waitForSelector('[data-shore-model="greek-shipmaster"]');
  await coast.waitForSelector('[data-shore-model="greek-rhapsode"]');
  assert.equal(await coast.locator("[data-shore-model] .greek-model").count(), 0);
  assert(await coast.evaluate(() => window.shoreStrokes > 0));
  await revealOpening(coast);
  assert.equal(await coast.locator("#cast [data-shore-model]").count(),3);
  assert.equal(await coast.evaluate(()=>performance.getEntriesByType("resource").some(r=>r.name.endsWith("/shore-forest.mjs"))),false);
  await shore.evaluate(canvas=>{
    const gl=canvas.getContext("webgl2");
    const upload=gl.texSubImage2D.bind(gl);
    window.terrainUploads=0;
    gl.texSubImage2D=(...args)=>{
      if(args.at(-1) instanceof HTMLImageElement) window.terrainUploads++;
      return upload(...args);
    };
  });
  for (const id of ["greek-road-thebes","greek-courtyard","greek-road-thebes","greek-harbor"]){
    await clearSelection(coast);
    const route = await revealCard(coast, id, { keepSelected: true });
    if (await route.getAttribute("aria-pressed") !== "true") await route.press("Enter");
    await playReadyAction(coast, "move");
    await coast.locator('[data-traversing="vale"]').waitFor();
    assert(await shore.isVisible());
    await coast.waitForSelector("#stage[data-shore-walking]",{state:"detached"});
    await coast.waitForSelector(`#stage[data-shore="${id}"]`);
    await coast.waitForSelector("body[data-hand-away]",{state:"detached"});
    await revealOpening(coast);
    assert.equal(await shore.evaluate(canvas=>canvas.getContext("webgl2").getError()),0);
    assert.equal(await coast.evaluate(()=>window.terrainUploads),0);
  }
  await coast.close();
  console.log("All four Theban coast walks ran without terrain image uploads.");

}
async function escortWalk() {
  const escort = await scene(ismeneOpening());
  await escort.setViewportSize({ width: 390, height: 844 });
  await escort.goto(url + "&shore=3d");
  await revealOpening(escort);
  const maiden = "greek-ismene", palace = "greek-oedipus-court";
  await escort.waitForSelector('[data-shore-model="greek-ismene"]');
  await escort.waitForSelector('[data-shore-model="vale"]');
  await escort.waitForSelector('[data-shore-model="greek-creon"][data-grounded]');
  await escort.evaluate(async () => {
    const { placement } = await import("/card-game/shore-route.mjs");
    const post = { ...placement.get(document.querySelector('[data-shore-model="greek-creon"]')).point };
    const pair = ["vale", "greek-ismene"].map(id =>
      document.querySelector('[data-shore-model="' + id + '"]'));
    const continuity = window.continuity = { gaps: 0, stayed: false };
    function sample() {
      if (document.querySelector(".ismene-scene, [data-transforming]")) return;
      if (!document.querySelector("#stage[data-shore]") || pair.some(el =>
        !el.isConnected || !el.dataset.shoreModel || el.classList.contains("entering") ||
        getComputedStyle(el).visibility !== "visible")) continuity.gaps++;
      const resident = document.querySelector('[data-shore-leaving][data-shore-model="greek-creon"]');
      if (resident && document.querySelector("#stage[data-shore-walking]") && resident.dataset.grounded === "greek-creon") continuity.stayed = true;
      if (resident && (getComputedStyle(resident).opacity !== "1" || resident.hasAttribute("data-traversing") ||
        ["x", "y", "z"].some(axis => placement.get(resident).point[axis] !== post[axis]))) continuity.gaps++;
      requestAnimationFrame(sample);
    }
    sample();
  });
  const playCards = async (kind, ...cards) => {
    if (kind === "give") await escort.emulateMedia({ reducedMotion: "no-preference" });
    await clearSelection(escort);
    for (const id of cards) await selectCard(escort, id);
    await playReadyAction(escort, kind);
  };
  for (const place of ["palace","well","courtyard","gate","battlefield","cithaeron",
    "cithaeron-shrine","seven-gates","cadmea-street","oedipus-court"]) {
    const target = "greek-" + place;
    if (place === "battlefield") {
      assert.equal(await escort.evaluate(key => JSON.parse(localStorage.getItem(key)).actors.vale.place, key), "greek-gate");
      await escort.waitForSelector('[data-shore-model="greek-guard"]');
      await clearSelection(escort);
      await selectCard(escort, "greek-gate");
      await readyActionButton(escort, "wait").waitFor();
      await settleHand(escort);
      const gateFrame = async () => {
        const cast = await framing.settledMarks(escort);
        assert.equal(await escort.locator("#stage").getAttribute("data-card-shot"), "vista");
        const dock = await escort.locator(".play-dock").evaluate(el => el.getBoundingClientRect().height);
        return { cast, dock };
      };
      const before = await gateFrame();
      assert.equal(before.cast.length, 4);
      await escort.keyboard.press("ArrowUp");
      await escort.locator("#live-line").waitFor();
      const opened = await gateFrame();
      assert(await escort.locator("#live-line").isVisible());
      assert.deepEqual(opened.cast.map(a => a[0]), before.cast.map(a => a[0]));
      const vertical = Math.min(3, Math.ceil(Math.abs(opened.dock - before.dock)) + 1);
      for (const [i, [id, x, y, w, h]] of opened.cast.entries()) {
        const [, left, top, width, height] = before.cast[i];
        assert(Math.abs(x - left) <= 1 && Math.abs(y - top) <= vertical, id + " holds its gate mark");
        assert(Math.abs(w - width) <= 1 && Math.abs(h - height) <= 1, id + " keeps its scale");
      }
      await escort.locator("#live-line").click();
      await escort.locator("#live-line").waitFor({ state: "hidden" });
      await playCards("give", "greek-wine-skin", "greek-guard");
      await escort.waitForSelector('[data-shore-meeting="give"]');
      await escort.waitForSelector("[data-shore-meeting]", { state: "detached" });
      await revealOpening(escort);
      for (let i=0; i<2; i++) {
        await playCards("wait", "greek-gate");
        await revealOpening(escort);
      }
      await escort.waitForSelector("#stage[data-sleep]", {state:"detached"});
      assert.equal(await escort.locator('[data-shore-model="greek-ismene"]').count(), 1);
    }
    const animate = target === palace || place === "palace";
    await escort.emulateMedia({ reducedMotion: animate ? "no-preference" : "reduce" });
    await escort.waitForSelector('[data-shore-model="greek-ismene"]');
    await playCards("accompany", maiden, target);
    if (animate) {
      const during = await escort.waitForFunction(() => {
        if (!document.querySelector('[data-shore-model="greek-ismene"][data-traversing]')) return false;
        return [document.querySelectorAll('[data-shore-model="vale"][data-traversing]').length,
          document.querySelectorAll(".ismene-scene").length];
      });
      assert.deepEqual(await during.jsonValue(), [1, 0]);
      await escort.waitForSelector("[data-shore-walking]", {state:"detached"});
    }
    if (target === palace) {
      const change = escort.locator(".ismene-scene");
      await change.waitFor();
      for (let press = 0; press < 2; press++)
        await change.locator("button").press("Enter", { timeout: 5000 }).catch(async (error) => {
          if (await change.count()) throw error;
        });
      await escort.locator(".ismene-scene").waitFor({state:"detached"});
      await escort.waitForSelector('[data-shore-model="greek-tiresias"]');
      assert.equal(await escort.locator('[data-traversing="greek-tiresias"]').count(), 0);
      assert.equal(await escort.locator('#cast [data-avatar="greek-ismene"]').count(), 0);
      assert.equal(await escort.locator('#cast [data-avatar="vale"].entering').count(), 0);
    }
    await escort.waitForSelector('#stage[data-shore="' + target + '"]');
    assert.equal(await escort.locator("[data-shore-leaving]").count(), 0);
    assert.equal(await escort.locator('[data-traversing="vale"], [data-traversing="greek-ismene"]').count(), 0);
    await escort.waitForSelector("[data-traversing]", { state: "detached", timeout: 5000 });
    await revealOpening(escort);
  }
  assert.deepEqual(await escort.evaluate(() => window.continuity), { gaps: 0, stayed: true });
  const home = await escort.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.equal(home.turn, 24);
  assert.equal(home.became[maiden], "greek-tiresias");
  assert.equal(home.items["greek-household-token"].holder, "greek-colonus-keeper");
  assert.equal(await escort.locator('[data-shore-model="greek-ismene"]').count(), 0);
  await escort.close();
  console.log("Ismene walked to Oedipus before becoming Tiresias in portrait.");

}
async function stepUntil(page, kind, observed, step = (clock) => clock.fastForward(64)) {
  const action = readyActionButton(page, kind);
  await action.waitFor();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1200)));
  await action.press("Enter");
  let seen;
  for (let i = 0; i < 110 && !seen; i++) {
    await step(page.clock);
    await page.locator("#travel").evaluate(veil => Promise.allSettled(veil.getAnimations().map(a => a.finished)));
    seen = await page.evaluate(observed);
  }
  assert(seen, kind + " is seen on the way");
  await page.clock.resume();
  return seen;
}
const playMeeting = (page, kind, observed) => stepUntil(page, kind, observed,
  (clock) => kind === "attack" ? clock.runFor(72)
    : clock.fastForward(softwareGpu && kind === "trade" ? 128 : 64));
const gateSave = encodeSave(ismeneOpening(true));
async function pairPreview() {
  const phone = await scene(decodeSave(gateSave), undefined, softwareGpu);
  await phone.setViewportSize({width:390, height:844});
  await phone.goto(url + "&shore=3d");
  await phone.waitForSelector('[data-shore-model="vale"]');
  await phone.waitForFunction(() => {
    const hero = document.querySelector('[data-grounded="vale"]').getBoundingClientRect();
    const prop = document.querySelector(".floor-item").getBoundingClientRect();
    return prop.width > 0 && prop.top > hero.y + hero.height * .88;
  });
  await phone.waitForFunction(() => document.querySelectorAll("#cast [data-shore-model]").length === 4);
  await selectCard(phone, "vale");
  await selectCard(phone, "greek-guard");
  await settleHand(phone);
  await phone.waitForSelector('#stage[data-card-shot="pair"]');
  const preview = await phone.locator("#shore-canvas").evaluate(measureCast);
  for (const id of ["vale", "greek-antigone", "greek-ismene", "greek-guard"])
    assert(preview.find(actor => actor.id === id)?.body > 100, id + " stays visible in the pair preview");
  await clearSelection(phone);
  await phone.setViewportSize({width:844, height:390});
  await selectCard(phone, "greek-guard");
  await settleHand(phone);
  assert.equal(await phone.locator('#hand [data-card="greek-antigone"] .name').evaluate(el => {
    const text = document.createRange();
    text.selectNodeContents(el);
    return text.getClientRects().length;
  }), 1, "Antigone fits on a single line in landscape");
  await phone.close();
}
async function meetings() {
  const gate = await scene(decodeSave(gateSave), undefined, softwareGpu);
  await gate.clock.install();
  await gate.emulateMedia({ reducedMotion: "no-preference" });
  await gate.goto(url + "&shore=3d");
  await revealOpening(gate);
  await gate.waitForFunction(() => document.querySelectorAll("#cast [data-shore-model]").length === 4);
  await gate.evaluate(async () => {
    const { placement } = await import("/card-game/shore-route.mjs");
    const actors = [...document.querySelectorAll("#cast [data-shore-model]")];
    const stage = document.querySelector("#stage");
    const results = window.exchangeTest = { gaps: 0, strikes: [], walking: [], wine: [] };
    const shots = window.meetingShots = {};
    const pair = ["vale", "greek-guard"].map(id => actors.find(el => el.dataset.avatar === id));
    const gap = () => {
      const [a,b] = pair.map(el => el.getBoundingClientRect());
      return Math.abs(a.x + a.width / 2 - b.x - b.width / 2);
    };
    const apart = gap();
    const traversing = () => pair.some(el => el.hasAttribute("data-traversing"));
    function sample() {
      if (results.strikes.at(-1)?.phase === "strike" && traversing()) results.gaps++;
      if (actors.some(el => !el.isConnected || el.dataset.shoreModel !== el.dataset.avatar ||
          getComputedStyle(el).opacity !== "1") ||
          getComputedStyle(document.querySelector("#shore-canvas")).opacity !== "1") results.gaps++;
      const shot = stage.dataset.shoreShot;
      if (shot && !shots[shot]) {
        const [a,b] = pair.map(el => el.getBoundingClientRect());
        if (shot === "fight" && Math.min(a.x + a.width / 2, b.x + b.width / 2) > 0 &&
            Math.max(a.x + a.width / 2, b.x + b.width / 2) < innerWidth) shots.fight = true;
        if (shot === "talk" && !traversing() &&
            a.x+a.width/2 > innerWidth*.12 && b.x+b.width/2 < innerWidth*.88 &&
            a.x+a.width/2 < innerWidth*.48 && b.x+b.width/2 > innerWidth*.52) shots.talk = true;
      }
      const kind = stage.dataset.shoreMeeting;
      const [mover, host] = pair.map(el => !!el.dataset.traversing);
      if (kind === "talk" && traversing() || kind === "give" && host) results.gaps++;
      if (kind && !results.walking.includes(kind) && gap() < apart * .8 &&
          mover && host === (kind === "fight")) results.walking.push(kind);
      if (kind === "give") {
        const wine = document.querySelectorAll('#cast .portrait-held-item[data-item="greek-wine-skin"]');
        if (wine.length !== 1 || !wine[0].checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          results.gaps++;
        else {
          const center = el => { const r = el.getBoundingClientRect(); return r.x + r.width/2; };
          const [a,b] = pair.map(center);
          const fraction = (center(wine[0]) - a) / (b - a);
          const walking = mover;
          const held = walking && fraction < .3 ? "vale" : walking && fraction > .7 ? "guard" :
            !walking && Math.abs(fraction - .5) < .04 ? "contact" : null;
          if (held && results.wine.at(-1) !== held) results.wine.push(held);
        }
      }
      requestAnimationFrame(sample);
    }
    stage.addEventListener("standoff", ({detail}) => {
      if (detail?.phase !== "strike" && detail?.phase !== "impact") return;
      if (traversing()) results.gaps++;
      const [a, b] = pair.map(el => placement.get(el).point);
      const distance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      results.strikes.push({ phase: detail.phase, actor: detail.beat.actorId, separation: gap() / apart, distance });
    });
    sample();
  });
  for (const [kind, ...cards] of [["talk",guard], ["give",wine,guard],
    ["ask",wine], ["threaten",wine], ["attack",guard]]) {
    await settleHand(gate);
    await clearSelection(gate);
    for (const id of cards) {
      const card = await revealCard(gate, id, { keepSelected: true });
      if (await card.getAttribute("aria-pressed") !== "true") await card.press("Enter");
    }
    if (kind === "talk") await choosePersonCard(gate, guard);
    await finishActionCaption(gate, kind);
    if (kind === "talk") {
      await gate.waitForSelector('#stage[data-card-shot="face"] [data-card-subject][data-avatar="greek-guard"]');
      await gate.waitForTimeout(650);
      let portrait, held;
      for (let tries = 0; tries < 3 && !(held && isDeepStrictEqual(held, portrait)); tries++) {
        portrait = await framing.settledMarks(gate, 6);
        await gate.waitForTimeout(250);
        held = await framing.marks(gate);
      }
      assert(portrait.find(([id]) => id === guard)[4] > 1.3 * gate.viewportSize().height);
      assert.deepEqual(held, portrait, "Idle animation holds the shot");
    }
    assert.equal(await gate.locator("[data-shore-meeting]").count(), 0);
    if (kind === "talk") {
      await playMeeting(gate, kind, () => window.meetingShots.talk);
    } else if (kind === "attack") {
      await gate.evaluate(() => { delete window.meetingShots.fight; });
      await playMeeting(gate, kind, () =>
        window.meetingShots.fight && window.exchangeTest.strikes.length === 4);
    } else if (kind === "give") {
      await playMeeting(gate, kind, () => window.exchangeTest.wine.includes("guard"));
    } else if (kind === "threaten") {
      await playMeeting(gate, kind, () => window.exchangeTest.walking.includes("fight"));
    } else await readyActionButton(gate, kind).click();
    if (["talk","give","threaten","attack"].includes(kind)) {
      await gate.waitForSelector("[data-shore-meeting]");
      if (kind === "talk") await settleHand(gate);
      await gate.waitForSelector("[data-shore-meeting]", { state: "detached" });
    }
    await revealOpening(gate);
    if (kind === "talk") {
      assert.equal(await gate.locator("#stage").getAttribute("data-card-shot"), "pair");
      const pair = await framing.settledMarks(gate, 6);
      assert.equal(await gate.locator("#stage").getAttribute("data-card-shot"), "pair");
      for (const actor of ["vale", guard])
        assert(pair.some(([id,,,w,h]) => id === actor && w > 0 && h > 0));
      await gate.waitForTimeout(650);
      assert.equal(await gate.locator("#stage").getAttribute("data-card-shot"), "pair");
      const held = await framing.marks(gate);
      assert.deepEqual(held.map(a => a[0]), pair.map(a => a[0]));
      for (const [i, mark] of held.entries())
        assert(mark.slice(1).every((n, j) => Math.abs(n - pair[i][j + 1]) <= 1),
          "The two-shot survives the end of the line");
    }
    if (kind === "give")
      assert.equal(await gate.locator('[data-shore-model="greek-guard"] .portrait-held-item').getAttribute("data-item"), wine);
  }
  const { strikes, ...exchange } = await gate.evaluate(() => window.exchangeTest);
  assert.deepEqual(exchange, { gaps: 0, walking: ["give", "fight"], wine: ["vale", "contact", "guard"] });
  assert.deepEqual(strikes.map(s => s.phase), ["strike", "impact", "strike", "impact"]);
  for (const i of [0, 2]) {
    const strike = strikes[i], impact = strikes[i + 1];
    assert.equal(impact.actor, strike.actor);
    const reach = combatRange({ weapon: "unarmed", outcome: "hit" }, strike.actor === "vale"), extra = reach - 1.06;
    assert(Math.abs(strike.distance - reach) < .01, strike.actor + " starts at unarmed range");
    assert(Math.abs(impact.distance - reach + strikeStep("unarmed")) < .02, strike.actor + " lands within arm's reach");
    assert(strike.separation < .65 + extra, strike.actor + " starts the strike within reach");
    assert(impact.separation < .55 + extra && impact.separation < strike.separation,
      strike.actor + " closes the gap at impact");
  }
  await gate.locator('[data-shore-shot]').waitFor({state:'detached'});
  await gate.close();
  console.log("Talk stayed put, only the giver walked over, and both closed in to fight. The Wine changed hands once at contact.");
}
async function trades() {
  const trade = await scene(decodeSave(gateSave), undefined, softwareGpu);
  await trade.clock.install();
  await trade.emulateMedia({ reducedMotion: "no-preference" });
  await trade.goto(url + "&shore=3d");
  await revealOpening(trade);
  const receive = "greek-guards-spear";
  await trade.waitForFunction(() => document.querySelectorAll("#cast [data-shore-model]").length === 4);
  await clearSelection(trade);
  for (const id of [wine, receive]) await selectCard(trade, id);
  await trade.evaluate(({ wine, receive, guard }) => {
    const actors = [...document.querySelectorAll("#cast [data-shore-model]")];
    const pair = ["vale", guard].map(id => actors.find(el => el.dataset.avatar === id));
    const center = el => { const r = el.getBoundingClientRect(); return r.x + r.width/2; };
    const separation = () => Math.abs(center(pair[1]) - center(pair[0])) / pair[0].getBoundingClientRect().height;
    const apart = separation();
    const results = window.tradeTest = { gaps: 0, phases: [] };
    const stage = document.querySelector("#stage");
    function sample() {
      if (stage.dataset.shoreMeeting === "trade") {
        const items = [wine, receive].map(id =>
          document.querySelectorAll('#cast .portrait-held-item[data-item="' + id + '"]'));
        if (actors.some(el => !el.isConnected || !el.dataset.shoreModel || getComputedStyle(el).opacity !== "1") ||
            items.some(p => p.length !== 1 || !p[0].checkVisibility({ visibilityProperty: true, opacityProperty: true })))
          results.gaps++;
        else {
          const [a,b] = pair.map(center), gap = separation();
          const [x,y] = items.map(([item]) => (center(item)-a)/(b-a));
          const walking = !!pair[0].dataset.traversing && !pair[1].dataset.traversing;
          const phase = walking && gap < apart*.9 && gap > apart*.55
            ? x < .4 && y > .6 ? "approach" : x > .6 && y < .4 ? "return" : null
            : !walking && gap < apart*.4 && x > .55 && y < .45 ? "exchange" : null;
          if (phase && results.phases.at(-1) !== phase) results.phases.push(phase);
        }
      }
      requestAnimationFrame(sample);
    }
    sample();
  }, { wine, receive, guard });
  await finishActionCaption(trade, "trade");
  await playMeeting(trade, "trade", () => window.tradeTest.phases.includes("return"));
  await trade.waitForSelector('[data-shore-meeting="trade"]');
  await trade.waitForSelector("[data-shore-meeting]", { state: "detached" });
  assert.deepEqual(await trade.evaluate(() => window.tradeTest),
    { gaps: 0, phases: ["approach", "exchange", "return"] });
  for (const [id, item] of [["vale", receive], [guard, wine]])
    assert.equal(await trade.locator('[data-shore-model="' + id + '"] .portrait-held-item').getAttribute("data-item"), item);
  await trade.close();
  console.log("Trade kept both items visible through the approach, handoff and return.");

}
async function standoff() {
  const battle = await scene(undefined, undefined, softwareGpu);
  await battle.emulateMedia({ reducedMotion: "no-preference" });
  await battle.clock.install();
  await battle.goto(url + "&shore=3d");
  await battle.locator('[data-shore-model="moth"]').waitFor();
  await battle.evaluate(async () => {
    const { placement } = await import("/card-game/shore-route.mjs");
    const stage = document.querySelector("#stage");
    const samples = window.standoffSamples = [];
    const spot = id => {
      const { x, y, z } = placement.get(stage.querySelector(`#cast [data-avatar="${id}"]`)).point;
      return [x, y, z];
    };
    let run = 0;
    stage.addEventListener("standoff", ({ detail }) => {
      const own = ++run;
      if (detail?.beat.kind !== "attack") return;
      const { phase, beat: { actorId, targetId } } = detail;
      requestAnimationFrame(function capture() {
        if (own !== run) return;
        samples.push({ actorId, phase, actor: spot(actorId), target: spot(targetId),
          company: stage.hasAttribute("data-shore-company"), light: getComputedStyle(document.querySelector("#shore-canvas")).opacity });
        requestAnimationFrame(capture);
      });
    });
  });
  await revealOpening(battle);
  await clearSelection(battle);
  await selectCard(battle, "moth");
  await selectCard(battle, "cloth");
  await readyActionButton(battle, "ask").click();
  await settleHand(battle);
  const advance = battle.locator("#dialogue-advance");
  await battle.waitForTimeout(TAP_GUARD_MS + 16);
  if (await advance.isVisible()) await advance.click();
  const threaten = readyActionButton(battle, "threaten");
  assert.equal(await threaten.textContent(), "Threaten Pip for Black cloth");
  assert.equal(
    await battle.locator("#action-beat .action-beat-text").textContent(),
    "Pip doesn't trust Vale enough yet. This starts a standoff.",
  );
  await threaten.focus();
  await battle.waitForTimeout(500);
  await battle.clock.pauseAt(new Date(await battle.evaluate(() => Date.now() + 500)));
  await battle.keyboard.press("Enter");
  const fight = battle.locator("#stage[data-combat][data-recede]");
  const caption = fight.locator("#combat-caption:not([hidden])");
  for (let tick = 0; tick < 120 && !await caption.isVisible(); tick++) await battle.clock.runFor(50);
  assert.equal(await caption.isVisible(), true);
  const scenery = fight.locator("#shore-canvas");
  assert.equal(await scenery.isVisible(), true);
  assert.equal(
    await scenery.evaluate((el) => getComputedStyle(el).opacity),
    "1",
  );
  assert.equal(
    await fight.locator("#backdrop").evaluate((el) => getComputedStyle(el).opacity),
    "0",
  );
  assert.equal(await fight.getAttribute("data-shore-company"), "");
  assert.equal(await fight.locator('[data-shore-model="vale"], [data-shore-model="moth"]').count(), 2);
  await battle.clock.resume();
  await settleHand(battle);
  await clearSelection(battle);
  await battle.locator('#hand .card[aria-pressed="true"]').first().waitFor({ state: "detached" });
  await selectCard(battle, "moth");
  const attack = readyActionButton(battle, "attack");
  await attack.focus();
  // Give software WebGL time to compile both portraits before the first strike.
  await battle.clock.pauseAt(new Date(await battle.evaluate(() => Date.now() + 1500)));
  await battle.keyboard.press("Enter");
  const landed = () => battle.evaluate(() => !document.querySelector("#stage[data-combat]") &&
    window.standoffSamples.some(s => s.actorId === "vale" && s.phase === "impact"));
  let struck = false;
  for (let tick = 0; tick < 300 && !struck; tick++) {
    await battle.clock.fastForward(50);
    struck = await landed();
  }
  await battle.clock.resume();
  await settleHand(battle);
  assert(struck, "Vale's blow lands");
  await battle.locator("#stage[data-combat]").waitFor({ state: "detached" });
  await battle.locator('#stage[data-shore="pond"][data-recede]').waitFor();
  const after = await battle.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    key,
  );
  assert.equal(after.turn, pond.turn + 3);
  assert.equal(after.standoffs.length, 1);
  const samples = await battle.evaluate(() => window.standoffSamples);
  assert(samples.every(({ company, light }) => company && light === "1"), "The fight stays in the lit 3D scene");
  const apart = (id, who, ...phases) => {
    const [first, ...rest] = samples.filter(s => s.actorId === id && phases.includes(s.phase)).map(s => s[who]);
    return Math.max(...rest.map(p => Math.hypot(...p.map((v, i) => v - first[i]))));
  };
  for (const id of ["vale", "moth"]) {
    assert(apart(id, "actor", "telegraph", "strike") > .05, id + " strikes");
    assert(apart(id, "target", "strike", "impact", "resolve") > .02, id + " causes recoil");
  }
  assert.equal(await battle.locator("#shore-canvas").evaluate(el => getComputedStyle(el).opacity), "1");
  assert.equal(await battle.evaluate(() => document.body.dataset.handAway), undefined);
  await battle.close();
  console.log("Pond standoff, attack and recoil in the lit 3D scene, and the hand's return passed.");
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
  const failed = await scene(undefined, undefined, softwareGpu);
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
  const restored = await failed.locator("#shore-canvas").evaluate(async canvas=>{
    const gl=canvas.getContext("webgl2");
    const ext=gl.getExtension("WEBGL_lose_context");
    if(!ext)return false;
    const event=(name)=>new Promise(resolve=>canvas.addEventListener(name,resolve,{once:true}));
    const lost=event("webglcontextlost");
    ext.loseContext();
    await lost;
    if(!canvas.hidden || document.querySelector("[data-shore-model]"))throw Error("Lost context did not reset the cast");
    const ready=event("webglcontextrestored");
    await new Promise(resolve=>setTimeout(resolve,100));
    ext.restoreContext();
    await ready;
    return true;
  });
  if(restored){
    await toggle(failed);
    await failed.locator('[data-shore-model="vale"]').waitFor();
    await failed.waitForSelector('#shore-canvas[data-terrain="reflected-shore"]');
    assert(await failed.locator("#shore-canvas").evaluate(c=>c.getContext("webgl2").getError()===0));
    console.log("The cast recovered after a WebGL reset.");
  }
  console.log("Covered Pond, unavailable Wasm and retry passed.");
}
async function mirrorTap() {
  const page = await scene(world);
  await page.addInitScript(key => localStorage.setItem(key + ".seen.covered", '["pond"]'), key);
  await page.goto(url + "&shore=painted");
  await page.locator('#hand [data-card="pond"][data-unrevealed="true"]').waitFor({ state: "attached" });
  await page.waitForSelector('#stage[data-place-covered="false"]');
  await settleHand(page);
  const before = await page.evaluate(key => localStorage.getItem(key), key);
  const art = await page.locator("#backdrop").boundingBox();
  await page.mouse.click(art.x + art.width * .54, art.y + art.height * .34);
  await page.locator('#hand [data-card="pond"][aria-pressed="true"][data-unrevealed="true"]').waitFor();
  await page.locator('#card-actions [data-open-box="pond"]').waitFor();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), key), before);
  await page.close();
}
const checks = { mirrorTap, station, figureTap, moves, crossings, coastWalk, escortWalk, pairPreview, meetings, trades, standoff };
try {
  browser = await chromium.launch({
    args:
      process.platform === "darwin" && !softwareGpu
        ? ["--use-angle=metal", "--enable-gpu"]
        : ["--enable-unsafe-swiftshader"],
  });
  const selected = process.argv[2];
  if (selected) assert(Object.hasOwn(checks, selected), selected);
  for (const run of selected ? [checks[selected]] : Object.values(checks)) await run();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
