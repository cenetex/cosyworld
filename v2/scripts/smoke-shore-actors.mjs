import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

import { publicAssets } from "../card-game/public-assets.mjs";

const files = new Set(publicAssets.map(({file}) => file));
const game = new URL("../card-game/", import.meta.url);
const lampBytes = await readFile(new URL("assets/black-pond/cast/lamp.glb", game));
const lampModel = JSON.parse(lampBytes.subarray(20, 20 + lampBytes.readUInt32LE(12)));
const lampDraws = lampModel.meshes.flatMap(({ primitives }) =>
  primitives.map(({ indices }) => lampModel.accessors[indices].count));
const html = `<style>
  body { background:#476470 }
  .portrait-body { position:relative; width:360px; height:540px }
  canvas { position:absolute; inset:0; width:100%; height:100% }
  [data-shore-model] img { opacity:0 }
</style>
<div id="stage"><img id="backdrop" data-place="pond">
<div class="portrait" data-avatar="vale"><div class="portrait-body"><img></div></div></div>`;
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 380, height: 580 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let requests = 0;
  await page.route("**/*", async (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({ contentType: "text/html", body: html });
    const glb =
      file.startsWith("assets/black-pond/") && file.endsWith(".glb");
    const json = file.endsWith(".json") && files.has(file);
    if (!glb && !json && !file.endsWith(".mjs")) return route.abort();
    if (glb) requests++;
    const body = await readFile(new URL(file, game));
    return route.fulfill({
      body,
      contentType: glb ? "model/gltf-binary" : json ? "application/json" : "text/javascript",
    });
  });
  await page.goto("http://shore.test/");
  await page.evaluate(async () => {
    const { createShoreActors } = await import("./shore-actors.mjs");
    const stage = document.querySelector("#stage");
    const figure = stage.querySelector(".portrait");
    const actors = createShoreActors(stage);
    const vale = {
      id: "vale",
      figure,
      pose: "listen",
      facing: "right",
      lamp: true,
      lit: true,
    };
    window.draws = [];
    window.strokes = 0;
    const api = WebGL2RenderingContext.prototype;
    const draw = api.drawElements;
    api.drawElements = function (...args) {
      if (args[0] === this.TRIANGLES) window.draws.push(args[1]);
      if (args[0] === this.TRIANGLE_STRIP) window.strokes++;
      return draw.apply(this, args);
    };
    window.show = (extra = {}) =>
      actors.update({
        actors: [{ ...vale, ...extra }],
        company: !!extra.company,
        reduced: extra.reduced ?? true,
        night: true,
      });
    window.actors = actors;
    window.init = () => createShoreActors(stage);
    actors.update(null);
    window.show({ id: "listener" });
  });
  await page.evaluate(() => {
    document.querySelector("#stage").toggleAttribute("data-blind", true);
    window.show();
    document.querySelector("#stage").removeAttribute("data-blind");
  });
  assert.equal(requests, 0);
  const show = (state) => page.evaluate((value) => window.show(value), state);
  const visible = page.locator(
    '[data-shore-model="vale"] canvas[data-shore-actor="vale"]',
  );
  await show();
  await visible.waitFor({ timeout: 6000 });
  assert.equal(await visible.getAttribute("aria-hidden"), "true");
  const lit = await page.screenshot();
  const drawn = () => page.evaluate(() => window.draws.splice(0));
  const frame = await drawn();
  const body = frame.slice(0, -lampDraws.length);
  assert(body.length > 0, "the portrait draws a body");
  assert.deepEqual(frame, [...body, ...lampDraws], "a lit Lamp is drawn once, after the body");
  assert(!body.some((size) => lampDraws.includes(size)), "body draws differ from the Lamp");
  assert(await page.evaluate(() => window.strokes > 0), "the portrait draws surface ink");
  await page.waitForTimeout(160);
  assert.deepEqual(await drawn(), [], "reduced motion holds a frame");
  await show({ lit: false });
  assert.deepEqual(await drawn(), frame, "a doused Lamp remains in the hand");
  assert(!lit.equals(await page.screenshot()), "dousing changes the light");
  await show({ lamp: false });
  assert.deepEqual(await drawn(), body, "empty hands omit the Lamp draw");
  const idle = await page.screenshot();
  await show({ lamp: false, selected: true });
  assert(!idle.equals(await page.screenshot()), "selection lights the silhouette");
  await show({ lamp: false, selected: false });
  assert(idle.equals(await page.screenshot()), "clearing selection restores it");
  await drawn();
  await show({ facing: "left", walking: true, reduced: false });
  await page.waitForFunction((n) => window.draws.length >= n, 4 * frame.length);
  assert.deepEqual((await drawn()).slice(0, 4 * frame.length), Array(4).fill(frame).flat(),
    "walking redraws the body and Lamp");
  await show({ pose: "sleep", rest: "Sleep", lamp: false });
  assert.equal(await visible.count(), 1);
  assert(!idle.equals(await page.screenshot()), "a sleeping actor leaves the idle stance");
  await show({ pose: "sleep" });
  assert.equal(await visible.count(), 0);
  await show({ company: true, illustrated: true });
  assert.equal(await visible.count(), 0);
  await page.evaluate(() => {
    const cover = document.createElement("span");
    cover.className = "portrait-held-item";
    cover.dataset.item = "lamp";
    cover.dataset.covered = "true";
    document.querySelector(".portrait-body").append(cover);
    window.show({ company: true });
    cover.remove();
  });
  assert.equal(await visible.count(), 0);
  await show();
  await page.evaluate(() => window.actors.update(null));
  assert.equal(await page.locator("canvas,[data-shore-model]").count(), 0);
  await show();
  assert.equal(requests, 2, "returning reuses the actor and Lamp");
  await visible.evaluate((canvas) =>
    canvas
      .getContext("webgl2")
      .getExtension("WEBGL_lose_context")
      .loseContext(),
  );
  await page.waitForSelector("canvas", { state: "detached" });
  assert.equal(await page.locator("[data-shore-model]").count(), 0);
  await page.evaluate(() => {
    window.actors.dispose();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = () => null;
    const unsupported = window.init();
    unsupported.update({
      actors: [
        {
          id: "vale",
          pose: "listen",
          figure: document.querySelector(".portrait"),
        },
      ],
      reduced: false,
      night: false,
    });
    unsupported.dispose();
    HTMLCanvasElement.prototype.getContext = getContext;
  });
  assert.equal(await page.locator("canvas,[data-shore-model]").count(), 0);
  assert.equal(requests, 2, "no asset fetch without WebGL 2");
  const lampUrl = /\/cast\/lamp\.glb(?:\?|$)/;
  const failure = page.waitForEvent("requestfailed", (request) => lampUrl.test(request.url()));
  failure.catch(() => {});
  const blockLamp = (route) => route.abort();
  await page.route(lampUrl, blockLamp);
  await page.evaluate(async () => {
    const { createShoreActors } = await import("./shore-actors.mjs");
    const { placement } = await import("./shore-route.mjs");
    const stage = document.getElementById("stage");
    const vale = stage.querySelector(".portrait");
    const pip = vale.cloneNode(true);
    pip.dataset.avatar = "moth";
    stage.append(pip);
    const cloth = document.createElement("span");
    cloth.className = "portrait-held-item";
    cloth.dataset.item = "cloth";
    pip.querySelector(".portrait-body").append(cloth);
    const gl = document.createElement("canvas").getContext("webgl2");
    const actors = createShoreActors(stage, () => {}, gl);
    const body = { pose: "listen", facing: "right" };
    const state = {
      traveler: "vale",
      actors: [
        { ...body, figure: vale, id: "vale", lamp: true, lit: true },
        { ...body, figure: pip, id: "moth", lamp: false },
      ],
      reduced: true,
    };
    const route = {
      point: { x: 0, y: 0, z: 0 }, ray: [0, 0, 0.25], projection: [4, 2.7, 0.5], yaw: 0,
      presence: 1, time: 0, stride: 1, pivot: 1, walking: true,
    };
    placement.set(pip, { ...route, turn: Math.PI });
    placement.set(vale, { ...route, turn: 0 });
    window.recover = () => {
      actors.update(null);
      actors.update(state);
    };
    window.step = () => actors.step(performance.now(), {});
    window.turnBack = () => { placement.get(pip).turn = 0; };
    window.actors = actors;
    actors.update(state);
  });
  await page.waitForFunction(() => window.step() === 1 &&
    document.querySelector('[data-shore-model="moth"]'));
  await failure;
  assert.equal(await page.locator('[data-shore-model="vale"]').count(), 0,
    "only the holder falls back to the painting");
  const opacity = () => page.locator('[data-item="cloth"]').evaluate(el => getComputedStyle(el).opacity);
  assert.equal(await opacity(), "0", "Pip's body hides the cloth on the outward walk");
  await page.evaluate(() => { window.turnBack(); window.step(); });
  assert.equal(await opacity(), "1", "the cloth returns when Pip faces the camera");
  await page.unroute(lampUrl, blockLamp);
  await page.evaluate(() => window.recover());
  await page.waitForFunction(() => window.step() === 2);
  assert.equal(await page.locator('[data-shore-model="vale"]').count(), 1);
  const roles = await page.evaluate(() => {
    const stage = document.getElementById("stage");
    const shot = () => [...stage.querySelectorAll("[data-shore-duel]")].map(el => el.dataset.shoreDuel);
    const beat = { actorId: "moth", targetId: "vale", kind: "attack", front: ["moth", "vale"],
      resolve: { moth: 3, vale: 4 } };
    const detail = { beat, phase: "telegraph", timing: { telegraph: 360 }, blend: 0 };
    stage.dataset.combat = "true";
    stage.dispatchEvent(new CustomEvent("standoff", { detail }));
    const pair = shot();
    beat.resolve.keeper = 4;
    stage.dispatchEvent(new CustomEvent("standoff", { detail }));
    const crowd = shot();
    delete stage.dataset.combat;
    stage.dispatchEvent(new Event("standoff"));
    window.actors.dispose();
    return [pair, crowd, shot()];
  });
  assert.deepEqual(roles, [["near", "far"], [], []]);
  console.log("A failed Lamp request leaves Pip visible. Toggling the stage restores Vale and the Lamp.");
  assert.deepEqual(errors, []);
  console.log(
    "Vale portrait, Lamp, animation, reduced motion, reuse and graphics fallback passed.",
  );
} finally {
  await browser.close();
}
